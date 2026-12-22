import { expect, test } from "@playwright/test";
import path from "node:path";

test("loads, edits, and exports a Rebirth save", async ({ page }) => {
  await page.goto("/");

  const fixture = path.resolve("src/test/fixtures/ff7rebirth001.sav");
  await page.locator('input[type="file"]').setInputFiles(fixture);

  // Lands on the Overview page with the persistent side menu.
  await expect(page.getByRole("heading", { name: "ff7rebirth001.sav" })).toBeVisible();
  const sideNav = page.getByRole("navigation", { name: "Navigation" });

  // Experimental page defers candidate scanning until requested.
  await sideNav.getByRole("link", { name: /experimental/i }).click();
  await expect(page.getByRole("heading", { name: "Experimental Progress" })).toBeVisible();
  await page.getByRole("button", { name: "Scan Progress Candidates" }).click();
  await expect(page.getByText(/candidate/i).first()).toBeVisible();

  // Edit Gil in General and verify the unsaved indicator + download export.
  await sideNav.getByRole("link", { name: /^general$/i }).click();
  const gilField = page.getByRole("textbox", { name: "Gil" });
  await gilField.fill("345678");
  await gilField.press("Enter");

  await expect(page.getByText("Unsaved changes").first()).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await download;
});

test("persists Active Party edits after save export and reload", async ({ page }, testInfo) => {
  await page.goto("/");

  const fixture = path.resolve("src/test/fixtures/ff7rebirth001.sav");
  await page.locator('input[type="file"]').setInputFiles(fixture);

  const sideNav = page.getByRole("navigation", { name: "Navigation" });
  await sideNav.getByRole("link", { name: /active party/i }).click();

  const slot1Card = page.getByTestId("active-party-slot-0");
  await expect(slot1Card).toContainText("Cloud Strife");

  await slot1Card.getByRole("button", { name: "Leader" }).click();
  await page.getByRole("option", { name: "Barret Wallace" }).click();

  await expect(slot1Card).toContainText("Barret Wallace");
  await expect(slot1Card).not.toContainText("Cloud Strife");
  await expect(page.getByText("Unsaved changes").first()).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const download = await downloadPromise;
  const exportedSave = path.join(testInfo.outputDir, "ff7rebirth001.sav");
  await download.saveAs(exportedSave);

  await page.getByRole("button", { name: /eject/i }).click();
  await expect(page.getByRole("button", { name: /select save file/i })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles(exportedSave);
  await sideNav.getByRole("link", { name: /active party/i }).click();

  await expect(page.getByTestId("active-party-slot-0")).toContainText("Barret Wallace");
  await expect(page.getByTestId("active-party-slot-0")).not.toContainText("Cloud Strife");
  await expect(page.getByText("Saved").first()).toBeVisible();
});
