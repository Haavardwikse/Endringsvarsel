import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

/** Lager en testbruker direkte i lokal Supabase (som om firmaet hadde invitert ham). */
export async function createTestUser(name = "Ole Hansen") {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY mangler (se .env.local)");
  const admin = createClient(SUPABASE_URL, key, { auth: { persistSession: false } });
  const email = `ole.${randomUUID().slice(0, 8)}@test.no`;
  const { error } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { name } });
  if (error) throw error;
  return { email, name };
}

/** Henter siste e-post til adressen fra Mailpit (lokal e-postfanger i Supabase). */
export async function latestMail(to: string, timeoutMs = 10_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const r = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const list = (await r.json()) as { messages?: { ID: string }[] };
    if (list.messages?.length) {
      const m = await (await fetch(`${MAILPIT_URL}/api/v1/message/${list.messages[0]!.ID}`)).json();
      return m as { Subject: string; HTML: string; Text: string };
    }
    await new Promise((res) => setTimeout(res, 300));
  }
  throw new Error(`Ingen e-post til ${to}`);
}

export const uniqueEmail = (name: string) => `${name}.${randomUUID().slice(0, 8)}@test.no`;

/** Henter sekssifret kode fra siste innloggings-e-post. */
export async function latestCode(to: string) {
  const mail = await latestMail(to);
  const code = mail.Text.match(/\b(\d{6})\b/)?.[1] ?? mail.HTML.match(/>(\d{6})</)?.[1];
  if (!code) throw new Error("Fant ingen kode i e-posten");
  return code;
}

/** Første lenke i siste e-post til adressen som matcher mønsteret. */
export async function latestLink(to: string, pattern: RegExp) {
  const mail = await latestMail(to);
  const link = [...mail.HTML.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!.replaceAll("&amp;", "&")).find((h) => pattern.test(h));
  if (!link) throw new Error(`Fant ingen lenke som matcher ${pattern}`);
  return { link, mail };
}
