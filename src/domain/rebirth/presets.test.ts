import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getBitflag, getInt } from "../../core/byteOps";
import {
  EXCAVATION_CHIP_DROPS,
  EXCAVATION_CHIP_ITEM_TYPE,
  QUEENS_BLOOD_DEFEATED_OFFSET,
  RESETTABLE_WORLD_INTEL_CATEGORIES,
  queensBloodPlayerFlags,
  worldIntelCategory,
  worldIntelRegions,
} from "./dashboardDefinitions";
import { presets } from "./presets";
import { RebirthSaveEditor } from "./RebirthSaveEditor";
import { itemList } from "./resource";

const fixturePath = path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav");

function loadFixture(): RebirthSaveEditor {
  const buffer = readFileSync(fixturePath);
  const editor = new RebirthSaveEditor();

  editor.loadArrayBuffer(
    "ff7rebirth001.sav",
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  );

  return editor;
}

function getPreset(id: string) {
  const preset = presets.find((entry) => entry.id === id);

  if (!preset) {
    throw new Error(`Preset not found: ${id}`);
  }

  return preset;
}

function regionFlags(label: string) {
  const region = worldIntelRegions.find((entry) => entry.label === label);

  if (!region) {
    throw new Error(`World Intel region not found: ${label}`);
  }

  return region.completedFlags;
}

function resettableFlags(label: string) {
  return regionFlags(label).filter((flag) => {
    const category = worldIntelCategory(flag.label);
    return category !== undefined && RESETTABLE_WORLD_INTEL_CATEGORIES.includes(category);
  });
}

function excavationFlags(label: string) {
  return regionFlags(label).filter((flag) => worldIntelCategory(flag.label) === "excavation");
}

describe("reset presets", () => {
  it("qb-reset-all clears every opponent flag and zeroes the counter", () => {
    const editor = loadFixture();

    getPreset("qb-all-player-flags").apply(editor);
    editor.writeInt(
      { offset: QUEENS_BLOOD_DEFEATED_OFFSET, type: "variable", dataType: "uint32" },
      queensBloodPlayerFlags.length,
    );
    editor.markClean();

    const reset = getPreset("qb-reset-all");
    const preview = reset.preview!(editor);

    // 30 opponent flags + the defeated-players counter
    expect(preview.changes.length).toBe(queensBloodPlayerFlags.length + 1);
    expect(preview.changes.some((change) => change.i18nKey === "presets.preview.qbCounter")).toBe(true);

    reset.apply(editor);

    for (const flag of queensBloodPlayerFlags) {
      expect(getBitflag(flag.offset, flag.bit)).toBe(false);
    }
    expect(getInt(QUEENS_BLOOD_DEFEATED_OFFSET, "uint32")).toBe(0);
    expect(editor.getSaveFile().dirty).toBe(true);
  });

  it("qb-reset-all preview reports no changes once already reset", () => {
    const editor = loadFixture();
    const reset = getPreset("qb-reset-all");

    reset.apply(editor);

    const preview = reset.preview!(editor);

    expect(preview.changes).toEqual([]);
    expect(preview.alreadyApplied).toBe(queensBloodPlayerFlags.length + 1);
  });

  it("world-intel-reset-grasslands clears only resettable Grasslands categories", () => {
    const editor = loadFixture();

    getPreset("world-intel-completed-grasslands").apply(editor);
    getPreset("world-intel-completed-junon").apply(editor);

    const resettable = resettableFlags("Grasslands");
    const excluded = regionFlags("Grasslands").filter((flag) => !resettable.includes(flag));

    const reset = getPreset("world-intel-reset-grasslands");
    const preview = reset.preview!(editor);

    expect(preview.changes.length).toBe(resettable.length);

    reset.apply(editor);

    for (const flag of resettable) {
      expect(getBitflag(flag.offset, flag.bit)).toBe(false);
    }
    // Expedition, Chocobo, Excavation, and Phenomenon flags are excluded and stay set.
    for (const flag of excluded) {
      expect(getBitflag(flag.offset, flag.bit)).toBe(true);
    }
    // A different region is untouched.
    for (const flag of regionFlags("Junon")) {
      expect(getBitflag(flag.offset, flag.bit)).toBe(true);
    }
  });

  it("the blanket region reset never touches Expedition, Chocobo, Excavation, or Phenomenon", () => {
    const disabled = new Set(["expedition", "chocobo", "excavation", "phenomenon"]);

    for (const region of worldIntelRegions) {
      const slug = region.label.toLowerCase().replace(/\s+/g, "-");
      const reset = presets.find((preset) => preset.id === `world-intel-reset-${slug}`);
      if (!reset) continue;

      const editor = loadFixture();
      getPreset(`world-intel-completed-${slug}`).apply(editor);
      reset.apply(editor);

      for (const flag of region.completedFlags) {
        if (disabled.has(worldIntelCategory(flag.label) ?? "")) {
          expect(getBitflag(flag.offset, flag.bit), `${region.label} / ${flag.label}`).toBe(true);
        }
      }
    }
  });

  it("Meridian Ocean (Protorelic-only) has no blanket region reset", () => {
    expect(presets.some((preset) => preset.id === "world-intel-reset-meridian-ocean")).toBe(false);
  });

  it("defines a region-scoped reset for regions with resettable intel and no global reset", () => {
    const resetPresets = presets.filter((preset) => preset.category === "reset");

    for (const region of worldIntelRegions) {
      const slug = region.label.toLowerCase().replace(/\s+/g, "-");
      const hasResettable = resettableFlags(region.label).length > 0;
      expect(resetPresets.some((preset) => preset.id === `world-intel-reset-${slug}`)).toBe(hasResettable);
    }

    expect(resetPresets.some((preset) => preset.id === "world-intel-reset-all")).toBe(false);
    expect(resetPresets.every((preset) => preset.risk === "guarded")).toBe(true);
    expect(resetPresets.every((preset) => typeof preset.preview === "function")).toBe(true);
  });
});

describe("excavation reset presets", () => {
  it("every excavation completed flag maps to real transmuter chips", () => {
    const chipIndices = new Set(
      itemList.filter((item) => item.type === EXCAVATION_CHIP_ITEM_TYPE).map((item) => item.index),
    );

    for (const region of worldIntelRegions) {
      for (const flag of excavationFlags(region.label)) {
        const drops = EXCAVATION_CHIP_DROPS[flag.label];
        expect(drops, flag.label).toBeDefined();
        expect(drops.length).toBeGreaterThan(0);
        for (const index of drops) {
          expect(chipIndices.has(index), `${flag.label} → 0x${index.toString(16)}`).toBe(true);
        }
      }
    }
  });

  it("clears Grasslands excavation flags and removes the dug chips", () => {
    const editor = loadFixture();

    getPreset("world-intel-completed-grasslands").apply(editor);

    const chipIndices = [
      ...EXCAVATION_CHIP_DROPS["Excavation 1: Bygone Settlement"],
      ...EXCAVATION_CHIP_DROPS["Excavation 2: Pipeline Depository"],
    ];
    for (const index of chipIndices) {
      editor.addInventoryEntry({ index, kind: "generic", itemType: EXCAVATION_CHIP_ITEM_TYPE, quantity: 1 });
    }

    const flags = excavationFlags("Grasslands");
    expect(flags.length).toBe(2);

    const reset = getPreset("world-intel-excavation-reset-grasslands");
    const preview = reset.preview!(editor);

    // Two completed flags + six chip removals.
    expect(preview.changes.length).toBe(flags.length + chipIndices.length);

    reset.apply(editor);

    for (const flag of flags) {
      expect(getBitflag(flag.offset, flag.bit)).toBe(false);
    }
    const remaining = editor
      .getInventorySnapshot()
      .items.filter((item) => item.type === EXCAVATION_CHIP_ITEM_TYPE && chipIndices.includes(item.index));
    expect(remaining).toEqual([]);
  });

  it("only removes that region's dug chips, never unrelated transmuter chips", () => {
    const editor = loadFixture();

    // Genji Armaments (0x4e3f) is not an excavation drop; Island Base chip (0x4e35) is Nibel's.
    editor.addInventoryEntry({ index: 0x4e3f, kind: "generic", itemType: EXCAVATION_CHIP_ITEM_TYPE, quantity: 1 });
    editor.addInventoryEntry({ index: 0x4e35, kind: "generic", itemType: EXCAVATION_CHIP_ITEM_TYPE, quantity: 1 });

    getPreset("world-intel-excavation-reset-grasslands").apply(editor);

    const items = editor.getInventorySnapshot().items;
    expect(items.some((item) => item.index === 0x4e3f && item.type === EXCAVATION_CHIP_ITEM_TYPE)).toBe(true);
    expect(items.some((item) => item.index === 0x4e35 && item.type === EXCAVATION_CHIP_ITEM_TYPE)).toBe(true);
  });

  it("excavation reset preview counts absent chips as already applied", () => {
    const editor = loadFixture();

    // No chips granted, excavation flags left as the fixture has them.
    const reset = getPreset("world-intel-excavation-reset-junon");
    const preview = reset.preview!(editor);

    // Junon has one excavation site with three chips, none owned → three already-applied removals.
    const junonChips = EXCAVATION_CHIP_DROPS["Excavation: The Scars of War"];
    const chipChanges = preview.changes.filter((change) => change.label.startsWith("Remove — "));
    expect(chipChanges.length).toBe(0);
    expect(preview.alreadyApplied).toBeGreaterThanOrEqual(junonChips.length);
  });
});
