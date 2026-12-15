import { createElement } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { classify, mailgunWebhook, messageIdVariants, readTags, verifyMailgunSignature } from "@/lib/mail/webhook";
import { renderMail } from "@/lib/mail/render";
import { sendMail } from "@/lib/mail/send";
import Bounce, { bounceSubject } from "@/emails/Bounce";

/**
 * Mailgun forteller oss om en endringsmelding ble levert, åpnet eller ikke kom frem.
 * Kallet må være signert med webhook-nøkkelen. 406 betyr «ikke prøv igjen» for Mailgun.
 */
export async function POST(req: Request) {
  const body = mailgunWebhook.safeParse(await req.json().catch(() => null));
  if (!body.success) return new Response("Ugyldig", { status: 406 });
  if (!verifyMailgunSignature(body.data.signature, process.env.MAILGUN_WEBHOOK_SIGNING_KEY ?? "")) {
    return new Response("Feil signatur", { status: 406 });
  }
  const ev = body.data["event-data"];
  const kind = classify(ev.event, ev.severity);
  if (!kind) return Response.json({ ok: true, ignored: ev.event });

  const admin = createAdminClient();
  // Finn mottakeren: først via merkelappen, ellers via Message-ID.
  const tags = readTags(ev["user-variables"]);
  let q = admin.from("change_recipients").select("change_id, user_id, email, delivered_at, opened_at, bounced_at");
  if (tags) q = q.eq("change_id", tags.change_id).eq("user_id", tags.user_id);
  else if (ev.message?.headers?.["message-id"]) q = q.in("mailgun_message_id", messageIdVariants(ev.message.headers["message-id"]));
  else return Response.json({ ok: true, ignored: "ukjent e-post" });
  const { data: rec } = await q.maybeSingle();
  if (!rec) return Response.json({ ok: true, ignored: "ukjent mottaker" });

  const at = ev.timestamp ? new Date(ev.timestamp * 1000).toISOString() : new Date().toISOString();
  const column = (`${kind}_at`) as "delivered_at" | "opened_at" | "bounced_at";
  const patch = kind === "delivered" ? { delivered_at: at } : kind === "opened" ? { opened_at: at } : { bounced_at: at };
  // Bare første gang teller. Da blir både loggen og bounce-e-posten sendt bare én gang.
  const { data: updated } = await admin
    .from("change_recipients")
    .update(patch)
    .eq("change_id", rec.change_id)
    .eq("user_id", rec.user_id)
    .is(column, null)
    .select("change_id");
  if (!updated?.length) return Response.json({ ok: true, duplicate: true });

  const { data: change } = await admin
    .from("changes")
    .select("id, nr, title, sent_by, project_id, projects(id, name, company_id)")
    .eq("id", rec.change_id)
    .single();
  if (!change?.projects) return Response.json({ ok: true });

  const reason = ev["delivery-status"]?.description || ev["delivery-status"]?.message || null;
  await admin.from("events").insert({
    company_id: change.projects.company_id,
    project_id: change.project_id,
    change_id: change.id,
    type: `mail.${kind}`,
    data: { nr: change.nr, user_id: rec.user_id, email: rec.email, ...(kind === "bounced" && reason ? { reason: reason.slice(0, 300) } : {}) },
  });

  if (kind === "bounced" && change.sent_by) {
    const { data: sender } = await admin.from("users").select("email").eq("id", change.sent_by).single();
    if (sender) {
      const props = {
        projectName: change.projects.name,
        nr: change.nr,
        title: change.title,
        email: rec.email,
        reason: reason ? reason.slice(0, 300) : null,
        url: `${publicEnv.NEXT_PUBLIC_APP_URL}/p/${change.project_id}/e/${change.id}`,
      };
      const { html, text } = await renderMail(createElement(Bounce, props));
      await sendMail({ to: sender.email, subject: bounceSubject(props), html, text }).catch(() => undefined);
    }
  }
  return Response.json({ ok: true });
}
