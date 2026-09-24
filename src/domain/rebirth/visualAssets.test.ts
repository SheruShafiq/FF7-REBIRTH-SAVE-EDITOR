import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import type { ResourceVisual, ResourceVisualKind } from "./inventoryVisualAssets";
import {
  getCharacterVisualByIndex,
  getItemVisualByIndex,
  getMateriaVisualByIndex,
  getOutfitVisual,
  getResourceVisual,
  getWeaponVisualByIndex,
} from "./inventoryVisualAssets";
import { importedVisualAssetManifest } from "./importedVisualAssetManifest";
import { getSectionVisual, partyMembers } from "./visualAssets";

describe("Rebirth visual assets", () => {
  it("resolves representative imported resource visuals", () => {
    expectExistingVisual(getItemVisualByIndex(0x64), "item");
    expectExistingVisual(getItemVisualByIndex(0x12c), "material");
    expectExistingVisual(getWeaponVisualByIndex(0x3e9), "weapon");
    expectExistingVisual(getItemVisualByIndex(0x7d0), "armor");
    expectExistingVisual(getItemVisualByIndex(0x2339), "accessory");
    expectExistingVisual(getMateriaVisualByIndex(0x2711), "materia");
    expectExistingVisual(getMateriaVisualByIndex(0x36bb), "materia");
    expectExistingVisual(getItemVisualByIndex(0x55f1), "card");
    expectExistingVisual(getItemVisualByIndex(0xbbc), "outfit");
    expectExistingVisual(getItemVisualByIndex(0x5209), "chocobo");
    expectExistingVisual(getCharacterVisualByIndex(0x0), "character");
    expectExistingVisual(getOutfitVisual("cloudOutfits", 2), "outfit");
    expectExistingVisual(getResourceVisual("inventoryWeaponNames", 0, "Buster Sword"), "weapon");
  });

  it("keeps character and section chrome on existing asset files", () => {
    const cloud = partyMembers.find((member) => member.id === "cloud");
    const inventory = getSectionVisual("inventory");
    const activeParty = getSectionVisual("active-party");

    expect(cloud).toBeDefined();
    expect(inventory).toBeDefined();
    expect(activeParty).toBeDefined();

    if (!cloud || !inventory || !activeParty) {
      return;
    }

    expectExistingAssetUrl(cloud.portrait);
    expectExistingAssetUrl(cloud.render);
    expectExistingAssetUrl(inventory.icon);
    expectExistingAssetUrl(inventory.art);
    expectExistingAssetUrl(activeParty.icon);
    expectExistingAssetUrl(activeParty.art);
  });

  it("points every generated manifest path at a bundled asset", () => {
    const manifestPaths = [...new Set(collectManifestPaths(importedVisualAssetManifest))];

    expect(manifestPaths.length).toBeGreaterThan(700);

    manifestPaths.forEach((asset) => {
      expect(existsSync(publicGameAssetPath(asset)), asset).toBe(true);
    });
  });
});

function expectExistingVisual(visual: ResourceVisual | undefined, kind: ResourceVisualKind): void {
  expect(visual).toBeDefined();

  if (!visual) {
    return;
  }

  expect(visual.kind).toBe(kind);
  expectExistingAssetUrl(visual.src);
}

function expectExistingAssetUrl(url: string): void {
  const marker = "game-assets/";
  const index = url.indexOf(marker);

  expect(index, url).toBeGreaterThanOrEqual(0);

  if (index < 0) {
    return;
  }

  const asset = url.slice(index + marker.length);

  expect(existsSync(publicGameAssetPath(asset)), asset).toBe(true);
}

function publicGameAssetPath(asset: string): string {
  const optimized = asset.endsWith(".png") ? `${asset.slice(0, -4)}.webp` : asset;

  return path.join(process.cwd(), "public", "game-assets", optimized);
}

function collectManifestPaths(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.flatMap(collectManifestPaths);
  }

  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap(collectManifestPaths);
  }

  return [];
}
