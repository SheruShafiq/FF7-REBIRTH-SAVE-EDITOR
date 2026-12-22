import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4173);

/** Browser tests against the production web build. The desktop app has playwright.electron.config.ts. */
export default defineConfig({
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  retries: process.env.CI ? 1 : 0,
  testDir: "./tests/e2e",
  timeout: 60_000,
  use: {
    ...devices["Desktop Chrome"],
    // An installed Chromium can be used instead of the one `npx playwright install` downloads.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    baseURL: `http://127.0.0.1:${port}`,
    serviceWorkers: "block",
    trace: "on-first-retry",
  },
  webServer: {
    command: `npm run build:web && npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    url: `http://127.0.0.1:${port}`,
  },
  workers: 2,
});
