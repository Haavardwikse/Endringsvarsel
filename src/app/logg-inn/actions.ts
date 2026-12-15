"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";
import { publicEnv } from "@/lib/env";
import { emailRedirectUrl } from "@/lib/auth-redirect";

export type LoginState =
  | { step: "email"; error?: string; email?: string }
  | { step: "code"; email: string; error?: string };

const emailSchema = z.email().transform((e) => e.trim().toLowerCase());
const codeSchema = z.string().trim().regex(/^[0-9]{6}$/);

/** Sender e-post med innloggingslenke og sekssifret kode. Oppretter aldri nye brukere. */
export async function sendLoginEmail(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return { step: "email", error: "Skriv inn e-postadressen din.", email: String(form.get("email") ?? "") };
  const email = parsed.data;

  const next = safeNext(form.get("neste") as string | null);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: emailRedirectUrl(next) },
  });

  // Ukjente adresser får samme svar som kjente, så ingen kan finne ut hvem som har bruker.
  // Supabase begrenser antall forsøk per adresse og IP.
  if (error && error.status === 429) {
    return { step: "email", email, error: "For mange forsøk. Vent litt og prøv igjen." };
  }
  return { step: "code", email };
}

/** Logger inn med koden fra e-posten. Brukes når lenken åpnes i en annen nettleser enn appen. */
export async function verifyLoginCode(prev: LoginState, form: FormData): Promise<LoginState> {
  const email = emailSchema.safeParse(prev.email || form.get("email")).data ?? "";
  const code = codeSchema.safeParse(form.get("code"));
  if (!code.success) return { step: "code", email, error: "Koden har seks siffer." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code.data, type: "email" });
  if (error) return { step: "code", email, error: "Koden stemmer ikke eller er utløpt. Be om en ny." };

  redirect(safeNext(form.get("neste") as string | null));
}

/** «Fortsett med Microsoft» (Entra ID). */
export async function signInWithMicrosoft(form: FormData) {
  const supabase = await createClient();
  const next = safeNext(form.get("neste") as string | null);
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "azure",
    options: {
      scopes: "openid email profile offline_access",
      redirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/callback?neste=${encodeURIComponent(next)}`,
    },
  });
  if (error || !data.url) redirect("/logg-inn?feil=microsoft");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/logg-inn");
}
