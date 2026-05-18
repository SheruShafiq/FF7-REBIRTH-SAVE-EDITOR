import { expect, test } from "@playwright/test";
import { _electron as electron } from "playwright";
import path from "node:path";

test("launches the Electron shell with the preload bridge", async () => {
  const app = await electron.launch({
    args: [path.resolve(".")],
    env: {
      ...process.env,
      PLAYWRIGHT_ELECTRON: "1",
    },
  });

  let page = await app.firstWindow();

  for (const candidate of app.windows()) {
    if (!candidate.url().startsWith("devtools://")) {
      page = candidate;
      break;
    }
  }

  await expect(page.getByRole("button", { name: "Select Save File" })).toBeVisible();

  await expect(
    page.evaluate(() => ({
      hasBridge: Boolean((window as { ff7Desktop?: unknown }).ff7Desktop),
      openType: typeof (window as { ff7Desktop?: { openSaveFile?: unknown } }).ff7Desktop?.openSaveFile,
      saveType: typeof (window as { ff7Desktop?: { saveSaveFile?: unknown } }).ff7Desktop?.saveSaveFile,
    })),
  ).resolves.toEqual({
    hasBridge: true,
    openType: "function",
    saveType: "function",
  });

  await app.close();
});
