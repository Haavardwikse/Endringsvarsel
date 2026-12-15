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

/** Alle e-poster til adressen, nyeste først. */
export async function allMail(to: string) {
  const r = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  const list = (await r.json()) as { messages?: { ID: string; Subject: string }[] };
  return list.messages ?? [];
}

export async function mailById(id: string) {
  return (await (await fetch(`${MAILPIT_URL}/api/v1/message/${id}`)).json()) as {
    Subject: string; HTML: string; Text: string; MessageID: string; Attachments: { FileName: string; ContentType: string }[]; Inline: { FileName: string }[];
  };
}

/** Registrerer et firma og logger inn (koden fra e-posten). */
export async function registerCompany(page: import("@playwright/test").Page, name: string, company: string) {
  const email = uniqueEmail(name.split(" ")[0]!.toLowerCase());
  await page.goto("/registrer");
  await page.getByLabel("Firmanavn").fill(company);
  await page.getByLabel("Navnet ditt").fill(name);
  await page.getByLabel("Jobb-e-post").fill(email);
  await page.getByRole("button", { name: "Start prøveperioden" }).click();
  await page.getByLabel("Kode fra e-posten").fill(await latestCode(email));
  await page.getByRole("button", { name: "Fortsett" }).click();
  await page.getByRole("heading", { name: "Prosjekter" }).waitFor();
  return email;
}

/** Lager et prosjekt med kontraktssum og åpner det. */
export async function createProject(page: import("@playwright/test").Page, name: string, sum: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Lag nytt prosjekt" }).click();
  await page.getByLabel("Prosjektnavn").fill(name);
  await page.getByLabel("Byggherre / oppdragsgiver").fill("Fjordby kommune");
  await page.getByLabel(/Kontraktssum/).fill(sum);
  await page.getByRole("button", { name: "Opprett prosjekt" }).click();
  await page.getByRole("heading", { name }).waitFor();
}

export async function addMember(page: import("@playwright/test").Page, email: string, opts: { approver?: boolean } = {}) {
  await page.getByLabel("E-post til ny deltaker").fill(email);
  if (opts.approver) await page.getByLabel("Kan godkjenne").check();
  await page.getByRole("button", { name: "Legg til", exact: true }).first().click();
  // Vent på beskjeden om akkurat denne personen (en tidligere beskjed kan fortsatt vises).
  const esc = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await page.getByText(new RegExp(`(Invitasjon sendt til ${esc}|${esc} er lagt til)`)).first().waitFor();
}

/** Lager og sender en endringsmelding fra prosjektsiden. Returnerer adressen til endringen. */
export async function sendChange(page: import("@playwright/test").Page, title: string, amount: string) {
  await page.getByRole("button", { name: "+ Ny endringsmelding" }).click();
  await page.getByLabel("Hva gjelder endringen?").fill(title);
  await page.getByLabel(/^Beløp eks\. mva/).fill(amount);
  await page.getByRole("button", { name: "Forhåndsvis og send" }).click();
  await page.getByRole("dialog", { name: "Forhåndsvisning" }).getByRole("button", { name: "Send nå" }).click();
  await page.getByText(/er sendt til \d+ person/).waitFor({ timeout: 20_000 });
  return page.url().replace(/\?.*$/, "");
}

/** Svar-lenken (/svar/…) i endringsmeldingen til adressen. */
export async function replyLink(to: string) {
  let m: { ID: string } | undefined;
  for (let i = 0; i < 30 && !m; i++) {
    m = (await allMail(to)).find((x) => x.Subject.startsWith("Endringsmelding"));
    if (!m) await new Promise((res) => setTimeout(res, 300));
  }
  if (!m) throw new Error(`Ingen endringsmelding til ${to}`);
  const full = await mailById(m.ID);
  const link = full.HTML.match(/href="([^"]*\/svar\/[A-Za-z0-9_-]{43})"/)?.[1];
  return { link: link ?? null, mail: full };
}

/** Admin-klient mot lokal Supabase, for å sette opp testdata. */
export function adminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY mangler (se .env.local)");
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false } });
}
