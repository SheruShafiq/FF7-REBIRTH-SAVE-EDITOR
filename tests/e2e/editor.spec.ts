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
