"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addMember, type AddMemberResult } from "@/lib/members";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();
const CONTRACTS = ["NS 8405", "NS 8406", "NS 8407", "NS 8415", "NS 8416", "NS 8417", "Annen"] as const;

/** «1 250 000», «1250000,50» og «1 250 000 kr» → 1250000.5. Tomt → null. */
const amountField = z
  .string()
  .trim()
  .transform((s) => s.replace(/\s|kr| /gi, "").replace(",", "."))
  .refine((s) => s === "" || /^-?\d+(\.\d{1,2})?$/.test(s), "Skriv beløpet med tall")
  .transform((s) => (s === "" ? null : Number(s)));

export type FormState = { ok?: boolean; error?: string; message?: string };

const projectSchema = z.object({
  name: z.string().trim().min(1, "Prosjektet må ha et navn").max(200),
  byggherre: z.string().trim().max(200).transform((s) => s || null),
  kontrakt: z.union([z.enum(CONTRACTS), z.literal("")]).transform((s) => s || null),
  contract_sum: amountField,
});

export async function updateProject(projectId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const id = uuid.parse(projectId);
  const parsed = projectSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Sjekk feltene" };
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("projects")
    .update({ ...parsed.data, needs_check: false }, { count: "exact" })
    .eq("id", id);
  if (error || !count) return { error: "Kunne ikke lagre. Har du tilgang til å endre prosjektet?" };
  revalidatePath(`/p/${id}`);
  return { ok: true, message: "Lagret" };
}

export async function confirmProject(projectId: string) {
  const id = uuid.parse(projectId);
  const supabase = await createClient();
  await supabase.from("projects").update({ needs_check: false }).eq("id", id);
  revalidatePath(`/p/${id}`);
}

const memberSchema = z.object({
  email: z.email("Skriv inn en gyldig e-postadresse").transform((e) => e.trim().toLowerCase()),
  name: z.string().trim().max(200).optional().transform((s) => s || undefined),
  role: z.enum(["approver", "copy"]).default("copy"),
  internal: z.literal("on").optional().transform(Boolean),
});

export async function addMemberAction(projectId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const id = uuid.parse(projectId);
  const parsed = memberSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Sjekk feltene" };
  const r: AddMemberResult = await addMember({ projectId: id, ...parsed.data });
  revalidatePath(`/p/${id}`);
  return r.ok ? { ok: true, message: r.message } : { error: r.error };
}

export async function setRole(projectId: string, userId: string, role: "approver" | "copy") {
  const id = uuid.parse(projectId);
  const supabase = await createClient();
  await supabase
    .from("project_members")
    .update({ role: z.enum(["approver", "copy"]).parse(role) })
    .eq("project_id", id)
    .eq("user_id", uuid.parse(userId));
  revalidatePath(`/p/${id}`);
}

export async function removeMember(projectId: string, userId: string): Promise<FormState> {
  const id = uuid.parse(projectId);
  const supabase = await createClient();
  const { error } = await supabase.from("project_members").delete().eq("project_id", id).eq("user_id", uuid.parse(userId));
  revalidatePath(`/p/${id}`);
  return error ? { error: "Prosjektet må ha minst én deltaker fra firmaet ditt." } : { ok: true };
}

export async function addWords(projectId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const id = uuid.parse(projectId);
  const words = z
    .string()
    .parse(form.get("words") ?? "")
    .split(",")
    .map((w) => w.trim().replace(/\s+/g, " "))
    .filter((w) => w.length > 0 && w.length <= 60);
  if (!words.length) return { error: "Skriv inn ett eller flere ord, skilt med komma." };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("project_words").select("word").eq("project_id", id);
  const have = new Set((existing ?? []).map((w) => w.word.toLowerCase()));
  const fresh = [...new Map(words.filter((w) => !have.has(w.toLowerCase())).map((w) => [w.toLowerCase(), w])).values()];
  if (fresh.length) {
    const { error } = await supabase.from("project_words").insert(fresh.map((word) => ({ project_id: id, word })));
    if (error) return { error: "Kunne ikke lagre ordene." };
  }
  revalidatePath(`/p/${id}`);
  return { ok: true };
}

export async function removeWord(projectId: string, word: string) {
  const id = uuid.parse(projectId);
  const supabase = await createClient();
  await supabase.from("project_words").delete().eq("project_id", id).eq("word", z.string().max(60).parse(word));
  revalidatePath(`/p/${id}`);
}
