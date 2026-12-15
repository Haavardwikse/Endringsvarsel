import "server-only";
import { createHash } from "node:crypto";
import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import ChangeMail, { changeSubject } from "@/emails/Change";
import DecisionMail, { decisionSubject } from "@/emails/Decision";
import { publicEnv } from "@/lib/env";
import { inboundMailEnabled } from "@/lib/features";
import { displayName } from "@/lib/format";
import { renderMail } from "@/lib/mail/render";
import { replyAddress, sendMail, type Attachment } from "@/lib/mail/send";
import { ChangePdf } from "@/pdf/ChangePdf";
import { createAdminClient } from "@/lib/supabase/admin";
import { projectSums, type ChangeStatus, changeNr } from "@/lib/sums";
import { newToken } from "@/lib/tokens";

const REPLY_DAYS = 30;
const MAX_PHOTOS_IN_MAIL = 4;

type Admin = ReturnType<typeof createAdminClient>;

export const pdfFilename = (nr: number, title: string) =>
  `Endringsmelding ${changeNr(nr)} – ${title}`.replace(/[\\/:*?"<>|]+/g, "").slice(0, 120) + ".pdf";

/** Laster alt som trengs for PDF og e-post. Kun for serverkode som allerede har sjekket tilgang. */
async function loadForDelivery(admin: Admin, changeId: string) {
  const { data: c, error } = await admin
    .from("changes")
    .select(`*, projects!inner(id, name, code, byggherre, kontrakt, contract_sum, company_id, companies(name)),
      change_photos(id, storage_path, taken_at),
      change_recipients(user_id, email, role_at_send, mailgun_message_id)`)
    .eq("id", changeId)
    .single();
  if (error || !c) throw new Error("Fant ikke endringen");
  const userIds = [c.created_by, c.sent_by, c.decided_by, ...c.change_recipients.map((r) => r.user_id)].filter(Boolean) as string[];
  const { data: users } = await admin.from("users").select("id, name, email").in("id", userIds);
  const people = new Map((users ?? []).map((u) => [u.id, u]));
  const nameOf = (id: string | null) => {
    const u = id ? people.get(id) : undefined;
    return u ? displayName(u) : "";
  };
  return { c, project: c.projects, people, nameOf };
}

async function loadPhotos(admin: Admin, paths: string[]) {
  const out: { data: Buffer; format: "jpg" | "png"; path: string }[] = [];
  for (const path of paths) {
    const { data } = await admin.storage.from("prosjekter").download(path);
    if (!data) continue;
    const buf = Buffer.from(await data.arrayBuffer());
    const isPng = buf[0] === 0x89 && buf[1] === 0x50;
    const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
    if (isPng || isJpg) out.push({ data: buf, format: isPng ? "png" : "jpg", path });
  }
  return out;
}

/** Lager PDF-en, lagrer den privat og lagrer SHA-256, slik at vi senere kan bevise hva som ble sendt. */
export async function buildAndStorePdf(changeId: string) {
  const admin = createAdminClient();
  const { c, project, nameOf } = await loadForDelivery(admin, changeId);
  if (c.status === "utkast" || c.before_sum == null || c.amount == null || !c.sent_at) throw new Error("Endringen er ikke sendt");
  const photos = await loadPhotos(admin, c.change_photos.map((p) => p.storage_path));
  const approvers = c.change_recipients.filter((r) => r.role_at_send === "approver").map((r) => nameOf(r.user_id) || r.email);
  const pdf = await renderToBuffer(
    createElement(ChangePdf, {
      project: { name: project.name, kontrakt: project.kontrakt, byggherre: project.byggherre },
      change: {
        nr: c.nr,
        title: c.title,
        description: c.description,
        amount: Number(c.amount),
        days: c.days,
        beforeSum: Number(c.before_sum),
        sentAt: c.sent_at,
        decided: c.decided_at && (c.status === "godkjent" || c.status === "avvist")
          ? { status: c.status, by: nameOf(c.decided_by), at: c.decided_at, comment: c.decision_comment }
          : null,
      },
      from: { name: nameOf(c.sent_by ?? c.created_by), company: project.companies?.name ?? null },
      approvers,
      photos,
    }) as Parameters<typeof renderToBuffer>[0],
  );
  const sha = createHash("sha256").update(pdf).digest("hex");
  const path = `${project.id}/pdf/${c.id}.pdf`;
  // Første PDF lagres for alltid. Vi skriver aldri over en PDF som er sendt.
  if (!c.pdf_path) {
    const { error } = await admin.storage.from("prosjekter").upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (error) throw new Error("Kunne ikke lagre PDF");
    await admin.from("changes").update({ pdf_path: path, pdf_sha256: sha }).eq("id", c.id);
    return { pdf, sha, path, filename: pdfFilename(c.nr, c.title) };
  }
  const { data } = await admin.storage.from("prosjekter").download(c.pdf_path);
  if (!data) throw new Error("Fant ikke PDF");
  const stored = Buffer.from(await data.arrayBuffer());
  return { pdf: stored, sha: c.pdf_sha256!, path: c.pdf_path, filename: pdfFilename(c.nr, c.title) };
}

export type DeliveryResult = { sent: number; failed: string[] };

/**
 * Sender endringsmeldingen til alle mottakerne, én e-post hver.
 * Godkjennere får en personlig svar-lenke (bare hashen lagres). Kopimottakere får den til orientering.
 */
export async function deliverChange(changeId: string, opts: { resend?: boolean; actorId?: string } = {}): Promise<DeliveryResult> {
  const admin = createAdminClient();
  const { pdf, filename } = await buildAndStorePdf(changeId);
  const { c, project, people, nameOf } = await loadForDelivery(admin, changeId);
  const photos = (await loadPhotos(admin, c.change_photos.slice(0, MAX_PHOTOS_IN_MAIL).map((p) => p.storage_path)));
  const inline: Attachment[] = photos.map((p, i) => ({
    filename: `bilde-${i + 1}.${p.format}`,
    contentId: `bilde-${i + 1}.${p.format}`,
    content: p.data,
    contentType: p.format === "png" ? "image/png" : "image/jpeg",
  }));
  const approverNames = c.change_recipients.filter((r) => r.role_at_send === "approver").map((r) => nameOf(r.user_id) || r.email);
  const senderId = opts.actorId ?? c.sent_by ?? c.created_by;
  const senderName = nameOf(senderId) || "Varselvakt";
  const senderEmail = senderId ? people.get(senderId)?.email : undefined;
  const projectUrl = `${publicEnv.NEXT_PUBLIC_APP_URL}/p/${project.id}`;
  const pending = c.status === "sendt";

  const result: DeliveryResult = { sent: 0, failed: [] };
  for (const r of c.change_recipients) {
    let replyUrl: string | null = null;
    if (r.role_at_send === "approver" && pending) {
      const { token, hash } = newToken();
      await admin.from("reply_tokens").insert({
        change_id: c.id,
        user_id: r.user_id,
        token_hash: hash,
        expires_at: new Date(Date.now() + REPLY_DAYS * 864e5).toISOString(),
      });
      replyUrl = `${publicEnv.NEXT_PUBLIC_APP_URL}/svar/${token}`;
    }
    const props = {
      projectName: project.name,
      senderName,
      nr: c.nr,
      title: c.title,
      description: c.description,
      days: c.days,
      amount: Number(c.amount),
      beforeSum: Number(c.before_sum),
      photoUrls: inline.map((a) => `cid:${a.contentId}`),
      replyUrl,
      approverNames,
      projectUrl,
      resend: opts.resend,
      replyByMail: inboundMailEnabled(),
    };
    try {
      const { html, text } = await renderMail(createElement(ChangeMail, props));
      const sent = await sendMail({
        to: r.email,
        subject: changeSubject({ nr: c.nr, title: c.title, projectName: project.name }),
        html,
        text,
        fromName: senderName,
        replyTo: replyAddress(project.code, senderEmail),
        attachments: [{ filename, content: pdf, contentType: "application/pdf" }, ...inline],
        tags: { change_id: c.id, user_id: r.user_id },
      });
      await admin.from("change_recipients").update({ mailgun_message_id: sent.messageId }).eq("change_id", c.id).eq("user_id", r.user_id);
      result.sent++;
    } catch {
      result.failed.push(r.email);
    }
  }

  await admin.from("events").insert({
    company_id: project.company_id,
    project_id: project.id,
    change_id: c.id,
    actor_user_id: opts.actorId ?? c.sent_by,
    type: opts.resend ? "change.resent" : "change.delivered",
    data: { nr: c.nr, sent: result.sent, failed: result.failed, pdf: filename },
  });
  return result;
}

/** Sender «decision» til alle deltakere etter at et svar er registrert. */
export async function notifyDecision(changeId: string) {
  const admin = createAdminClient();
  const { c, project, people, nameOf } = await loadForDelivery(admin, changeId);
  if (c.status !== "godkjent" && c.status !== "avvist") return;
  const { data: all } = await admin.from("changes").select("status, amount").eq("project_id", project.id);
  const sums = projectSums({
    contractSum: project.contract_sum,
    changes: (all ?? []).map((x) => ({ status: x.status as ChangeStatus, amount: x.amount })),
  });
  const { data: members } = await admin.from("project_members").select("user_id, users!project_members_user_id_fkey(email)").eq("project_id", project.id);
  const props = {
    projectName: project.name,
    nr: c.nr,
    title: c.title,
    status: c.status,
    byName: nameOf(c.decided_by),
    comment: c.decision_comment,
    contractSumBefore: sums.before,
    contractSumAfter: sums.after,
    projectUrl: `${publicEnv.NEXT_PUBLIC_APP_URL}/p/${project.id}`,
  } as const;
  const { html, text } = await renderMail(createElement(DecisionMail, props));
  const firstMessageId = c.change_recipients.find((r) => r.mailgun_message_id)?.mailgun_message_id ?? undefined;
  for (const m of members ?? []) {
    if (!m.users?.email) continue;
    try {
      await sendMail({
        to: m.users.email,
        subject: decisionSubject(props),
        html,
        text,
        replyTo: replyAddress(project.code, people.get(c.sent_by ?? c.created_by ?? "")?.email),
        inReplyTo: firstMessageId,
      });
    } catch {
      // Svaret er registrert uansett. Feil i utsending vises i loggen.
    }
  }
}

/** Kvittering til den som svarte. */
export async function sendReceipt(changeId: string) {
  const admin = createAdminClient();
  const { c, project, people } = await loadForDelivery(admin, changeId);
  if ((c.status !== "godkjent" && c.status !== "avvist") || !c.decided_by || !c.decided_at) return;
  const who = people.get(c.decided_by);
  if (!who) return;
  const { default: Receipt, receiptSubject } = await import("@/emails/Receipt");
  const props = {
    name: displayName(who),
    projectName: project.name,
    nr: c.nr,
    title: c.title,
    amount: Number(c.amount),
    status: c.status,
    decidedAt: c.decided_at,
    comment: c.decision_comment,
  } as const;
  const { html, text } = await renderMail(createElement(Receipt, props));
  await sendMail({ to: who.email, subject: receiptSubject(props), html, text, replyTo: replyAddress(project.code, people.get(c.sent_by ?? c.created_by ?? "")?.email) });
}
