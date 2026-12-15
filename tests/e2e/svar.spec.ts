import { createHmac, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { addMember, adminClient, allMail, createProject, mailById, registerCompany, replyLink, sendChange, uniqueEmail } from "./helpers";

const WEBHOOK_KEY = process.env.MAILGUN_WEBHOOK_SIGNING_KEY || "lokal-webhook-nokkel";

function signed(eventData: Record<string, unknown>, key = WEBHOOK_KEY) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const token = randomUUID();
  const signature = createHmac("sha256", key).update(timestamp + token).digest("hex");
  return { signature: { timestamp, token, signature }, "event-data": eventData };
}

test("byggherren godkjenner fra e-posten, og første svar gjelder", async ({ page, browser }) => {
  await registerCompany(page, "Kari Nilsen", "Fjord Bygg AS");
  const project = `Havnebadet ${Date.now()}`;
  await createProject(page, project, "2 000 000");
  const lise = uniqueEmail("lise");
  const ola = uniqueEmail("ola");
  const per = uniqueEmail("per");
  await addMember(page, lise, { approver: true });
  await addMember(page, ola, { approver: true });
  await addMember(page, per);
  const changeUrl = await sendChange(page, "Ekstra drenering langs bassenget", "43 000");

  const { link } = await replyLink(lise);
  expect(link).not.toBeNull();
  expect((await replyLink(per)).link).toBeNull(); // kopimottakeren får ingen svar-lenke

  // GET endrer aldri noe (sikkerhetsfiltre i e-post åpner lenker automatisk).
  for (let i = 0; i < 2; i++) expect((await page.request.get(link!)).status()).toBe(200);
  await page.goto(changeUrl);
  await expect(page.getByText("Til behandling").first()).toBeVisible();

  // Lise åpner lenken uten å være logget inn.
  const ctx = await browser.newContext({ baseURL: "http://localhost:3000" });
  const lp = await ctx.newPage();
  await lp.goto(link!);
  await expect(lp.getByText("Ekstra drenering langs bassenget").first()).toBeVisible();
  await expect(lp.getByText(new RegExp(`Du svarer som .*\\(${lise.replace(".", "\\.")}\\)`))).toBeVisible();

  // Avvisning krever kommentar.
  await lp.getByRole("button", { name: "Avvis" }).click();
  await expect(lp.getByText("Skriv kort hvorfor endringen avvises.")).toBeVisible();

  await lp.getByLabel(/^Kommentar/).fill("OK, men dokumenter med bilder");
  await lp.getByRole("button", { name: /^Godkjenn \+43 000 kr/ }).click();
  await expect(lp.getByRole("heading", { name: "Du har godkjent endringen" })).toBeVisible();

  // Kvittering til Lise, beskjed til alle.
  await expect.poll(async () => (await allMail(lise)).map((m) => m.Subject)).toContain("Kvittering: du har godkjent E-01");
  await expect.poll(async () => (await allMail(per)).map((m) => m.Subject)).toContain(`E-01 er godkjent – ${project}`);

  // Lenken kan ikke brukes til å svare på nytt.
  await lp.reload();
  await expect(lp.getByRole("heading", { name: "Du har godkjent endringen" })).toBeVisible();
  await expect(lp.getByRole("button", { name: "Avvis" })).toHaveCount(0);

  // Ola kom for sent: han ser hvem som svarte.
  const olaLink = (await replyLink(ola)).link!;
  await lp.goto(olaLink);
  await expect(lp.getByRole("heading", { name: /har allerede godkjent endringen/ })).toBeVisible();
  await ctx.close();

  // Kari ser svaret.
  await page.goto(changeUrl);
  await expect(page.getByText("Godkjent", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/«OK, men dokumenter med bilder»/).first()).toBeVisible();

  // Ugyldig lenke.
  await page.goto("/svar/" + "x".repeat(43));
  await expect(page.getByRole("heading", { name: "Lenken er ikke gyldig" })).toBeVisible();
});

test("kopimottaker kan ikke godkjenne, og Mailgun-hendelser vises", async ({ page, browser }) => {
  const kari = await registerCompany(page, "Kari Nilsen", "Fjord Bygg AS");
  const project = `Bryggeloftet ${Date.now()}`;
  await createProject(page, project, "800 000");
  const lise = uniqueEmail("lise");
  const per = uniqueEmail("per");
  await addMember(page, lise, { approver: true });
  await addMember(page, per);
  const changeUrl = await sendChange(page, "Nytt rekkverk", "12 500");

  // Lise mister fullmakten etter at e-posten er sendt. Da kan lenken ikke brukes til å svare.
  const { link, mail } = await replyLink(lise);
  const admin = adminClient();
  const { data: u } = await admin.from("users").select("id").eq("email", lise).single();
  const projectId = changeUrl.match(/\/p\/([0-9a-f-]{36})/)![1]!;
  await admin.from("project_members").update({ role: "copy" }).eq("project_id", projectId).eq("user_id", u!.id);
  const ctx = await browser.newContext({ baseURL: "http://localhost:3000" });
  const lp = await ctx.newPage();
  await lp.goto(link!);
  await expect(lp.getByRole("heading", { name: "Du får denne til orientering" })).toBeVisible();
  await expect(lp.getByRole("button", { name: "Avvis" })).toHaveCount(0);
  await ctx.close();

  // Mailgun: feil signatur avvises.
  const wh = "/api/webhooks/mailgun";
  const bad = await page.request.post(wh, { data: signed({ event: "delivered", message: { headers: { "message-id": mail.MessageID } } }, "feil") });
  expect(bad.status()).toBe(406);

  // Levert og åpnet for Lise (funnet via Message-ID).
  for (const event of ["delivered", "opened"]) {
    const r = await page.request.post(wh, { data: signed({ event, message: { headers: { "message-id": mail.MessageID } } }) });
    expect(r.status()).toBe(200);
  }
  // Per sin e-post kom ikke frem. Kari får beskjed.
  const pm = await mailById((await allMail(per)).find((m) => m.Subject.startsWith("Endringsmelding"))!.ID);
  const failed = signed({ event: "failed", severity: "permanent", message: { headers: { "message-id": pm.MessageID } }, "delivery-status": { description: "Mailbox does not exist" } });
  expect((await page.request.post(wh, { data: failed })).status()).toBe(200);
  expect(await (await page.request.post(wh, { data: { ...failed, signature: signed({}).signature } })).json()).toMatchObject({ duplicate: true });

  await page.goto(changeUrl);
  await expect(page.getByText("Åpnet").first()).toBeVisible();
  await expect(page.getByText("Kom ikke frem").first()).toBeVisible();
  await expect(page.getByText(/E-01 kom ikke frem til/).first()).toBeVisible();

  await expect.poll(async () => (await allMail(kari)).map((m) => m.Subject)).toContain(`E-01 kom ikke frem til ${per}`);
});
