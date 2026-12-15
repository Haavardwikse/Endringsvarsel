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
  webServer: {
    command: "npm run build && npm run start",
    url: "http://localhost:3000/logg-inn",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // Testnøkkel for Mailgun-webhooks. Testene signerer med den samme.
    env: { MAILGUN_WEBHOOK_SIGNING_KEY: process.env.MAILGUN_WEBHOOK_SIGNING_KEY || "lokal-webhook-nokkel" },
  },
});
