import { defineConfig, devices } from "@playwright/test";

// Ende-til-ende-tester. Krever at lokal Supabase kjører (npx supabase start).
// Appen startes automatisk. Første gang: npx playwright install chromium
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://localhost:3000",
    locale: "nb-NO",
    trace: "retain-on-failure",
    // Omvisningen er slått av i testene, unntatt i omvisning.spec.ts (den nullstiller dette).
    storageState: {
      cookies: [],
      origins: [{ origin: "http://localhost:3000", localStorage: [{ name: "varselvakt.omvisning", value: JSON.stringify({ av: true, sett: [] }) }] }],
    },
    // Lar deg bruke en Chrome som allerede er installert: PW_CHROME=/usr/bin/google-chrome
    launchOptions: process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {},
  },
  projects: [
    { name: "mobil", use: { ...devices["Pixel 7"] } },
    { name: "pc", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: [
    {
      // Falsk KI (Anthropic og OpenAI), så «knips og snakk» kan testes uten ekte nøkler.
      command: "node tests/e2e/ki-mock.mjs",
      url: "http://127.0.0.1:54399/",
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm run build && npm run start",
      url: "http://localhost:3000/logg-inn",
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        // Testnøkkel for Mailgun-webhooks. Testene signerer med den samme.
        MAILGUN_WEBHOOK_SIGNING_KEY: process.env.MAILGUN_WEBHOOK_SIGNING_KEY || "lokal-webhook-nokkel",
        ANTHROPIC_API_KEY: "test",
        ANTHROPIC_BASE_URL: "http://127.0.0.1:54399",
        OPENAI_API_KEY: "test",
        OPENAI_BASE_URL: "http://127.0.0.1:54399/v1",
      },
    },
  ],
});
