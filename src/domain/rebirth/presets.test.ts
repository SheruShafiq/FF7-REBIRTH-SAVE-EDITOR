import { describe, expect, it } from "vitest";

import { getBitflag, getInt } from "../../core/byteOps";
import {
  EXCAVATION_CHIP_DROPS,
  EXCAVATION_CHIP_ITEM_TYPE,
  QUEENS_BLOOD_DEFEATED_OFFSET,
  RESETTABLE_WORLD_INTEL_CATEGORIES,
  getTransferableSectionMasks,
  queensBloodPlayerFlags,
  separateEntryFlags,
  transferableSections,
  worldIntelCategory,
  worldIntelRegions,
} from "./dashboardDefinitions";
import { presets } from "./presets";
import { fixtureBytes, openFixture } from "../../test/saveFixtures";
import type { RebirthSaveEditor } from "./RebirthSaveEditor";
import { itemList, pianoPieces } from "./resource";

const loadFixture = () => openFixture("early");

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

/** Sets every completed flag of a region, as a finished game has them. */
function completeRegion(editor: RebirthSaveEditor, label: string): void {
  for (const flag of regionFlags(label)) {
    editor.writeBitflag({ flags: [flag], type: "bitflags" }, flag, true);
  }
}

describe("completion presets", () => {
  it("keeps the Queen's Blood win counter equal to the beaten opponents", () => {
    const editor = openFixture("early");

    getPreset("qb-all-player-flags").apply(editor);
    expect(getInt(0x32b18, "uint32")).toBe(30);

    editor.importSection(fixtureBytes("early"), transferableSections.find((section) => section.id === "queens-blood-flags")!);
    expect(queensBloodPlayerFlags.filter((flag) => getBitflag(flag.offset, flag.bit))).toHaveLength(getInt(0x32b18, "uint32"));
    expect(getInt(0x32b18, "uint32")).toBe(0);
  });

  it.each(["early", "late"] as const)("gives every piano piece the top rank and lowers no score (%s)", (name) => {
    const editor = openFixture(name);
    const scores = () => pianoPieces.map((_, index) => editor.read(`pianoScore-${index}`) as number);
    const before = scores();

    getPreset("piano-all-s-rank").apply(editor);

    expect(pianoPieces.map((_, index) => editor.read(`pianoRank-${index}`))).toEqual(Array(8).fill(4));
    scores().forEach((score, index) => expect(score).toBeGreaterThanOrEqual(before[index]));
    expect(getPreset("piano-all-s-rank").preview!(editor).changes).toEqual([]);
  });

  it("asks before every World Intel preset and leaves out what needs more than a flag", () => {
    const worldIntel = presets.filter((preset) => /^world-intel-(completed-|all-completed)/.test(preset.id));

    const original = new DataView(fixtureBytes("early"));
    const editor = openFixture("early");

    expect(worldIntel).toHaveLength(7);

    for (const preset of worldIntel) {
      editor.importSection(fixtureBytes("early"), [{ end: 0x44ef6, start: 0x449b6 }]);

      expect(preset.risk).toBe("guarded");
      expect(preset.preview!(editor).changes.length).toBeGreaterThan(0);
      preset.apply(editor);

      for (const flag of worldIntelRegions.flatMap((region) => region.completedFlags)) {
        if (["expedition", "chocobo", "phenomenon", "excavation"].includes(worldIntelCategory(flag.label) ?? "")) {
          expect(getBitflag(flag.offset, flag.bit), flag.label).toBe(((original.getUint8(flag.offset) >> flag.bit) & 1) === 1);
        }
      }
    }
  });
});

const IMPORT_REGIONS = ["Grasslands", "Junon", "Corel", "Gongaga", "Cosmo Canyon", "Nibel"];

describe("what the Play Log counts", () => {
  /** Second "completed" bits of Gus's Party (five) and the UPA Challenge, checked in the game on 2026-12-24. */
  const QUEST_BITS = [[0x44d05, 7], [0x44d06, 0], [0x44d06, 1], [0x44d06, 2], [0x44d06, 3], [0x44d05, 3]] as const;

  it("completes the challenges that belong to a quest in the quest data too, and nothing else there", () => {
    expect(QUEST_BITS.every(([offset, bit]) => (openFixture("late"), getBitflag(offset, bit)))).toBe(true);

    const editor = openFixture("early");
    expect(QUEST_BITS.some(([offset, bit]) => getBitflag(offset, bit))).toBe(false);
    const original = new Uint8Array(fixtureBytes("early"));
    const preset = getPreset("challenges-all-completed");
    const listed = preset.preview!(editor).changes.length;

    preset.apply(editor);

    const saved = new Uint8Array(editor.export({ markClean: false }));
    let written = 0;
    saved.forEach((byte, offset) => {
      for (let changed = byte ^ original[offset]; changed; changed &= changed - 1) written += 1;
    });
    expect(written).toBe(listed);
    expect(QUEST_BITS.every(([offset, bit]) => getBitflag(offset, bit))).toBe(true);
    expect(saved[0x44d05] & ~original[0x44d05]).toBe(0x88);
    expect(saved[0x44d06] & ~original[0x44d06]).toBe(0x0f);
    expect(preset.preview!(editor).changes).toEqual([]);
  });

  it.each(IMPORT_REGIONS)("completes the Classified hunt of %s only once it is unlocked", (label) => {
    const editor = openFixture("early");
    const hunt = regionFlags(label).find((flag) => worldIntelCategory(flag.label) === "classified")!;
    const entry = separateEntryFlags[label].find((flag) => flag.label === hunt.label)!;
    const ids = [`world-intel-completed-${label.toLowerCase().replace(" ", "-")}`, "world-intel-all-completed"];
    const listed = () => ids.map((id) => getPreset(id).preview!(editor).changes.some((change) => change.label === hunt.label));

    expect(getBitflag(entry.offset, entry.bit)).toBe(false);
    expect(listed()).toEqual([false, false]);
    for (const id of ids) getPreset(id).apply(editor);
    expect(getBitflag(hunt.offset, hunt.bit)).toBe(false);

    editor.writeBitflag({ flags: [entry], type: "bitflags" }, entry, true);
    expect(listed()).toEqual([true, true]);
    getPreset(ids[0]).apply(editor);
    expect(getBitflag(hunt.offset, hunt.bit)).toBe(true);
  });

  it("does not take back a hunt that is already completed", () => {
    const editor = openFixture("early");
    const hunt = regionFlags("Corel").find((flag) => worldIntelCategory(flag.label) === "classified")!;
    editor.writeBitflag({ flags: [hunt], type: "bitflags" }, hunt, true);
    getPreset("world-intel-all-completed").apply(editor);
    expect(getBitflag(hunt.offset, hunt.bit)).toBe(true);
  });
});

describe("World Intel import", () => {
  it.each(IMPORT_REGIONS)("copies every %s flag the schema knows", (label) => {
    const editor = openFixture("early");
    const section = transferableSections.find((entry) => entry.id === `world-intel-${label.toLowerCase().replace(" ", "-")}`)!;
    const masks = getTransferableSectionMasks(section);
    const intel = worldIntelFlags(editor, label);
    const missing = intel.filter((flag) => !((masks.get(flag.offset) ?? 0) & (1 << flag.bit)));

    expect(intel.length).toBeGreaterThan(40);
    expect(missing.map((flag) => `0x${flag.offset.toString(16)}.${flag.bit} ${flag.label}`)).toEqual([]);
  });

  it("copies the shared entry bytes bit by bit", () => {
    const editor = openFixture("early");
    const section = transferableSections.find((entry) => entry.id === "world-intel-junon")!;
    const before = editor.getSaveFile().dataView.getUint8(0x44a1d);

    editor.importSection(fixtureBytes("late"), section);

    expect(editor.getSaveFile().dataView.getUint8(0x44a1d) & ~0b1100_0000).toBe(before & ~0b1100_0000);
    expect(editor.getSaveFile().dataView.getUint8(0x44a1d) & 0b1100_0000).toBe(0b1100_0000);
  });
});

/** All bitflags below the region's World Intel part of the schema. */
function worldIntelFlags(editor: RebirthSaveEditor, label: string): { bit: number; label: string; offset: number }[] {
  type Node = { flags?: { bit: number; hidden?: boolean; label: string; offset: number }[]; items?: Node[]; name?: string };
  const flags = (node: Node): NonNullable<Node["flags"]> => [...(node.flags ?? []), ...(node.items ?? []).flatMap(flags)];
  const find = (nodes: Node[], name: string): Node[] => nodes.flatMap((node) => [...(node.name === name ? [node] : []), ...find(node.items ?? [], name)]);

  // The regions come in the same order in the schema.
  return flags(find(editor.getGameJson().items as Node[], "World Intel")[IMPORT_REGIONS.indexOf(label)]);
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

    completeRegion(editor, "Grasslands");
    completeRegion(editor, "Junon");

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
      completeRegion(editor, region.label);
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

    completeRegion(editor, "Grasslands");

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
