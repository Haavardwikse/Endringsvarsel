import { expect, test } from "@playwright/test";
import { addMember, allMail, createProject, mailById, registerCompany, uniqueEmail } from "./helpers";

// Et lite, gyldig JPEG-bilde (1x1 piksel).
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

test("ny endring: utkast, bilde, forhåndsvisning, send med PDF, og registrer svar", async ({ page }) => {
  await registerCompany(page, "Kari Nilsen", "Fjord Bygg AS");
  const project = `Fjordby skole ${Date.now()}`;
  await createProject(page, project, "1 000 000");
  const lise = uniqueEmail("lise");
  const per = uniqueEmail("per");
  await addMember(page, lise, { approver: true });
  await addMember(page, per);

  // Nytt utkast.
  await page.getByRole("button", { name: "+ Ny endringsmelding" }).click();
  await expect(page.getByRole("heading", { name: /Ny endringsmelding E-01/ })).toBeVisible();
  await page.getByLabel("Hva gjelder endringen?").fill("Fjell i stedet for løsmasser, akse C4");
  await page.getByLabel(/^Beskrivelse/).fill("Støtte på fjell ved akse C4. Må pigges før vi kan fortsette.");

  // Uten beløp kan den ikke sendes.
  await page.getByRole("button", { name: "Forhåndsvis og send" }).click();
  await expect(page.getByText("Fyll inn beløp (0 hvis det bare gjelder tid).")).toBeVisible();

  await page.getByLabel(/^Beløp eks\. mva/).fill("43 000");
  await page.getByLabel(/^Ekstra arbeidsdager/).fill("2");
  await expect(page.getByText("1 043 000 kr").first()).toBeVisible(); // beregningen til høyre

  await page.getByLabel("Bilder").setInputFiles({ name: "fjell.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByRole("img", { name: "Bilde til endringen" })).toBeVisible();
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}$/); // utkastet ble lagret da bildet ble lagt til

  // Forhåndsvis og send.
  await page.getByRole("button", { name: "Forhåndsvis og send" }).click();
  const dialog = page.getByRole("dialog", { name: "Forhåndsvisning" });
  await expect(dialog.getByText(/Endringsmelding E-01: Fjell i stedet for løsmasser, akse C4/)).toBeVisible();
  await expect(dialog.getByText("kan godkjenne. De andre får kopi.")).toBeVisible();
  await dialog.getByRole("button", { name: "Send nå" }).click();

  await expect(page.getByText("E-01 er sendt til 3 personer med PDF.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Til behandling").first()).toBeVisible();
  await expect(page.getByText(/Kontrollsum \(SHA-256\): [0-9a-f]{64}/)).toBeVisible();

  // E-post: Lise (godkjenner) får svarknapp og PDF. Per (kopi) får den til orientering.
  const lm = await mailById((await allMail(lise)).find((m) => m.Subject.startsWith("Endringsmelding E-01"))!.ID);
  expect(lm.Subject).toBe(`Endringsmelding E-01: Fjell i stedet for løsmasser, akse C4 – ${project}`);
  expect(lm.HTML).toContain("Se over og svar");
  expect(lm.HTML).toMatch(/\/svar\/[A-Za-z0-9_-]{43}/);
  expect(lm.Attachments.map((a) => a.ContentType)).toContain("application/pdf");
  const pm = await mailById((await allMail(per)).find((m) => m.Subject.startsWith("Endringsmelding E-01"))!.ID);
  expect(pm.HTML).not.toContain("Se over og svar");
  expect(pm.Text).toContain("Du får denne til orientering.");
  expect(pm.Attachments.map((a) => a.ContentType)).toContain("application/pdf");

  // PDF-en kan åpnes og er en ekte PDF.
  const pdfHref = await page.getByRole("link", { name: /Endringsmelding E-01 – Fjell/ }).getAttribute("href");
  const pdf = await page.request.get(pdfHref!);
  expect(pdf.ok()).toBe(true);
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  // Svaret kom på telefon: Kari registrerer det.
  await page.getByRole("button", { name: "Registrer svar fra telefon eller møte" }).click();
  const reg = page.getByRole("dialog", { name: "Registrer svar" });
  await reg.getByLabel("Kommentar (valgfritt)").fill("Godkjent muntlig på byggemøte 12");
  await reg.getByRole("button", { name: "Lagre" }).click();
  await expect(page.getByText("Godkjent", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/«Godkjent muntlig på byggemøte 12»/).first()).toBeVisible();

  // Alle får beskjed om avgjørelsen.
  await expect.poll(async () => (await allMail(per)).some((m) => m.Subject === `E-01 er godkjent – ${project}`)).toBe(true);

  // Summene på prosjektsiden er oppdatert.
  await page.getByRole("link", { name: `← ${project}` }).click();
  await expect(page.getByText("1 043 000 kr").first()).toBeVisible();
});

test("utkast kan lagres og slettes", async ({ page }) => {
  await registerCompany(page, "Ole Hansen", "Ole Graving AS");
  await createProject(page, `Solbakken ${Date.now()}`, "500 000");
  await page.getByRole("button", { name: "+ Ny endringsmelding" }).click();
  await page.getByLabel("Hva gjelder endringen?").fill("Ekstra kum");
  await page.getByRole("button", { name: "Lagre utkast" }).click();
  await expect(page.getByText("Ekstra kum").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Utkast", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByText("Ekstra kum").filter({ visible: true }).first().click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Slett utkast" }).click();
  await expect(page.getByText("Ingen endringer ennå.")).toBeVisible();
});
