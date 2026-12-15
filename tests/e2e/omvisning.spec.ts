import { expect, test } from "@playwright/test";
import { addMember, createProject, latestLink, registerCompany, sendChange, uniqueEmail } from "./helpers";

test.describe("omvisning for nye brukere", () => {
  // Her skal omvisningen vises: start uten lagret «sett».
  test.use({ storageState: { cookies: [], origins: [] } });

  test("vises første gang, kan startes igjen med «?», og kan hoppes over", async ({ page }) => {
    await registerCompany(page, "Nina Berg", "Berg Anlegg AS");

    const guide = page.getByTestId("omvisning");
    await expect(guide.getByRole("heading", { name: "Velkommen til Varselvakt" })).toBeVisible();
    await expect(guide.getByText(/Omvisning · 1 av \d/)).toBeVisible();

    // Gå gjennom alle stegene.
    await guide.getByRole("button", { name: "Neste" }).click();
    await expect(guide.getByRole("heading", { name: "Oversikten din" })).toBeVisible();
    await guide.getByRole("button", { name: "Neste" }).click();
    await expect(guide.getByRole("heading", { name: "Start med et prosjekt" })).toBeVisible();
    await guide.getByRole("button", { name: "Tilbake" }).click();
    await expect(guide.getByRole("heading", { name: "Oversikten din" })).toBeVisible();
    while (await guide.getByRole("button", { name: "Neste" }).isVisible()) await guide.getByRole("button", { name: "Neste" }).click();
    await guide.getByRole("button", { name: "Ferdig" }).click();
    await expect(guide).toHaveCount(0);

    // Ikke på nytt etter innlasting.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Prosjekter" })).toBeVisible();
    await page.waitForTimeout(800);
    await expect(guide).toHaveCount(0);

    // «?» i toppmenyen starter den igjen.
    await page.getByRole("button", { name: "Vis omvisning for denne siden" }).click();
    await expect(guide.getByRole("heading", { name: "Velkommen til Varselvakt" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(guide).toHaveCount(0);

    // Prosjektsiden har sin egen omvisning. «Hopp over» slår av resten.
    await createProject(page, `Omvisning ${Date.now()}`, "1 000 000");
    await expect(guide.getByRole("heading", { name: "Hva kontrakten er verdt" })).toBeVisible();
    await guide.getByRole("button", { name: "Neste" }).click();
    await expect(guide.getByRole("heading", { name: "Knips og snakk" })).toBeVisible();
    await guide.getByRole("button", { name: "Neste" }).click();
    await expect(guide.getByRole("heading", { name: "Meld en endring" })).toBeVisible();
    await guide.getByRole("button", { name: "Hopp over" }).click();
    await expect(guide).toHaveCount(0);
    await page.getByRole("button", { name: "Skriv selv" }).click();
    await expect(page.getByLabel("Hva gjelder endringen?")).toBeVisible();
    await page.waitForTimeout(800);
    await expect(guide).toHaveCount(0);
  });
});

test("godkjenneren kan svare inne i appen når hen er logget inn", async ({ page, browser }) => {
  const lise = uniqueEmail("lise");
  await registerCompany(page, "Kari Nilsen", "Fjord Bygg AS");
  const project = `Strandveien ${Date.now()}`;
  await createProject(page, project, "2 000 000");
  await addMember(page, lise, { approver: true });

  // Lise blir med via invitasjonen og er logget inn.
  const { link } = await latestLink(lise, /\/bli-med\//);
  const lisePage = await (await browser.newContext()).newPage();
  await lisePage.goto(link);
  await lisePage.getByLabel("Navnet ditt").fill("Lise Strand");
  await lisePage.getByRole("button", { name: "Bli med" }).click();
  await expect(lisePage.getByRole("heading", { name: project })).toBeVisible();

  const url = await sendChange(page, "Ekstra drenering", "12 500");

  await lisePage.goto(url);
  await expect(lisePage.getByRole("heading", { name: "Ditt svar" })).toBeVisible();
  await lisePage.getByRole("button", { name: /^Avvis/ }).click();
  await expect(lisePage.getByText("Skriv kort hvorfor endringen avvises.")).toBeVisible();
  await lisePage.getByLabel(/^Kommentar/).fill("OK, som avtalt");
  await lisePage.getByRole("button", { name: /^Godkjenn/ }).click();
  await expect(lisePage.getByRole("heading", { name: "Ditt svar" })).toHaveCount(0);
  await expect(lisePage.getByText(/Godkjent av Lise Strand/).first()).toBeVisible();

  // Kari ser svaret.
  await page.reload();
  await expect(page.getByText(/Godkjent av Lise Strand/).first()).toBeVisible();
});
