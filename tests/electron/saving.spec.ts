import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import path from "node:path";

import { backupsIn, dropFile, expect, gilIn, openWithDialog, SAVE_A, SAVE_B, sameFile, saveAndExpect, saveButton, test, typeGil } from "./desktopApp";

test("Save writes to the save on screen, not to one that was open before", async ({ desktop }) => {
  const { folder, page, slot1, slot2 } = desktop;

  await openWithDialog(desktop, slot1);
  await page.getByRole("button", { name: /^eject/i }).click();
  await expect(page.getByRole("button", { name: "Select Save File" })).toBeVisible();

  await dropFile(page, slot2);
  await expect(page.getByRole("heading", { name: "ff7rebirth002.sav" })).toBeVisible();
  await typeGil(page, 222_222);
  await saveAndExpect(page, slot2, 222_222);

  expect(sameFile(slot1, SAVE_A)).toBe(true);
  const [backup, ...others] = backupsIn(folder);
  expect(others).toEqual([]);
  expect(backup).toContain("ff7rebirth002.sav.");
  expect(sameFile(path.join(folder, backup), SAVE_B)).toBe(true);
});

test("a save dropped on an editor page opens and is saved to its own file", async ({ desktop }) => {
  const { page, slot1, slot2 } = desktop;

  await openWithDialog(desktop, slot1);
  await typeGil(page, 111_111);
  await saveAndExpect(page, slot1, 111_111);

  await dropFile(page, slot2);
  await expect(page.getByRole("heading", { name: "ff7rebirth002.sav" })).toBeVisible();
  await typeGil(page, 222_222);
  await saveAndExpect(page, slot2, 222_222);
  expect(gilIn(slot1)).toBe(111_111);
});

test.describe("the game saves to the same slot while the editor is open", () => {
  test("nothing is written before the user chooses, and the newer file is backed up when replaced", async ({ desktop }) => {
    const { folder, page, slot1 } = desktop;

    await openWithDialog(desktop, slot1);
    await typeGil(page, 111_111);
    await saveAndExpect(page, slot1, 111_111);

    copyFileSync(SAVE_B, slot1); // stands in for hours of new progress
    await typeGil(page, 333_333);
    await saveButton(page).click();

    const question = page.getByRole("dialog", { name: "The Save Changed on Disk" });
    await expect(question).toBeVisible();
    expect(sameFile(slot1, SAVE_B)).toBe(true);

    await question.getByRole("button", { name: "Replace anyway" }).click();
    await expect.poll(() => gilIn(slot1)).toBe(333_333);

    // Every version that was replaced is still there: the original and the newer progress.
    const backups = backupsIn(folder).map((entry) => path.join(folder, entry));
    expect(backups).toHaveLength(2);
    expect(backups.some((file) => sameFile(file, SAVE_A))).toBe(true);
    expect(backups.some((file) => sameFile(file, SAVE_B))).toBe(true);
  });

  test("closing the question changes nothing, and the newer file can be opened instead", async ({ desktop }) => {
    const { page, slot1 } = desktop;

    await openWithDialog(desktop, slot1);
    await typeGil(page, 111_111);
    copyFileSync(SAVE_B, slot1);
    await saveButton(page).click();

    const question = page.getByRole("dialog", { name: "The Save Changed on Disk" });
    await expect(question).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(question).toBeHidden();
    await expect(page.getByText("Unsaved changes").first()).toBeVisible();
    expect(sameFile(slot1, SAVE_B)).toBe(true);

    await saveButton(page).click();
    await question.getByRole("button", { name: "Open newer file" }).click();
    await expect(page.getByText("Saved").first()).toBeVisible();
    expect(sameFile(slot1, SAVE_B)).toBe(true);

    await typeGil(page, 444_444);
    await saveAndExpect(page, slot1, 444_444);
  });

  test("Save As keeps both versions", async ({ desktop }) => {
    const { app, folder, page, slot1 } = desktop;
    const slot9 = path.join(folder, "ff7rebirth009.sav");

    await openWithDialog(desktop, slot1);
    await typeGil(page, 111_111);
    copyFileSync(SAVE_B, slot1);
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, slot9);
    await saveButton(page).click();
    await page.getByRole("dialog", { name: "The Save Changed on Disk" }).getByRole("button", { name: "Save As" }).click();

    await expect(page.getByText("ff7rebirth009.sav").first()).toBeVisible();
    expect(gilIn(slot9)).toBe(111_111);
    expect(sameFile(slot1, SAVE_B)).toBe(true);

    // Save now goes to the new file.
    await typeGil(page, 555_555);
    await saveAndExpect(page, slot9, 555_555);
    expect(sameFile(slot1, SAVE_B)).toBe(true);
  });
});

test("Ctrl+S includes the number that is still being typed", async ({ desktop }) => {
  const { page, slot1 } = desktop;

  await openWithDialog(desktop, slot1);
  await typeGil(page, 654_321, false);
  await page.keyboard.press("Control+s");
  await expect.poll(() => gilIn(slot1)).toBe(654_321);
  await expect(page.getByText("Saved").first()).toBeVisible();
});

test("the start screen finds the saves, and a backup can be put back", async ({ desktop }) => {
  const { folder, page, slot1 } = desktop;

  writeFileSync(path.join(folder, "ff7rebirth003.sav"), "not a save");
  await expect(page.getByRole("heading", { name: "Saves found on this PC" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^ff7rebirth00\d\.sav/ })).toHaveCount(2);

  await page.getByRole("button", { name: /^ff7rebirth001\.sav/ }).click();
  await typeGil(page, 111_111);
  await saveAndExpect(page, slot1, 111_111);

  await page.getByRole("button", { exact: true, name: "Restore Backup" }).click();
  const dialog = page.getByRole("dialog", { name: "Backups of ff7rebirth001.sav" });
  await dialog.getByRole("button", { name: "Restore" }).click();
  await dialog.getByRole("button", { name: "Restore" }).click();
  await expect(dialog).toBeHidden();

  expect(sameFile(slot1, SAVE_A)).toBe(true);
  // The edited version it replaced was backed up as well.
  expect(backupsIn(folder).map((entry) => gilIn(path.join(folder, entry)))).toContain(111_111);
});

test("Save never writes over a backup that was opened; it asks where to save", async ({ desktop }) => {
  const { app, folder, page, slot1 } = desktop;
  const backup = path.join(folder, "ff7rebirth001.backup.sav");
  const copy = path.join(folder, "ff7rebirth004.sav");

  copyFileSync(slot1, backup);
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog;
  }, copy);
  await openWithDialog(desktop, backup);
  await typeGil(page, 444_444);
  await saveButton(page).click();
  await expect.poll(() => existsSync(copy) && gilIn(copy)).toBe(444_444);
  expect(sameFile(backup, SAVE_A)).toBe(true);
  expect(sameFile(slot1, SAVE_A)).toBe(true);

  // From now on Save belongs to the new file.
  await typeGil(page, 555_555);
  await saveAndExpect(page, copy, 555_555);
  expect(sameFile(backup, SAVE_A)).toBe(true);
});

test("opening another save asks before unsaved edits are thrown away", async ({ desktop }) => {
  const { page, slot1, slot2 } = desktop;
  const question = page.getByRole("dialog", { name: "Discard Unsaved Changes?" });

  await openWithDialog(desktop, slot1);
  await typeGil(page, 333_333);
  await dropFile(page, slot2);
  await question.getByRole("button", { name: "Keep Editing" }).click();
  await expect(question).toBeHidden();
  await saveAndExpect(page, slot1, 333_333);

  await typeGil(page, 444_444);
  await dropFile(page, slot2);
  await question.getByRole("button", { name: "Discard Changes" }).click();
  await expect(page.getByRole("heading", { name: "ff7rebirth002.sav" })).toBeVisible();
  expect(gilIn(slot1)).toBe(333_333);
  expect(sameFile(slot2, SAVE_B)).toBe(true);
});

test("the smallest window can put a backup back, too", async ({ desktop }) => {
  const { app, page, slot1 } = desktop;

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(800, 560));
  await openWithDialog(desktop, slot1);
  await typeGil(page, 111_111);
  await saveAndExpect(page, slot1, 111_111);

  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("dialog", { name: "ff7rebirth001.sav" }).getByRole("button", { name: "Restore Backup" }).click();
  const dialog = page.getByRole("dialog", { name: "Backups of ff7rebirth001.sav" });
  await dialog.getByRole("button", { name: "Restore" }).click();
  await dialog.getByRole("button", { name: "Restore" }).click();
  await expect(dialog).toBeHidden();
  expect(sameFile(slot1, SAVE_A)).toBe(true);
});
