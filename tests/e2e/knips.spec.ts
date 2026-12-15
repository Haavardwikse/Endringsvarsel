import { expect, test } from "@playwright/test";
import { adminClient, createProject, registerCompany } from "./helpers";

// Lite, gyldig JPEG-bilde (1x1 piksel).
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

// Chrome med falsk mikrofon (en pipetone), så opptaket kan testes.
test.use({
  launchOptions: {
    ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}),
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
  permissions: ["microphone"],
});

test("knips og snakk: bilde og opptak blir til et forslag som må sjekkes før sending", async ({ page }) => {
  await registerCompany(page, "Rune Dahl", "Dahl Graving AS");
  await createProject(page, `Knips ${Date.now()}`, "500 000");

  await page.getByRole("button", { name: "📷 Knips og snakk" }).click();
  await expect(page.getByRole("heading", { name: "Knips og snakk" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lag forslag" })).toBeDisabled();

  // Bilde fra «bilder» (kamera-knappen bruker samme opplasting).
  await page.getByLabel("Velg bilder").setInputFiles({ name: "kum.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByRole("img", { name: "Valgt bilde" })).toBeVisible();

  // Opptak: trykk, vent, stopp.
  await page.getByRole("button", { name: "Trykk og snakk" }).click();
  await expect(page.getByRole("button", { name: /Stopp · 0:0\d/ })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /Stopp/ }).click();
  await expect(page.getByRole("button", { name: "Ta opp på nytt" })).toBeVisible();

  await page.getByRole("button", { name: "Lag forslag" }).click();
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}$/, { timeout: 30_000 });

  // Forslaget er fylt inn og merket, beløpet er ikke nevnt og må fylles inn.
  await expect(page.getByLabel(/Hva gjelder endringen\?/)).toHaveValue("Fjerning av ukjent kum ved akse C4");
  await expect(page.getByLabel(/^Beskrivelse/)).toHaveValue(/KI-test: 1 bilde\(r\)\. Formannen sa: Fant en gammel kum ved akse C4/);
  await expect(page.getByLabel(/^Ekstra arbeidsdager/)).toHaveValue("1");
  await expect(page.getByText("Forslag fra KI – sjekk").first()).toBeVisible();
  await expect(page.getByText("Ikke nevnt – fyll inn")).toBeVisible();
  await expect(page.getByRole("img", { name: "Bilde til endringen" })).toBeVisible();
  await page.getByText("Det du sa", { exact: true }).click();
  await expect(page.getByText(/Per sa vi skulle fjerne den/).first()).toBeVisible();

  // Lyden er slettet etter at den ble gjort om til tekst.
  const changeId = page.url().split("/").pop()!;
  const projectId = page.url().split("/p/")[1]!.split("/")[0]!;
  const { data: left } = await adminClient().storage.from("lyd").list(`${projectId}/${changeId}`);
  expect(left ?? []).toHaveLength(0);

  // Må bekrefte at forslaget er sjekket før sending.
  await page.getByLabel(/^Beløp eks\. mva/).fill("12 000");
  await page.getByRole("button", { name: "Forhåndsvis og send" }).click();
  const dialog = page.getByRole("dialog", { name: "Forhåndsvisning" });
  await expect(dialog.getByRole("button", { name: "Send nå" })).toBeDisabled();
  await dialog.getByLabel("Jeg har sjekket forslaget fra KI").check();
  await expect(dialog.getByRole("button", { name: "Send nå" })).toBeEnabled();
});

test("knips og snakk: kan skrive i stedet for å snakke", async ({ page }) => {
  await registerCompany(page, "Siv Moe", "Moe Bygg AS");
  await createProject(page, `Skriv ${Date.now()}`, "200 000");
  await page.getByRole("button", { name: "📷 Knips og snakk" }).click();
  await page.getByRole("button", { name: "Vil heller skrive" }).click();
  await page.getByLabel("Skriv hva som skjedde").fill("Byggherren vil ha ekstra stikkontakt i rom 2. 3500 kr.");
  await page.getByRole("button", { name: "Lag forslag" }).click();
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await expect(page.getByLabel(/^Beskrivelse/)).toHaveValue(/KI-test: 0 bilde\(r\)\. Formannen sa: Byggherren vil ha ekstra stikkontakt/);
});
