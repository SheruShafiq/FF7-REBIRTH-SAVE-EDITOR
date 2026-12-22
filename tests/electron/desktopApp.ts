/**
 * Starts the real desktop app on throw-away folders: its own profile, Documents folder and saves.
 * FF7_TEST_WINDOW=1000x700 runs every test in a window of that size.
 */
import { expect, test as base, _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const SAVE_A = path.resolve("src/test/fixtures/ff7rebirth001.sav");
export const SAVE_B = path.resolve("src/test/fixtures/ff7rebirth005-zero-qty-rows.sav");

export interface DesktopApp {
  app: ElectronApplication;
  /** The game's save folder, with SAVE_A in slot 1 and SAVE_B in slot 2. */
  folder: string;
  page: Page;
  slot1: string;
  slot2: string;
}

const saveFolder = (root: string): string => path.join(root, "Documents", "My Games", "FINAL FANTASY VII REBIRTH", "Steam", "1234");

export function createTestFolders(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "ff7-desktop-"));

  mkdirSync(saveFolder(root), { recursive: true });
  copyFileSync(SAVE_A, path.join(saveFolder(root), "ff7rebirth001.sav"));
  copyFileSync(SAVE_B, path.join(saveFolder(root), "ff7rebirth002.sav"));

  return root;
}

export function removeTestFolders(root: string): void {
  try {
    rmSync(root, { force: true, maxRetries: 5, recursive: true, retryDelay: 200 });
  } catch {
    // Windows can hold the profile a little longer; the system cleans up its temp folder.
  }
}

function endProcess(pid: number): void {
  try {
    if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(pid, "SIGKILL");
  } catch {
    // It already ended.
  }
}

export function testEnvironment(root: string): Record<string, string> {
  return {
    ...(process.env as Record<string, string>),
    FF7_DESKTOP_DIST: "1",
    FF7_TEST_DOCUMENTS: path.join(root, "Documents"),
    FF7_TEST_USER_DATA: path.join(root, "profile"),
    PLAYWRIGHT_ELECTRON: "1",
  };
}

export const test = base.extend<{ desktop: DesktopApp }>({
  // eslint-disable-next-line no-empty-pattern
  desktop: async ({}, provide) => {
    const root = createTestFolders();
    const folder = saveFolder(root);
    const app = await electron.launch({ args: [path.resolve(".")], env: testEnvironment(root) });
    const pid = await app.evaluate(() => process.pid);
    const page = await app.firstWindow();
    const [width, height] = (process.env.FF7_TEST_WINDOW ?? "").split("x").map(Number);
    if (width && height) await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setSize(size[0], size[1]), [width, height]);

    await expect(page.getByRole("button", { name: "Select Save File" })).toBeVisible();
    await provide({ app, folder, page, slot1: path.join(folder, "ff7rebirth001.sav"), slot2: path.join(folder, "ff7rebirth002.sav") });

    // Unsaved edits would keep the window open, so end the process itself. (`app.process()` is only a shell on Windows.)
    endProcess(pid);
    removeTestFolders(root);
  },
});

export { expect };

/** Reads Gil independently of the app: the item row (32 bytes each, from 0x4fa68) with item number 1. */
export function gilIn(file: string): number {
  const bytes = readFileSync(file);
  let row = 0x4fa68;
  while (bytes.readUInt32LE(row + 0x8) !== 1) row += 0x20;
  return bytes.readInt32LE(row + 0xc);
}
export const backupsIn = (folder: string): string[] => readdirSync(folder).filter((entry) => entry.endsWith(".bak")).sort();
export const sameFile = (a: string, b: string): boolean => readFileSync(a).equals(readFileSync(b));

export function saveButton(page: Page) {
  return page.getByRole("button", { exact: true, name: "Save" });
}

export async function openWithDialog({ app, page }: DesktopApp, file: string): Promise<void> {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
  }, file);
  await page.getByRole("button", { name: "Select Save File" }).click();
  await expect(saveButton(page)).toBeVisible();
}

export async function dropFile(page: Page, file: string): Promise<void> {
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "drop-source";
    document.body.append(input);
  });
  await page.setInputFiles("#drop-source", file);
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>("#drop-source")!;
    const data = new DataTransfer();
    data.items.add(input.files![0]);
    input.remove();
    document.body.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
  });
}

export async function typeGil(page: Page, value: number, commit = true): Promise<void> {
  await expect(saveButton(page)).toBeVisible();
  // Up to 1024 px wide, as on GitHub's machines, the menu is behind a button.
  const openMenu = page.getByRole("button", { name: "Open menu" });
  if (await openMenu.isVisible()) await openMenu.click();
  await page.getByRole("navigation", { name: "Navigation" }).getByRole("link", { name: /^general$/i }).click();
  const field = page.getByRole("textbox", { name: "Gil" }).first();
  await field.fill(String(value));
  if (commit) await field.press("Enter");
}

/** Presses Save and waits until the file on disk holds `gil`. */
export async function saveAndExpect(page: Page, file: string, gil: number): Promise<void> {
  await saveButton(page).click();
  await expect.poll(() => gilIn(file)).toBe(gil);
}

/** Answers every native question with the button at `index` and records what was asked. */
export async function answerNativeQuestions(app: ElectronApplication, index: number): Promise<void> {
  await app.evaluate(({ dialog }, response) => {
    const asked = ((globalThis as Record<string, unknown>).asked ??= []) as unknown[];
    dialog.showMessageBox = (async (...args: unknown[]) => {
      const options = args.at(-1) as { buttons: string[]; message: string };
      asked.push({ buttons: options.buttons, message: options.message });
      return { checkboxChecked: false, response };
    }) as typeof dialog.showMessageBox;
  }, index);
}

export function nativeQuestions(app: ElectronApplication): Promise<{ buttons: string[]; message: string }[]> {
  return app.evaluate(() => ((globalThis as Record<string, unknown>).asked ?? []) as { buttons: string[]; message: string }[]);
}
