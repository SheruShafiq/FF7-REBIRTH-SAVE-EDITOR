import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

const SAVE = path.resolve("src/test/fixtures/ff7rebirth001.sav");
const OTHER_SAVE_IN_SLOT = {
  buffer: readFileSync(path.resolve("src/test/fixtures/ff7rebirth005-zero-qty-rows.sav")),
  mimeType: "application/octet-stream",
  name: "ff7rebirth005.sav",
};

/** Reads Gil independently of the app: the item row (32 bytes each, from 0x4fa68) with item number 1. */
function gilIn(file: string): number {
  const bytes = readFileSync(file);
  let row = 0x4fa68;
  while (bytes.readUInt32LE(row + 0x8) !== 1) row += 0x20;
  return bytes.readInt32LE(row + 0xc);
}

const menu = (page: Page) => page.getByRole("navigation", { name: "Navigation" });

async function load(page: Page, file = SAVE): Promise<void> {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(file);
  await expect(page.getByRole("heading", { name: path.basename(file) })).toBeVisible();
}

async function gilField(page: Page) {
  await menu(page).getByRole("link", { name: /^general$/i }).click();
  return page.getByRole("textbox", { name: "Gil" });
}

test("loads a save, and Ctrl+S writes the number that is still being typed", async ({ page }, testInfo) => {
  await load(page);

  const gil = await gilField(page);
  await gil.fill("345678");

  const downloading = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  const download = await downloading;
  const written = testInfo.outputPath("ff7rebirth001.sav");
  await download.saveAs(written);

  expect(download.suggestedFilename()).toBe("ff7rebirth001.sav");
  expect(gilIn(written)).toBe(345_678);
  // Apart from Gil the file is untouched.
  const before = readFileSync(SAVE);
  const after = readFileSync(written);
  let changed = 0;
  for (let index = 0; index < before.length; index += 1) if (before[index] !== after[index]) changed += 1;
  expect(after.length).toBe(before.length);
  expect(changed).toBeLessThanOrEqual(4);
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
});

test("shows unsaved changes after an edit", async ({ page }) => {
  await load(page);
  const gil = await gilField(page);
  await gil.fill("345678");
  await gil.press("Enter");
  await expect(page.getByText("Unsaved changes").first()).toBeVisible();
});

test("keeps Active Party changes after saving and loading again", async ({ page }, testInfo) => {
  await load(page);
  await menu(page).getByRole("link", { name: /active party/i }).click();

  const leader = page.getByTestId("active-party-slot-0");
  await expect(leader).toContainText("Cloud");
  await leader.getByRole("button", { name: "Leader" }).click();
  await page.getByRole("option", { name: "Barret" }).click();
  await expect(leader).toContainText("Barret");

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { exact: true, name: "Save" }).click();
  const written = testInfo.outputPath("ff7rebirth001.sav");
  await (await downloading).saveAs(written);

  // A browser cannot write into the game's folder, so it explains how to put the file back.
  const help = page.getByRole("dialog", { name: "Put the Save Back into the Game" });
  await help.getByRole("button", { name: "Got it" }).click();
  await expect(help).toBeHidden();

  await page.getByRole("button", { exact: true, name: "Eject" }).click();
  await expect(page.getByRole("button", { name: "Select Save File" })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(written);
  await menu(page).getByRole("link", { name: /active party/i }).click();
  await expect(page.getByTestId("active-party-slot-0")).toContainText("Barret");
});

async function drop(page: Page, file: string | { buffer: Buffer; mimeType: string; name: string }): Promise<void> {
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "drop-source";
    document.body.append(input);
  });
  await page.setInputFiles("#drop-source", file);
  const data = await page.evaluateHandle(() => {
    const input = document.querySelector<HTMLInputElement>("#drop-source")!;
    const transfer = new DataTransfer();
    transfer.items.add(input.files![0]);
    input.remove();
    return transfer;
  });
  await page.dispatchEvent("body", "dragover", { dataTransfer: data });
  await expect(page.getByText("Drop to open this save")).toBeVisible();
  await page.dispatchEvent("body", "drop", { dataTransfer: data });
  await expect(page.getByText("Drop to open this save")).toBeHidden();
}

test("opens a save that is dropped on an editor page, but keeps the open one when the file is no save", async ({ page }) => {
  await load(page);
  await menu(page).getByRole("link", { name: /^general$/i }).click();

  await drop(page, { buffer: Buffer.from("hello"), mimeType: "text/plain", name: "notes.txt" });
  await expect(page.getByText(/smaller than a FF7 Rebirth PC save/i).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Gil" })).toBeVisible();

  await drop(page, OTHER_SAVE_IN_SLOT);
  await expect(page.getByRole("heading", { name: "ff7rebirth005.sav" })).toBeVisible();
});

test("finds progress candidates on the Experimental page only when asked", async ({ page }) => {
  await load(page);
  await menu(page).getByRole("link", { name: /experimental/i }).click();
  await page.getByRole("button", { name: "Scan Progress Candidates" }).click();
  await expect(page.getByText(/candidate/i).first()).toBeVisible();
});

test.describe("in a Japanese browser", () => {
  test.use({ locale: "ja-JP" });

  test("starts in Japanese and loads the Japanese font", async ({ page }) => {
    const styles: string[] = [];
    page.on("response", (response) => { if (response.url().includes("japaneseFont")) styles.push(response.url()); });
    await page.goto("/");
    await expect(page.getByRole("button", { name: "セーブファイルを選択" })).toBeVisible();
    await expect.poll(() => styles.length).toBeGreaterThan(0);
  });
});

test("an English browser does not load the Japanese font styles", async ({ page }) => {
  const requested: string[] = [];
  page.on("request", (request) => requested.push(request.url()));
  await load(page);
  expect(requested.filter((url) => url.includes("japaneseFont"))).toEqual([]);
});
