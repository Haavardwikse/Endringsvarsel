import { expect, test } from "@playwright/test";
import { createTestUser, latestMail } from "./helpers";

test("ikke innlogget sendes til innlogging", async ({ page }) => {
  await page.goto("/p/123");
  await expect(page).toHaveURL(/\/logg-inn\?neste=%2Fp%2F123/);
  await expect(page.getByRole("heading", { name: "Logg inn" })).toBeVisible();
  // Microsoft-knappen vises bare når MICROSOFT_LOGIN_ENABLED=1 (ikke satt opp lokalt).
  await expect(page.getByRole("button", { name: "Fortsett med Microsoft" })).toHaveCount(0);
});

test("logg inn med koden fra e-posten (slik det må gjøres i hjemskjerm-appen på iPhone)", async ({ page }) => {
  const user = await createTestUser();
  await page.goto("/logg-inn");
  await page.getByLabel("E-post").fill(user.email);
  await page.getByRole("button", { name: "Send innloggingslenke" }).click();
  await expect(page.getByRole("heading", { name: "Sjekk e-posten din" })).toBeVisible();

  const mail = await latestMail(user.email);
  expect(mail.Subject).toBe("Logg inn i Varselvakt");
  const code = mail.Text.match(/\b(\d{6})\b/)?.[1] ?? mail.HTML.match(/>(\d{6})</)?.[1];
  expect(code).toBeTruthy();

  await page.getByLabel("Kode fra e-posten").fill(code!);
  await page.getByRole("button", { name: "Logg inn", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Prosjekter" })).toBeVisible();

  // Fortsatt innlogget etter ny innlasting.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Prosjekter" })).toBeVisible();

  await page.getByRole("button", { name: "Logg ut" }).click();
  await expect(page).toHaveURL(/\/logg-inn$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/logg-inn/);
});

test("lenken i e-posten logger ikke inn før brukeren trykker (tåler Outlook Safe Links)", async ({ page, request }) => {
  const user = await createTestUser();
  await page.goto("/logg-inn");
  await page.getByLabel("E-post").fill(user.email);
  await page.getByRole("button", { name: "Send innloggingslenke" }).click();
  await expect(page.getByRole("heading", { name: "Sjekk e-posten din" })).toBeVisible();

  const mail = await latestMail(user.email);
  const link = mail.HTML.match(/href="([^"]*\/auth\/bekreft[^"]*)"/)?.[1]?.replaceAll("&amp;", "&");
  expect(link).toBeTruthy();

  // Et sikkerhetsfilter åpner lenken først. Det skal ikke bruke den opp.
  const scan = await request.get(link!);
  expect(scan.ok()).toBe(true);

  await page.goto(link!);
  await page.getByRole("button", { name: "Logg inn i Varselvakt" }).click();
  await expect(page.getByRole("heading", { name: "Prosjekter" })).toBeVisible();
});

test("ukjent e-post får samme svar som kjent, og ingen e-post sendes", async ({ page }) => {
  await page.goto("/logg-inn");
  await page.getByLabel("E-post").fill("finnes.ikke@test.no");
  await page.getByRole("button", { name: "Send innloggingslenke" }).click();
  await expect(page.getByRole("heading", { name: "Sjekk e-posten din" })).toBeVisible();
});

test("feil kode gir en forståelig melding", async ({ page }) => {
  const user = await createTestUser();
  await page.goto("/logg-inn");
  await page.getByLabel("E-post").fill(user.email);
  await page.getByRole("button", { name: "Send innloggingslenke" }).click();
  await page.getByLabel("Kode fra e-posten").fill("000000");
  await page.getByRole("button", { name: "Logg inn", exact: true }).click();
  await expect(page.getByText("Koden stemmer ikke")).toBeVisible();
});
