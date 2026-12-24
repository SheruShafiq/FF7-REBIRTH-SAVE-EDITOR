import { _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import electronPath from "electron";
import { execFileSync } from "node:child_process";
import path from "node:path";

import { answerNativeQuestions, createTestFolders, expect, gilIn, nativeQuestions, openWithDialog, removeTestFolders, sameFile, SAVE_A, saveButton, test, testEnvironment, typeGil } from "./desktopApp";

const closeWindow = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
const windowCount = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);

test("has the bridge, no access to other files, and no Node in the page", async ({ desktop }) => {
  const { page } = desktop;

  expect(page.url()).toMatch(/^app:\/\/editor\/index\.html/);
  expect(await page.evaluate(async () => ({
    bridge: typeof window.ff7Desktop?.saveSaveFile,
    file: await fetch("file:///C:/Windows/win.ini").then(() => "read", () => "refused"),
    node: typeof (window as unknown as { require?: unknown }).require,
    parent: await fetch("app://editor/%2e%2e%5cpackage.json").then((response) => response.status, () => "refused"),
  }))).toEqual({ bridge: "function", file: "refused", node: "undefined", parent: 404 });
});

test("closing with unsaved edits asks, and Cancel keeps them", async ({ desktop }) => {
  const { app, page, slot1 } = desktop;

  await openWithDialog(desktop, slot1);
  await typeGil(page, 111_111);
  await expect(page.getByText("Unsaved changes").first()).toBeVisible();
  await answerNativeQuestions(app, 2);
  await closeWindow(app);

  await expect.poll(() => nativeQuestions(app)).toEqual([{ buttons: ["Save", "Don't Save", "Cancel"], message: "Save your changes before closing?" }]);
  expect(await windowCount(app)).toBe(1);
  await expect(page.getByText("Unsaved changes").first()).toBeVisible();
  expect(sameFile(slot1, SAVE_A)).toBe(true);
});

test("closing asks for a number that is still being typed, too", () => {
  const root = createTestFolders();

  try {
    const output = execFileSync(electronPath as unknown as string, ["-r", path.resolve("tests/electron/closeWhileTyping.cjs"), path.resolve(".")], {
      encoding: "utf8",
      env: testEnvironment(root),
      timeout: 80_000,
    });

    expect(JSON.parse(/RESULT (.*)/.exec(output)![1])).toEqual({ message: "Save your changes before closing?", windowOpen: true });
  } finally {
    removeTestFolders(root);
  }
});

test("Save in the close question saves and closes", async ({ desktop }) => {
  const { app, page, slot1 } = desktop;

  await openWithDialog(desktop, slot1);
  await typeGil(page, 111_111);
  await expect(page.getByText("Unsaved changes").first()).toBeVisible();
  await answerNativeQuestions(app, 0);
  const closed = page.waitForEvent("close");
  await closeWindow(app);
  await closed;
  expect(gilIn(slot1)).toBe(111_111);
});

test("Don't Save closes without writing", async ({ desktop }) => {
  const { app, page, slot1 } = desktop;

  await openWithDialog(desktop, slot1);
  await typeGil(page, 111_111);
  await expect(page.getByText("Unsaved changes").first()).toBeVisible();
  await answerNativeQuestions(app, 1);
  const closed = page.waitForEvent("close");
  await closeWindow(app);
  await closed;
  expect(sameFile(slot1, SAVE_A)).toBe(true);
});

test("signing out of Windows is held back while edits are unsaved", async ({ desktop }) => {
  const { app, page, slot1 } = desktop;
  const endSession = () => app.evaluate(({ BrowserWindow }) => {
    let held = false;
    BrowserWindow.getAllWindows()[0].emit("query-session-end", { preventDefault: () => { held = true; }, reasons: [] });
    return held;
  });

  await openWithDialog(desktop, slot1);
  await answerNativeQuestions(app, 2);
  expect(await endSession()).toBe(false);

  await typeGil(page, 111_111);
  await expect(page.getByText("Unsaved changes").first()).toBeVisible();
  expect(await endSession()).toBe(true);
  await expect.poll(async () => (await nativeQuestions(app)).length).toBe(1);
});

test("native questions and the menu follow the app's language", async ({ desktop }) => {
  const { app, page } = desktop;

  await page.evaluate(() => window.localStorage.setItem("i18nextLng", "ja"));
  await page.reload();
  await expect.poll(() => app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.items[0].label)).toBe("ファイル");
});

test("language and sound settings of version 1.3 are kept", async () => {
  const root = createTestFolders();
  const env = testEnvironment(root);

  execFileSync(electronPath as unknown as string, [path.resolve("tests/electron/writeOldSettings.cjs")], { env, timeout: 60_000 });

  for (const start of ["first", "second"]) {
    const app = await electron.launch({ args: [path.resolve(".")], env });

    try {
      const isEditor = (window: Page) => window.url().startsWith("app://");
      await expect.poll(() => app.windows().some(isEditor), start).toBe(true);
      const page = app.windows().find(isEditor)!;
      await expect(page.getByRole("button", { name: "セーブファイルを選択" })).toBeVisible();
      expect(await page.evaluate(() => window.localStorage.getItem("rebirth-save-editor:sfx-enabled"))).toBe("false");
    } finally {
      await app.close();
    }
  }

  removeTestFolders(root);
});

test("the window fits the screen and can zoom", async ({ desktop }) => {
  const { app } = desktop;

  expect(await app.evaluate(({ BrowserWindow, Menu, screen }) => {
    const [width, height] = BrowserWindow.getAllWindows()[0].getSize();
    const area = screen.getPrimaryDisplay().workAreaSize;
    const roles = Menu.getApplicationMenu()!.items.flatMap((item) => item.submenu?.items ?? []).map((item) => item.role?.toLowerCase());

    return { fits: width <= area.width && height <= area.height, zoom: ["zoomin", "zoomout", "resetzoom"].every((role) => roles.includes(role as never)) };
  })).toEqual({ fits: true, zoom: true });
});

test("a crash of the page offers to reload", async ({ desktop }) => {
  const { app, page } = desktop;

  await answerNativeQuestions(app, 0);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer());
  await expect.poll(async () => (await nativeQuestions(app)).map((question) => question.buttons)).toEqual([["Reload", "Open Log Folder"]]);
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => (
    BrowserWindow.getAllWindows()[0].webContents.executeJavaScript("document.querySelectorAll('button').length > 0")
  ))).toBe(true);
  void page;
});

test.describe("installing a downloaded update", () => {
  /** Pretends an update was downloaded; records installer starts instead of running one. */
  const pretendDownloaded = (app: ElectronApplication) => app.evaluate(({ app: electronApp }) => {
    const { createRequire } = process.getBuiltinModule("node:module");
    const { autoUpdater } = createRequire(`${electronApp.getAppPath()}/package.json`)("electron-updater");
    const state = globalThis as Record<string, unknown>;
    state.installs = 0;
    autoUpdater.quitAndInstall = () => { state.installs = (state.installs as number) + 1; };
    autoUpdater.emit("update-downloaded", { version: "9.9.9" });
  });
  const installs = (app: ElectronApplication) => app.evaluate(() => (globalThis as Record<string, unknown>).installs);

  test("Later closes the dialog on every page and leaves a button behind", async ({ desktop }) => {
    const { app, page, slot1 } = desktop;
    const dialog = page.getByRole("dialog", { name: "Update Ready" });

    // Also on the start screen.
    await pretendDownloaded(app);
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Later" }).click();
    await expect(dialog).toBeHidden();

    await openWithDialog(desktop, slot1);
    const restart = page.getByRole("button", { name: "Restart to update" });
    for (const close of [
      () => page.keyboard.press("Escape"),
      () => dialog.getByRole("button", { name: "Close" }).click(),
      () => page.mouse.click(5, 5),
    ]) {
      await restart.click();
      await expect(dialog).toBeVisible();
      await close();
      await expect(dialog).toBeHidden();
    }
    expect(await installs(app)).toBe(0);
  });

  test("unsaved edits are saved before the installer starts", async ({ desktop }) => {
    const { app, page, slot1 } = desktop;

    await openWithDialog(desktop, slot1);
    await typeGil(page, 111_111);
    await expect(page.getByText("Unsaved changes").first()).toBeVisible();
    await pretendDownloaded(app);
    const dialog = page.getByRole("dialog", { name: "Update Ready" });
    await expect(dialog).toContainText("unsaved changes");

    // The main process itself refuses as well.
    expect(await page.evaluate(() => window.ff7Desktop!.installUpdate())).toBe(false);
    expect(await installs(app)).toBe(0);

    await dialog.getByRole("button", { name: "Save and restart" }).click();
    await expect.poll(() => installs(app)).toBe(1);
    expect(gilIn(slot1)).toBe(111_111);
    await expect(saveButton(page)).toBeVisible();
  });
});
