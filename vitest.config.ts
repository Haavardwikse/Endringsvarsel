import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    projects: [
      // Rene enhetstester. Trenger ingenting kjørende.
      { extends: true, test: { name: "enhet", include: ["src/**/*.test.ts"], environment: "node" } },
      // Tester mot den lokale databasen (krever `npx supabase start`).
      { extends: true, test: { name: "database", include: ["tests/db/**/*.test.ts"], environment: "node" } },
    ],
  },
});
