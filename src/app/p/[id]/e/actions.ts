"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { headers } from "next/headers";
import { aiSuggestEnabled, suggestChange, transcribe, transcribeEnabled } from "@/lib/ai";
import { deliverChange, notifyDecision, sendReceipt } from "@/lib/changes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();

const draftSchema = z.object({
  title: z.string().trim().max(200),
  description: z.string().trim().max(20000),
  /** null = ikke fylt inn. Negativ = fradrag. */
  amount: z.number().finite().min(-1e11).max(1e11).nullable(),
  days: z.number().int().min(0).max(3650).nullable(),
  /** Felter som fortsatt er merket som fylt ut av KI (de brukeren ikke har redigert). */
  aiFields: z.record(z.string(), z.enum(["ai", "missing"])),
});
export type DraftInput = z.infer<typeof draftSchema>;

export type SaveResult = { ok: true; changeId: string } | { ok: false; error: string };

/** Lagrer utkast (nytt eller eksisterende). RLS sikrer at bare interne deltakere kan, og bare på utkast. */
export async function saveDraft(projectId: string, changeId: string | null, input: DraftInput): Promise<SaveResult> {
  const pid = uuid.parse(projectId);
  const d = draftSchema.safeParse(input);
  if (!d.success) return { ok: false, error: "Sjekk feltene" };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return { ok: false, error: "Du er ikke logget inn." };
  const row = {
    title: d.data.title,
    description: d.data.description,
    amount: d.data.amount,
    days: d.data.days || null,
    ai_fields: d.data.aiFields,
  };
  if (changeId) {
    const { error, count } = await supabase.from("changes").update(row, { count: "exact" }).eq("id", uuid.parse(changeId)).eq("project_id", pid);
    if (error || !count) return { ok: false, error: "Kunne ikke lagre. Er endringen allerede sendt?" };
    revalidatePath(`/p/${pid}`);
    return { ok: true, changeId };
  }
  const { data, error } = await supabase.from("changes").insert({ ...row, project_id: pid, created_by: me }).select("id").single();
  if (error || !data) return { ok: false, error: "Kunne ikke lagre utkastet." };
  revalidatePath(`/p/${pid}`);
  return { ok: true, changeId: data.id };
}

export async function deleteDraft(projectId: string, changeId: string) {
  const pid = uuid.parse(projectId), cid = uuid.parse(changeId);
  const supabase = await createClient();
  const { data: photos } = await supabase.from("change_photos").select("storage_path").eq("change_id", cid);
  const { count } = await supabase.from("changes").delete({ count: "exact" }).eq("id", cid).eq("status", "utkast");
  if (count && photos?.length) await supabase.storage.from("prosjekter").remove(photos.map((p) => p.storage_path));
  revalidatePath(`/p/${pid}`);
  redirect(`/p/${pid}`);
}

export async function removePhoto(projectId: string, photoId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("change_photos").delete().eq("id", uuid.parse(photoId)).select("storage_path").maybeSingle();
  if (data) await supabase.storage.from("prosjekter").remove([data.storage_path]);
  revalidatePath(`/p/${uuid.parse(projectId)}`);
}

export type SendResult = { ok: false; error: string } | { ok: true };

/**
 * Sender endringen. Sjekker KI-feltene, markerer som sendt i databasen (send_change sjekker tilgang og beløp),
 * og lager så PDF og e-post til alle.
 */
export async function sendChange(projectId: string, changeId: string, input: DraftInput, checkedAi: boolean): Promise<SendResult> {
  const pid = uuid.parse(projectId), cid = uuid.parse(changeId);
  const saved = await saveDraft(pid, cid, input);
  if (!saved.ok) return saved;
  if (input.amount === null) return { ok: false, error: "Fyll inn beløp (0 hvis det bare gjelder tid)." };
  if (!input.title.trim()) return { ok: false, error: "Skriv kort hva endringen gjelder." };
  if (Object.keys(input.aiFields).length && !checkedAi) {
    return { ok: false, error: "Bekreft at du har sjekket forslaget fra KI." };
  }
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const { error } = await supabase.rpc("send_change", { p_change: cid });
  if (error) return { ok: false, error: error.code === "23514" ? "Beløp eller tittel mangler." : "Kunne ikke sende. Har du tilgang?" };
  // Endringen er sendt (låst og logget) uansett. Kom ikke e-postene frem, viser vi det tydelig på neste side.
  let failed = 0;
  try {
    const r = await deliverChange(cid, { actorId: claims?.claims?.sub });
    failed = r.failed.length;
  } catch {
    failed = -1;
  }
  revalidatePath(`/p/${pid}`);
  redirect(`/p/${pid}/e/${cid}?sendt=1${failed ? `&feilet=${failed}` : ""}`);
}

/** «Send på nytt»: samme PDF, nye personlige lenker til godkjennere som ikke har svart. */
export async function resendChange(projectId: string, changeId: string) {
  const pid = uuid.parse(projectId), cid = uuid.parse(changeId);
  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("is_internal_member", { p_project: pid });
  const { data: c } = await supabase.from("changes").select("status, project_id").eq("id", cid).single();
  if (!allowed || !c || c.project_id !== pid || c.status === "utkast") return { ok: false as const, error: "Ingen tilgang" };
  const { data: claims } = await supabase.auth.getClaims();
  try {
    const r = await deliverChange(cid, { resend: true, actorId: claims?.claims?.sub });
    revalidatePath(`/p/${pid}/e/${cid}`);
    return { ok: true as const, sent: r.sent, failed: r.failed };
  } catch {
    return { ok: false as const, error: "Kunne ikke sende. Prøv igjen om litt." };
  }
}

const decisionSchema = z.object({
  decided_by: z.uuid(),
  status: z.enum(["godkjent", "avvist"]),
  comment: z.string().trim().max(2000),
});

/** «Registrer svar fra telefon eller møte». */
export async function registerDecision(projectId: string, changeId: string, _prev: { error?: string }, form: FormData) {
  const pid = uuid.parse(projectId), cid = uuid.parse(changeId);
  const d = decisionSchema.safeParse(Object.fromEntries(form));
  if (!d.success) return { error: "Sjekk feltene" };
  if (d.data.status === "avvist" && !d.data.comment) return { error: "Skriv en kommentar når endringen er avvist." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("decide_change", {
    p_change: cid,
    p_decided_by: d.data.decided_by,
    p_status: d.data.status,
    p_comment: d.data.comment,
    p_via: "manual",
  });
  if (error || !data) return { error: "Kunne ikke registrere svaret." };
  const row = Array.isArray(data) ? data[0] : data;
  if (row.decided_by !== d.data.decided_by || row.status !== d.data.status) {
    return { error: "Endringen er allerede besvart." };
  }
  await notifyDecision(cid);
  revalidatePath(`/p/${pid}/e/${cid}`);
  revalidatePath(`/p/${pid}`);
  return {};
}

const answerSchema = z.object({
  status: z.enum(["godkjent", "avvist"]),
  comment: z.string().trim().max(2000),
});

/**
 * Godkjenneren svarer inne i appen (innlogget), i stedet for via lenken i e-posten.
 * Tilgang sjekkes eksplisitt som den innloggede før admin-klienten brukes: personen må være godkjenner i prosjektet.
 */
export async function answerAsApprover(projectId: string, changeId: string, _prev: { error?: string }, form: FormData) {
  const pid = uuid.parse(projectId), cid = uuid.parse(changeId);
  const d = answerSchema.safeParse({ status: form.get("status"), comment: form.get("comment") ?? "" });
  if (!d.success) return { error: "Velg godkjenn eller avvis." };
  if (d.data.status === "avvist" && !d.data.comment) return { error: "Skriv kort hvorfor endringen avvises." };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return { error: "Du er ikke logget inn." };
  const { data: member } = await supabase.from("project_members").select("role").eq("project_id", pid).eq("user_id", me).maybeSingle();
  const { data: c } = await supabase.from("changes").select("status, project_id").eq("id", cid).maybeSingle();
  if (member?.role !== "approver" || !c || c.project_id !== pid) return { error: "Du har ikke fullmakt til å godkjenne i dette prosjektet." };
  if (c.status !== "sendt") {
    revalidatePath(`/p/${pid}/e/${cid}`);
    return { error: "Endringen er allerede besvart." };
  }

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const ua = h.get("user-agent")?.slice(0, 500) ?? null;
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("decide_change", {
    p_change: cid,
    p_decided_by: me,
    p_status: d.data.status,
    p_comment: d.data.comment,
    p_via: "confirm_page",
    p_ip: ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : undefined,
    p_user_agent: ua ?? undefined,
  });
  if (error || !data) return { error: "Kunne ikke registrere svaret. Prøv igjen." };
  const row = Array.isArray(data) ? data[0] : data;
  if (row.decided_by === me && row.status === d.data.status) {
    await Promise.allSettled([notifyDecision(cid), sendReceipt(cid)]);
  }
  revalidatePath(`/p/${pid}/e/${cid}`);
  revalidatePath(`/p/${pid}`);
  return {};
}

/** warning: «tale» = opptaket ble ikke til tekst, «ki» = KI-en svarte ikke (det som ble sagt står i beskrivelsen). */
export type SuggestResult = { ok: true; warning?: "tale" | "ki" } | { ok: false; error: string };

/**
 * «Knips og snakk»: gjør opptak og bilder på et utkast om til et forslag.
 * Lyden ligger i bøtta «lyd» bare til den er gjort om til tekst, og slettes så.
 * Feiler KI-en, lagres det formannen sa i beskrivelsen, så ingenting går tapt.
 */
export async function suggestDraft(projectId: string, changeId: string, audioPath: string | null, typed: string): Promise<SuggestResult> {
  const pid = uuid.parse(projectId), cid = uuid.parse(changeId);
  const text = z.string().max(5000).parse(typed).trim();
  if (audioPath !== null && !new RegExp(`^${pid}/${cid}/[0-9a-f-]{36}\\.(webm|ogg|mp4|m4a|aac|wav)$`).test(audioPath)) {
    return { ok: false, error: "Ugyldig opptak." };
  }
  const supabase = await createClient();
  // Tilgang: bare interne deltakere, og bare på utkast i dette prosjektet (RLS + eksplisitt sjekk før admin-klienten).
  const [{ data: allowed }, { data: c }, { data: p }] = await Promise.all([
    supabase.rpc("is_internal_member", { p_project: pid }),
    supabase.from("changes").select("id, status, project_id, change_photos(storage_path)").eq("id", cid).eq("project_id", pid).maybeSingle(),
    supabase.from("projects").select("name, kontrakt, project_words(word)").eq("id", pid).maybeSingle(),
  ]);
  if (!allowed || !c || !p || c.status !== "utkast") return { ok: false, error: "Ingen tilgang til utkastet." };
  if (!aiSuggestEnabled()) return { ok: false, error: "KI-forslag er ikke slått på." };
  const words = p.project_words.map((w) => w.word);

  let transcript = "";
  let warning: "tale" | "ki" | undefined;
  if (audioPath) {
    const admin = createAdminClient();
    try {
      if (!transcribeEnabled()) throw new Error("av");
      const { data: audio, error } = await admin.storage.from("lyd").download(audioPath);
      if (error || !audio) throw error ?? new Error("Fant ikke opptaket");
      transcript = await transcribe(audio, audioPath.split("/").pop()!, words);
    } catch {
      warning = "tale";
    } finally {
      await admin.storage.from("lyd").remove([audioPath]);
    }
  }
  const spoken = [transcript, text].filter(Boolean).join("\n\n");

  const photos = (
    await Promise.all(
      c.change_photos.slice(0, 6).map(async (ph) => {
        const { data } = await supabase.storage.from("prosjekter").download(ph.storage_path);
        if (!data) return null;
        const type = data.type.split(";")[0];
        if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return null; // f.eks. HEIC
        return { data: Buffer.from(await data.arrayBuffer()).toString("base64"), mediaType: type as "image/jpeg" | "image/png" | "image/webp" };
      }),
    )
  ).filter((x) => x !== null);

  if (!spoken && !photos.length) {
    return { ok: false, error: warning ? "Fikk ikke gjort opptaket om til tekst. Prøv igjen, eller skriv noen ord." : "Ta et bilde eller si noe om endringen først." };
  }

  try {
    const s = await suggestChange({ projectName: p.name, contract: p.kontrakt, words, text: spoken, photos });
    const aiFields: Record<string, "ai" | "missing"> = { title: "ai", description: "ai", amount: s.amount == null ? "missing" : "ai" };
    if (s.days != null && s.days > 0) aiFields.days = "ai";
    const { error } = await supabase
      .from("changes")
      .update({
        title: s.title.trim().slice(0, 200),
        description: s.description.trim(),
        amount: s.amount,
        days: s.days != null && s.days > 0 ? Math.min(s.days, 3650) : null,
        ai_fields: aiFields,
        transcript: spoken || null,
      })
      .eq("id", cid)
      .eq("status", "utkast");
    if (error) return { ok: false, error: "Kunne ikke lagre forslaget." };
  } catch {
    // KI-en svarte ikke. Ta vare på det som ble sagt, så kan det skrives ferdig for hånd.
    await supabase.from("changes").update({ description: spoken, transcript: spoken || null }).eq("id", cid).eq("status", "utkast");
    warning = "ki";
  }
  revalidatePath(`/p/${pid}`);
  return { ok: true, warning };
}
