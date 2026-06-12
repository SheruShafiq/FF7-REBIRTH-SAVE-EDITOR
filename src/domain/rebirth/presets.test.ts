import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getBitflag, getInt } from "../../core/byteOps";
import {
  QUEENS_BLOOD_DEFEATED_OFFSET,
  queensBloodPlayerFlags,
  worldIntelRegions,
} from "./dashboardDefinitions";
import { presets } from "./presets";
import { RebirthSaveEditor } from "./RebirthSaveEditor";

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

  it("world-intel-reset-grasslands clears only the Grasslands region", () => {
    const editor = loadFixture();

    getPreset("world-intel-completed-grasslands").apply(editor);
    getPreset("world-intel-completed-junon").apply(editor);

    const reset = getPreset("world-intel-reset-grasslands");
    const preview = reset.preview!(editor);

    expect(preview.changes.length).toBe(regionFlags("Grasslands").length);

    reset.apply(editor);

    for (const flag of regionFlags("Grasslands")) {
      expect(getBitflag(flag.offset, flag.bit)).toBe(false);
    }
    for (const flag of regionFlags("Junon")) {
      expect(getBitflag(flag.offset, flag.bit)).toBe(true);
    }
  });

  it("defines a region-scoped reset for every World Intel region and no global reset", () => {
    const resetPresets = presets.filter((preset) => preset.category === "reset");

    for (const region of worldIntelRegions) {
      const slug = region.label.toLowerCase().replace(/\s+/g, "-");
      expect(resetPresets.some((preset) => preset.id === `world-intel-reset-${slug}`)).toBe(true);
    }

    expect(resetPresets.some((preset) => preset.id === "world-intel-reset-all")).toBe(false);
    expect(resetPresets.every((preset) => preset.risk === "guarded")).toBe(true);
    expect(resetPresets.every((preset) => typeof preset.preview === "function")).toBe(true);
  });
});
