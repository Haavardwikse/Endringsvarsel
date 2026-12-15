"use server";

import { redirect } from "next/navigation";
import { emailRedirectUrl } from "@/lib/auth-redirect";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const companySchema = z.object({
  company: z.string().trim().min(1, "Skriv inn firmanavnet").max(200),
  orgnr: z
    .string()
    .trim()
    .transform((s) => s.replace(/\s/g, ""))
    .refine((s) => s === "" || /^\d{9}$/.test(s), "Organisasjonsnummeret har ni siffer")
    .transform((s) => s || null),
  name: z.string().trim().min(1, "Skriv inn navnet ditt").max(200),
  // Felle for roboter: skjult felt som mennesker lar stå tomt.
  website: z.string().max(0).optional(),
});
const emailSchema = z.email("Skriv inn en gyldig e-postadresse").transform((e) => e.trim().toLowerCase());

export type RegisterState = { error?: string; sent?: string; values?: Record<string, string> };

async function createCompany(userId: string, d: z.infer<typeof companySchema>) {
  const admin = createAdminClient();
  const { data: company, error } = await admin
    .from("companies")
    .insert({ name: d.company, orgnr: d.orgnr, status: "trial", plan: "standard", billing: "stripe" })
    .select("id")
    .single();
  if (error || !company) return false;
  await admin.from("users").update({ company_id: company.id, is_admin: true, name: d.name }).eq("id", userId);
  await admin.from("events").insert({ company_id: company.id, actor_user_id: userId, type: "company.registered", data: { name: d.company } });
  return true;
}

/**
 * Registrerer et nytt firma med prøveperiode. Den som registrerer, blir administrator.
 * Vi logger aldri inn noen uten at de har bekreftet e-postadressen (lenke eller kode).
 * Betaling (Stripe) kobles på i steg 7.
 */
export async function register(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  const raw = Object.fromEntries(form) as Record<string, string>;
  const parsed = companySchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Sjekk feltene", values: raw };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;

  // Innlogget (for eksempel en byggherre som vil ta i bruk Varselvakt selv): knytt firmaet til denne brukeren.
  if (me) {
    const { data: user } = await supabase.from("users").select("company_id").eq("id", me).single();
    if (user?.company_id) redirect("/");
    if (!(await createCompany(me, parsed.data))) return { error: "Kunne ikke registrere firmaet. Prøv igjen.", values: raw };
    redirect("/");
  }

  const email = emailSchema.safeParse(raw.email);
  if (!email.success) return { error: email.error.issues[0]?.message, values: raw };
  const admin = createAdminClient();
  const { data: existing } = await admin.from("users").select("id").eq("email", email.data).maybeSingle();

  if (!existing) {
    const { data, error } = await admin.auth.admin.createUser({
      email: email.data,
      email_confirm: true,
      user_metadata: { name: parsed.data.name },
    });
    if (error || !data.user || !(await createCompany(data.user.id, parsed.data))) {
      return { error: "Kunne ikke registrere. Prøv igjen.", values: raw };
    }
  }
  // Finnes brukeren fra før, røper vi det ikke: personen får en innloggingslenke og fullfører etter innlogging.
  await supabase.auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: false, emailRedirectTo: emailRedirectUrl("/") },
  });
  return { sent: email.data };
}
