import { expect, test } from "@playwright/test";
import { latestCode, latestLink, uniqueEmail } from "./helpers";

test("nytt firma: registrer, lag prosjekt, inviter byggherren som godkjenner, og hun blir med", async ({ page, browser }) => {
  const kari = uniqueEmail("kari");
  const lise = uniqueEmail("lise");

  // Kari registrerer firmaet og bekrefter e-posten med koden.
  await page.goto("/registrer");
  await page.getByLabel("Firmanavn").fill("Fjord Bygg AS");
  await page.getByLabel("Navnet ditt").fill("Kari Nilsen");
  await page.getByLabel("Jobb-e-post").fill(kari);
  await page.getByRole("button", { name: "Start prøveperioden" }).click();
  await expect(page.getByRole("heading", { name: "Sjekk e-posten din" })).toBeVisible();
  await page.getByLabel("Kode fra e-posten").fill(await latestCode(kari));
  await page.getByRole("button", { name: "Fortsett" }).click();
  await expect(page.getByRole("heading", { name: "Prosjekter" })).toBeVisible();
  await expect(page.getByText("Godkjent via Varselvakt i")).toBeVisible();

  // Nytt prosjekt fylt inn for hånd.
  await page.getByRole("button", { name: "Lag nytt prosjekt" }).click();
  await page.getByLabel("Prosjektnavn").fill("Fjordby skole – grunnarbeider");
  await page.getByLabel("Byggherre / oppdragsgiver").fill("Fjordby kommune");
  await page.getByLabel("Kontrakt", { exact: true }).selectOption("NS 8405");
  await page.getByLabel(/Kontraktssum/).fill("4 250 000");
  await page.getByRole("button", { name: "Opprett prosjekt" }).click();
  await expect(page.getByRole("heading", { name: "Fjordby skole – grunnarbeider" })).toBeVisible();
  // Prosjektadressen vises ikke før innkommende e-post er satt opp (MAIL_INBOUND_ENABLED).
  await expect(page.getByText(/fsg\d*@varselvakt\.no/)).toHaveCount(0);
  await expect(page.getByText("Ingen har fullmakt til å godkjenne")).toBeVisible();

  // Legg til Lise som godkjenner (ekstern).
  await page.getByLabel("E-post til ny deltaker").fill(lise);
  await page.getByLabel("Kan godkjenne").check();
  await page.getByRole("button", { name: "Legg til", exact: true }).first().click();
  await expect(page.getByText(`Invitasjon sendt til ${lise}`)).toBeVisible();
  await expect(page.getByText("Ingen har fullmakt til å godkjenne")).toHaveCount(0);
  await expect(page.getByText("Invitert")).toBeVisible();

  // Ordliste.
  await page.getByLabel("Nye ord, skilt med komma").fill("pigging, akse C4");
  await page.getByRole("button", { name: "Legg til" }).last().click();
  await expect(page.getByText("akse C4")).toBeVisible();

  // Loggen viser hva som har skjedd.
  await page.locator("summary", { hasText: "Logg" }).click();
  await expect(page.getByText(/lagt til som godkjenner av Kari Nilsen/)).toBeVisible();

  // Lise får invitasjonen og blir med (i en egen nettleser).
  const { link, mail } = await latestLink(lise, /\/bli-med\//);
  expect(mail.Subject).toBe("Kari Nilsen har lagt deg til i Fjordby skole – grunnarbeider");
  expect(mail.Text).toContain("godkjenner");
  const lisePage = await (await browser.newContext()).newPage();
  await lisePage.goto(link);
  await expect(lisePage.getByRole("heading", { name: /Bli med i Fjordby skole/ })).toBeVisible();
  await expect(lisePage.getByText("og kan godkjenne dem")).toBeVisible();
  await lisePage.getByLabel("Navnet ditt").fill("Lise Strand");
  await lisePage.getByRole("button", { name: "Bli med" }).click();
  await expect(lisePage.getByRole("heading", { name: "Fjordby skole – grunnarbeider" })).toBeVisible();
  // Ekstern: kan se, men ikke redigere.
  await expect(lisePage.getByRole("button", { name: "Rediger" })).toHaveCount(0);
  await expect(lisePage.getByLabel("E-post til ny deltaker")).toHaveCount(0);

  // Lenken kan ikke brukes igjen.
  const again = await (await browser.newContext()).newPage();
  await again.goto(link);
  await expect(again.getByRole("heading", { name: "Du er allerede med" })).toBeVisible();

  // Kari ser at Lise er aktiv, og kan bytte henne til kopi.
  await page.reload();
  await expect(page.getByText("Invitert")).toHaveCount(0);
  await page.getByRole("button", { name: /Lise Strand: godkjenner/ }).click();
  await expect(page.getByText("Ingen har fullmakt til å godkjenne")).toBeVisible();
});

test("en som ikke er med i prosjektet, får ikke se det", async ({ page, browser }) => {
  const a = uniqueEmail("per");
  await page.goto("/registrer");
  await page.getByLabel("Firmanavn").fill("Per Bygg AS");
  await page.getByLabel("Navnet ditt").fill("Per Olsen");
  await page.getByLabel("Jobb-e-post").fill(a);
  await page.getByRole("button", { name: "Start prøveperioden" }).click();
  await page.getByLabel("Kode fra e-posten").fill(await latestCode(a));
  await page.getByRole("button", { name: "Fortsett" }).click();
  await page.getByRole("button", { name: "Lag nytt prosjekt" }).click();
  await page.getByLabel("Prosjektnavn").fill("Hemmelig prosjekt");
  await page.getByRole("button", { name: "Opprett prosjekt" }).click();
  await expect(page.getByRole("heading", { name: "Hemmelig prosjekt" })).toBeVisible();
  const url = page.url();

  const b = uniqueEmail("mads");
  const other = await (await browser.newContext()).newPage();
  await other.goto("/registrer");
  await other.getByLabel("Firmanavn").fill("Annet Firma AS");
  await other.getByLabel("Navnet ditt").fill("Mads");
  await other.getByLabel("Jobb-e-post").fill(b);
  await other.getByRole("button", { name: "Start prøveperioden" }).click();
  await other.getByLabel("Kode fra e-posten").fill(await latestCode(b));
  await other.getByRole("button", { name: "Fortsett" }).click();
  await expect(other.getByRole("heading", { name: "Prosjekter" })).toBeVisible();
  await expect(other.getByText("Hemmelig prosjekt")).toHaveCount(0);
  await other.goto(url);
  await expect(other.getByRole("heading", { name: "Fant ikke siden" })).toBeVisible();
});
