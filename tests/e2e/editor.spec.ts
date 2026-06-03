import { expect, test } from "@playwright/test";
import path from "node:path";

test("loads, edits, and exports a Rebirth save", async ({ page }) => {
  await page.goto("/");

  const fixture = path.resolve("src/test/fixtures/ff7rebirth001.sav");
  await page.locator('input[type="file"]').setInputFiles(fixture);

  await expect(page.getByRole("heading", { name: "General" })).toBeVisible();
  await expect(page.getByText("Bulk Inventory")).toBeVisible();

  await page.getByRole("button", { name: "All Fields" }).click();
  await page.getByRole("button", { name: "Experimental" }).click();
  await expect(page.getByText("Experimental Progress")).toBeVisible();
  await expect(page.getByRole("button", { name: "Scan Progress Candidates" })).toBeVisible();
  await page.getByRole("button", { name: "Scan Progress Candidates" }).click();
  await expect(page.getByText("Quest / Story Candidates").first()).toBeVisible();
  await page.locator(".main-menu-list").getByText("General", { exact: true }).click();

  await page.getByRole("button", { name: "Add All" }).click();
  await expect(page.getByText("Weapons:", { exact: false })).toBeVisible();

  const gilField = page.locator('input[data-testid="tested-field"]').first();
  await gilField.fill("345678");

  await expect(page.getByText("Unsaved")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await download;
});

test("persists Active Party edits after save export and reload", async ({ page }, testInfo) => {
  await page.goto("/");

  const fixture = path.resolve("src/test/fixtures/ff7rebirth001.sav");
  await page.locator('input[type="file"]').setInputFiles(fixture);

  await expect(page.getByRole("button", { name: "Active Party" })).toBeVisible();
  await page.getByRole("button", { name: "Active Party" }).click();

  const slot1Card = page.getByTestId("active-party-slot-0");
  await expect(slot1Card).toContainText("Cloud Strife");

  await page.getByRole("combobox", { name: "Slot 1" }).click();
  await page.getByRole("option", { name: "Barret Wallace" }).click();

  await expect(slot1Card).toContainText("Barret Wallace");
  await expect(slot1Card).not.toContainText("Cloud Strife");
  await expect(page.getByText("Unsaved")).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const download = await downloadPromise;
  const exportedSave = path.join(testInfo.outputDir, "ff7rebirth001.sav");
  await download.saveAs(exportedSave);

  await page.getByRole("button", { name: "Eject save" }).click();
  await expect(page.getByRole("button", { name: /select save file/i })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles(exportedSave);
  await page.getByRole("button", { name: "Active Party" }).click();

  await expect(page.getByTestId("active-party-slot-0")).toContainText("Barret Wallace");
  await expect(page.getByTestId("active-party-slot-0")).not.toContainText("Cloud Strife");
  await expect(page.getByText("Saved")).toBeVisible();
});
