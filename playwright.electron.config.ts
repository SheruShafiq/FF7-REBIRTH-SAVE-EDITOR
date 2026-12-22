import { defineConfig } from "@playwright/test";

/** Tests of the real desktop app, on the built page. `npm run test:electron` builds it first. */
export default defineConfig({
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  outputDir: "test-results/electron",
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  retries: process.env.CI ? 1 : 0,
  testDir: "./tests/electron",
  timeout: 90_000,
  workers: 1,
});
