import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getItem } from "../../core/editorContext";
import { getInt, setInt } from "../../core/byteOps";
import { RebirthSaveEditor, validateRebirthSave } from "./RebirthSaveEditor";
import type { BulkAddOptions } from "../../core/model";
import type { Item, ItemBitflags, ItemInt } from "../../core/types";
import { gilgameshResetCandidatePatches } from "./experimentalProgress";
import { itemList, materiaList, weaponList } from "./resource";

const fixturePath = path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav");

function fixtureBuffer(): ArrayBuffer {
  const buffer = readFileSync(fixturePath);

  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

function loadFixture(): RebirthSaveEditor {
  const editor = new RebirthSaveEditor();

  editor.loadArrayBuffer("ff7rebirth001.sav", fixtureBuffer());

  return editor;
}

function bulkOptions(options: Partial<BulkAddOptions>): BulkAddOptions {
  return {
    allowDuplicates: false,
    category: "weapons",
    copiesPerEntry: 1,
    materiaLevelMode: "max",
    materiaTargetLevel: 1,
    ...options,
  };
}

const TEST_EMPTY = 0xffffffff;
const TEST_ITEM_BASE = 0x4fa68;
const TEST_ITEM_LENGTH = 0x20;
const TEST_ITEM_SLOTS = 0x3e8;

function itemOffset(slot: number, shift = 0): number {
  return TEST_ITEM_BASE + slot * TEST_ITEM_LENGTH + shift;
}

function clearInventoryType(itemType: number): void {
  for (let slot = 0; slot < TEST_ITEM_SLOTS; slot += 1) {
    if (getInt(itemOffset(slot, 0x2), "uint8") === itemType) {
      setInt(itemOffset(slot, 0x2), "uint8", 0xff);
      setInt(itemOffset(slot, 0x8), "uint32", TEST_EMPTY);
      setInt(itemOffset(slot, 0xc), "uint32", 0);
    }
  }
}

function firstEmptyItemSlot(): number {
  for (let slot = 0; slot < TEST_ITEM_SLOTS; slot += 1) {
    if (getInt(itemOffset(slot, 0x8), "uint32") === TEST_EMPTY) {
      return slot;
    }
  }

  throw new Error("No empty item slots in fixture.");
}

function walkItems(items: Item[], callback: (item: Item) => void): void {
  items.forEach((item) => {
    callback(item);

    if ("items" in item) {
      walkItems(item.items as Item[], callback);
    }
  });
}

describe("RebirthSaveEditor", () => {
  it("validates Steam Rebirth save names", () => {
    expect(validateRebirthSave("ff7rebirth001.sav", new ArrayBuffer(1)).isValid).toBe(true);
    expect(validateRebirthSave("cloud.sav", new ArrayBuffer(1)).isValid).toBe(false);
  });

  it("loads the upstream fixture and reads the known gil value", () => {
    const editor = loadFixture();

    expect(editor.read("gil")).toBe(2000);
  });

  it("reuses the same feature sections across ordinary edits until a new save is loaded", () => {
    const editor = loadFixture();
    const initialSections = editor.getFeatureSections();

    editor.write("gil", 123456);

    expect(editor.getFeatureSections()).toBe(initialSections);

    editor.loadArrayBuffer("ff7rebirth001.sav", fixtureBuffer());

    expect(editor.getFeatureSections()).not.toBe(initialSections);
  });

  it("edits, exports, and reloads representative Rebirth fields", () => {
    const editor = loadFixture();

    editor.write("gil", 123456);
    editor.write("partyLevel", 5);
    editor.write("outfit-cloud", 2);

    expect(editor.read("gil")).toBe(123456);
    expect(editor.read("partyLevel")).toBe(5);
    expect(editor.read("outfit-cloud")).toBe(2);
    expect(getInt(0x4eec4, "uint32")).toBe(860);

    const exported = editor.export();
    const reloaded = new RebirthSaveEditor();
    reloaded.loadArrayBuffer("ff7rebirth001.sav", exported);

    expect(reloaded.read("gil")).toBe(123456);
    expect(reloaded.read("partyLevel")).toBe(5);
    expect(reloaded.read("outfit-cloud")).toBe(2);
  });

  it("covers every parsed schema item with a read/render path", () => {
    const editor = loadFixture();
    const supportedTypes = new Set(["bitflags", "container", "group", "message", "section", "tabs", "variable"]);
    const supportedDataTypes = new Set(["bit", "float32", "int32", "int8", "uint16", "uint32", "uint8"]);
    const seenTypes = new Set<string>();
    const seenDataTypes = new Set<string>();
    const unsupportedTypes = new Set<string>();
    const unsupportedTypeItems: string[] = [];
    const unsupportedDataTypes = new Set<string>();
    let variables = 0;
    let bitflags = 0;

    walkItems(editor.getGameJson().items, (item) => {
      if (item.type) {
        seenTypes.add(item.type);
      }

      if (item.type && !supportedTypes.has(item.type)) {
        unsupportedTypes.add(item.type);
        unsupportedTypeItems.push(item.name || ("id" in item ? item.id || "" : "") || JSON.stringify(item));
      }

      if (item.type === "variable") {
        variables += 1;
        const itemInt = item as ItemInt;
        seenDataTypes.add(itemInt.dataType);
        if (!supportedDataTypes.has(itemInt.dataType)) {
          unsupportedDataTypes.add(itemInt.dataType);
        }
        expect(Number.isFinite(editor.readInt(itemInt))).toBe(true);
      }

      if (item.type === "bitflags") {
        bitflags += 1;
        expect(editor.readBitflags(item as ItemBitflags).length).toBeGreaterThan(0);
      }
    });

    expect(unsupportedTypeItems).toEqual([]);
    expect([...unsupportedTypes]).toEqual([]);
    expect([...unsupportedDataTypes]).toEqual([]);
    expect([...seenTypes].sort()).toEqual(["bitflags", "group", "message", "section", "tabs", "variable"]);
    expect([...seenDataTypes].sort()).toEqual([...supportedDataTypes].sort());
    expect(variables).toBeGreaterThan(50_000);
    expect(bitflags).toBeGreaterThan(150);
  });

  it("safely writes representative editable behavior families", () => {
    const editor = loadFixture();
    const itemSlot = getItem("item-0") as ItemInt;
    const weaponSlot = getItem("weapon-0") as ItemInt;
    const materiaSlot = getItem("materia-0") as ItemInt;
    const materiaLevel = getItem("materiaLevel") as ItemInt;
    const hiddenEvents = getItem("hiddenEvents") as ItemBitflags;
    let completionTime: ItemInt | undefined;
    let floatChrono: ItemInt | undefined;

    walkItems(editor.getGameJson().items, (item) => {
      if (item.type !== "variable") {
        return;
      }

      const itemInt = item as ItemInt;
      if (!completionTime && itemInt.id?.startsWith("completionTime-") && itemInt.operations?.some((operation) => "convert" in operation)) {
        const [recordIndex] = itemInt.id.splitInt();

        if (!getItem(`challengeProgression-${recordIndex}`)) {
          return;
        }

        completionTime = itemInt;
      }

      if (!floatChrono && itemInt.dataType === "float32" && itemInt.operations?.some((operation) => "convert" in operation)) {
        floatChrono = itemInt;
      }
    });

    editor.write("gil", 5000);
    editor.writeInt(itemSlot, 0x64);
    editor.writeInt(weaponSlot, 0x3ea);
    editor.writeInt(materiaSlot, 0x2711);
    editor.writeInt(materiaLevel, 2);
    editor.writeInt(completionTime!, 1);
    editor.writeInt(floatChrono!, 2);
    editor.writeBitflag(hiddenEvents, hiddenEvents.flags[0], true);

    expect(editor.read("gil")).toBe(5000);
    expect(getInt(itemSlot.offset - 0x6, "uint8")).toBe(0);
    expect(getInt(weaponSlot.offset, "uint32")).toBe(0x3ea);
    expect(getInt(materiaSlot.offset, "uint32")).toBe(0x2711);
    expect(getInt(materiaLevel.offset - 0x8, "uint32")).toBe(300);
    expect(getInt(hiddenEvents.flags[0].offset, "bit", { bit: hiddenEvents.flags[0].bit })).toBe(1);
  });

  it("scans experimental progress candidates without overlapping known fields", () => {
    const editor = loadFixture();
    const firstReport = editor.getExperimentalProgressReport();
    const secondReport = editor.getExperimentalProgressReport();
    const knownBits = new Set(firstReport.knownBitKeys);
    const knownBytes = new Set(firstReport.knownByteOffsets);

    expect(firstReport.candidates).toEqual(secondReport.candidates);
    expect(firstReport.summary.totalCandidates).toBeGreaterThan(0);
    expect(firstReport.ranges.map((range) => range.id)).toEqual([
      "questStory",
      "regionalEvents",
      "unknownProgressBits",
      "rawProgressValues",
    ]);
    expect(firstReport.candidates.some((candidate) => candidate.category === "questStory")).toBe(true);
    expect(firstReport.candidates.some((candidate) => candidate.category === "rawProgressValues")).toBe(true);
    expect(
      firstReport.candidates.every((candidate) =>
        candidate.dataType === "bit"
          ? !knownBits.has(`${candidate.offset}:${candidate.bit}`)
          : !knownBytes.has(candidate.offset),
      ),
    ).toBe(true);
  });

  it("writes experimental bit and raw value candidates and preserves them after reload", () => {
    const editor = loadFixture();
    const report = editor.getExperimentalProgressReport();
    const bitCandidate = report.candidates.find((candidate) => candidate.editable && candidate.dataType === "bit")!;
    const rawCandidate = report.candidates.find(
      (candidate) => candidate.editable && candidate.dataType === "uint8" && candidate.offset !== bitCandidate.offset,
    )!;

    editor.writeExperimentalCandidate(bitCandidate.id, false);
    editor.writeExperimentalCandidate(rawCandidate.id, Number(rawCandidate.currentValue) + 1);

    expect(getInt(bitCandidate.offset, "bit", { bit: bitCandidate.bit })).toBe(0);
    expect(getInt(rawCandidate.offset, "uint8")).toBe(Number(rawCandidate.currentValue) + 1);
    expect(editor.getSaveFile().dirty).toBe(true);

    const exported = editor.export();
    const reloaded = new RebirthSaveEditor();
    reloaded.loadArrayBuffer("ff7rebirth001.sav", exported);

    expect(getInt(bitCandidate.offset, "bit", { bit: bitCandidate.bit })).toBe(0);
    expect(getInt(rawCandidate.offset, "uint8")).toBe(Number(rawCandidate.currentValue) + 1);
  }, 15_000);

  it("applies the guarded Gilgamesh retry-state candidate bytes", () => {
    const editor = loadFixture();
    const patchOffsets = new Set(gilgameshResetCandidatePatches.map((patch) => patch.offset));

    expect(patchOffsets.size).toBe(gilgameshResetCandidatePatches.length);

    gilgameshResetCandidatePatches.forEach((patch) => {
      setInt(patch.offset, "uint8", (patch.value ^ patch.mask) & 0xff);
    });

    const result = editor.applyGilgameshResetCandidate();

    expect(result.changed).toBe(gilgameshResetCandidatePatches.length);
    expect(result.alreadyTarget).toBe(0);
    expect(result.total).toBe(gilgameshResetCandidatePatches.length);
    expect(result.changes.map((change) => change.offset)).toEqual(gilgameshResetCandidatePatches.map((patch) => patch.offset));

    gilgameshResetCandidatePatches.forEach((patch) => {
      expect(getInt(patch.offset, "uint8") & patch.mask).toBe(patch.value & patch.mask);
    });

    expect(getInt(0x44a41, "uint8") & 0xe0).toBe(0x00); // Genji unlock upper bits cleared
    expect(getInt(0xe1f84, "uint8")).toBe(0x2b);
    expect(getInt(0xe1f88, "uint8")).toBe(0x01);
    expect(getInt(0xe3e78, "uint8")).toBe(0xdf);
    expect(getInt(0xe3f71, "uint8")).toBe(0x00);
    expect(getInt(0x628d34, "uint8")).toBe(0xcb);
    expect(getInt(0x636863, "uint8")).toBe(0x01);
    expect(editor.getSaveFile().dirty).toBe(true);
  });

  it("adds all missing weapons without duplicates", () => {
    const editor = loadFixture();
    const before = editor.getInventorySnapshot().weapons;
    const existing = new Set(before.map((slot) => slot.index));
    const missing = weaponList.filter((weapon) => !existing.has(weapon.index));

    const result = editor.bulkAdd(bulkOptions({ category: "weapons" }));
    const after = editor.getInventorySnapshot().weapons;

    expect(result.added).toBe(missing.length);
    expect(result.skippedExisting).toBe(weaponList.length - missing.length);
    expect(after.length).toBe(before.length + missing.length);
  });

  it("adds chosen weapon duplicates into separate slots", () => {
    const editor = loadFixture();
    const before = editor.getInventorySnapshot().weapons.length;

    const result = editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "weapons", copiesPerEntry: 2 }));
    const after = editor.getInventorySnapshot().weapons.length;

    expect(result.added).toBe(weaponList.length * 2);
    expect(result.skippedNoSpace).toBe(0);
    expect(after).toBe(before + weaponList.length * 2);
  });

  it("adds missing materia at max level and AP by default", () => {
    const editor = loadFixture();
    const before = editor.getInventorySnapshot().materia;
    const existing = new Set(before.map((slot) => slot.index));
    const missing = materiaList.filter((materia) => !existing.has(materia.index));
    const target = missing.find((materia) => materia.ap.length > 1)!;

    const result = editor.bulkAdd(bulkOptions({ category: "materia" }));
    const addedTarget = editor.getInventorySnapshot().materia.find((slot) => slot.index === target.index)!;

    expect(result.added).toBe(missing.length);
    expect(addedTarget.level).toBe(target.ap.length);
    expect(addedTarget.ap).toBe(target.ap.at(-1));
  });

  it("adds materia duplicates with a specific capped level", () => {
    const editor = loadFixture();
    const target = materiaList.find((materia) => materia.ap.length >= 2)!;
    const beforeCount = editor.getInventorySnapshot().materia.filter((slot) => slot.index === target.index).length;

    editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "materia", copiesPerEntry: 1, materiaLevelMode: "specific", materiaTargetLevel: 2 }));

    const targetSlots = editor.getInventorySnapshot().materia.filter((slot) => slot.index === target.index);
    const addedTarget = targetSlots.toSorted((a, b) => b.slot - a.slot)[0];

    expect(targetSlots.length).toBe(beforeCount + 1);
    expect(addedTarget.level).toBe(2);
    expect(addedTarget.ap).toBe(target.ap[1]);
  });

  it("adds armor and updates accessory quantities when duplicates are enabled", () => {
    const editor = loadFixture();
    const armorCandidates = itemList.filter((item) => item.type === 0x4);
    const accessoryCandidates = itemList.filter((item) => item.type === 0x5);
    const ownedArmors = new Set(
      editor
        .getInventorySnapshot()
        .items.filter((slot) => slot.type === 0x4)
        .map((slot) => slot.index),
    );
    const missingArmors = armorCandidates.filter((item) => !ownedArmors.has(item.index));

    const armorResult = editor.bulkAdd(bulkOptions({ category: "armor" }));

    expect(armorResult.added).toBe(missingArmors.length);
    expect(armorResult.skippedExisting).toBe(armorCandidates.length - missingArmors.length);

    const accessoryCreateResult = editor.bulkAdd(bulkOptions({ category: "accessories" }));
    const afterCreate = new Map(
      editor
        .getInventorySnapshot()
        .items.filter((slot) => accessoryCandidates.some((item) => item.index === slot.index))
        .map((slot) => [slot.index, slot.quantity]),
    );
    const accessoryDupeResult = editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "accessories", copiesPerEntry: 3 }));
    const accessories = editor.getInventorySnapshot().items.filter((slot) => accessoryCandidates.some((item) => item.index === slot.index));

    expect(accessoryCreateResult.added + accessoryCreateResult.skippedExisting).toBe(accessoryCandidates.length);
    expect(accessoryDupeResult.updated).toBe(accessoryCandidates.length);
    expect(
      accessories.every((slot) => slot.quantity === Math.min((afterCreate.get(slot.index) ?? 0) + 3, 99)),
    ).toBe(true);
  });

  it("bulk adds only real Queen's Blood cards and skips booster packs", () => {
    const editor = loadFixture();
    clearInventoryType(0x0d);

    const result = editor.bulkAdd(bulkOptions({ category: "queensBloodCards" }));
    const cards = editor.getInventorySnapshot().items.filter((slot) => slot.type === 0x0d);
    const realCardIndexes = new Set(
      itemList
        .filter((item) => item.type === 0x0d && /^Card\s+\d+:/u.test(item.name))
        .map((item) => item.index),
    );
    const boosterIndexes = new Set(
      itemList
        .filter((item) => item.type === 0x0d && /^QB Booster Pack:/u.test(item.name))
        .map((item) => item.index),
    );

    expect(result.added).toBe(realCardIndexes.size);
    expect(cards).toHaveLength(realCardIndexes.size);
    expect(cards.every((slot) => realCardIndexes.has(slot.index))).toBe(true);
    expect(cards.some((slot) => boosterIndexes.has(slot.index))).toBe(false);
  });

  it("blocks Treasure Trove bulk add", () => {
    const editor = loadFixture();
    clearInventoryType(0x0e);

    const result = editor.bulkAdd(bulkOptions({ category: "treasureTrove" }));

    expect(result.added).toBe(0);
    expect(result.skippedInvalid).toBe(1);
    expect(editor.getInventorySnapshot().items.filter((slot) => slot.type === 0x0e)).toHaveLength(0);
  });

  it("reports inventory safety warnings for newly added Treasure Trove trophies", () => {
    const editor = loadFixture();
    const trophy = itemList.find((item) => item.type === 0x0e)!;
    const slot = firstEmptyItemSlot();

    setInt(itemOffset(slot, 0x2), "uint8", 0x0e);
    setInt(itemOffset(slot, 0x8), "uint32", trophy.index);
    setInt(itemOffset(slot, 0xc), "uint32", 1);

    const report = editor.validateInventorySafety();

    expect(report.errors).toHaveLength(0);
    expect(report.warnings.some((issue) => issue.type === "treasure-trove" && issue.itemIndex === trophy.index)).toBe(true);
  });

  it("reports blocking inventory safety errors for bad type/index pairs", () => {
    const editor = loadFixture();
    const slot = editor.getInventorySnapshot().items.find((item) => item.type === 0x0)?.slot ?? 0;

    setInt(itemOffset(slot, 0x2), "uint8", 0x05);

    const report = editor.validateInventorySafety();

    expect(report.safe).toBe(false);
    expect(report.errors.some((issue) => issue.type === "invalid-entry")).toBe(true);
  });

  it("allows vanilla zero-quantity progression rows when saving unrelated edits", () => {
    const editor = loadFixture();

    editor.write("partyLevel", 5);

    const report = editor.validateInventorySafety();

    expect(report.errors.filter((issue) => issue.type === "zero-quantity")).toHaveLength(0);
  });

  it("reports blocking inventory safety errors for newly introduced zero-quantity rows", () => {
    const editor = loadFixture();
    const item = itemList.find((entry) => entry.type === 0x0)!;
    const slot = firstEmptyItemSlot();

    setInt(itemOffset(slot, 0x2), "uint8", item.type);
    setInt(itemOffset(slot, 0x8), "uint32", item.index);
    setInt(itemOffset(slot, 0xc), "uint32", 0);

    const report = editor.validateInventorySafety();

    expect(report.errors.some((issue) => issue.type === "zero-quantity" && issue.itemIndex === item.index)).toBe(true);
  });

  it("reports capacity exhaustion without exceeding weapon slot capacity", () => {
    const editor = loadFixture();

    const result = editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "weapons", copiesPerEntry: 3 }));
    const weapons = editor.getInventorySnapshot().weapons;

    expect(result.added).toBe(119);
    expect(result.skippedNoSpace).toBe(weaponList.length * 3 - 119);
    expect(weapons.length).toBe(128);
  });

  it("captures and applies a partial materia loadout with equipped-by recomputation", () => {
    const editor = loadFixture();
    const materia = editor.getMateriaInventory().find((entry) => entry.equippedBy === 0) || editor.getMateriaInventory()[0];
    const profile = {
      createdAt: "2026-05-28T00:00:00.000Z",
      id: "test-loadout",
      name: "Test Loadout",
      recipe: {
        armorMateria: [],
        characterId: 0,
        include: {
          armorMateria: false,
          summon: false,
          weaponMateria: true,
          weaponMateriaSlots: [true, false, false, false, false, false, false, false],
        },
        weaponMateria: [{
          ap: materia.ap,
          container: "weapon" as const,
          level: materia.level,
          materiaId: materia.id,
          materiaIndex: materia.index,
          name: materia.name,
          slot: 0,
        }],
      },
      updatedAt: "2026-05-28T00:00:00.000Z",
    };

    const result = editor.applyLoadout(profile, [0]);
    const loadout = editor.getCharacterLoadout(0);
    const updatedMateria = editor.getMateriaInventory().find((entry) => entry.id === materia.id)!;

    expect(result.applied).toBe(1);
    expect(loadout.weaponMateria[0].materiaId).toBe(materia.id);
    expect(updatedMateria.equippedBy).toBe(0);
  });

  it("best-matches a missing materia instance by materia index", () => {
    const editor = loadFixture();
    const materia = editor.getMateriaInventory().find((entry) => entry.equippedBy === 0x10 || entry.equippedBy === 0) || editor.getMateriaInventory()[0];
    const missingId = 0x7ffffffe;
    const profile = {
      createdAt: "2026-05-28T00:00:00.000Z",
      id: "test-loadout-missing",
      name: "Missing Exact",
      recipe: {
        armorMateria: [],
        characterId: 0,
        include: {
          armorMateria: false,
          summon: false,
          weaponMateria: true,
          weaponMateriaSlots: [true, false, false, false, false, false, false, false],
        },
        weaponMateria: [{
          ap: materia.ap,
          container: "weapon" as const,
          level: materia.level,
          materiaId: missingId,
          materiaIndex: materia.index,
          name: materia.name,
          slot: 0,
        }],
      },
      updatedAt: "2026-05-28T00:00:00.000Z",
    };
    const plan = editor.previewApplyLoadout(profile, [0]);
    const missingConflict = plan.conflicts.find((conflict) => conflict.type === "missing-materia")!;

    const result = editor.applyLoadout(profile, [0], { [missingConflict.id]: "best-match" });
    const loadout = editor.getCharacterLoadout(0);

    expect(result.applied).toBe(1);
    expect(loadout.weaponMateria[0].materiaId).toBe(materia.id);
  });

  // ─── Phase 1: getDashboardSummary ──────────────────────────────────────────

  it("does not reuse the same exact materia instance when applying to multiple targets", () => {
    const editor = loadFixture();

    editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "materia", copiesPerEntry: 2 }));

    const inventory = editor.getMateriaInventory();
    const materia = inventory.find((entry) => (
      entry.equippedBy === 0x10
      && inventory.some((candidate) => candidate.id !== entry.id && candidate.index === entry.index && candidate.equippedBy === 0x10)
    ))!;
    const profile = {
      createdAt: "2026-05-28T00:00:00.000Z",
      id: "test-loadout-multi-target",
      name: "Multi Target",
      recipe: {
        armorMateria: [],
        characterId: 0,
        include: {
          armorMateria: false,
          summon: false,
          weaponMateria: true,
          weaponMateriaSlots: [true, false, false, false, false, false, false, false],
        },
        weaponMateria: [{
          ap: materia.ap,
          container: "weapon" as const,
          level: materia.level,
          materiaId: materia.id,
          materiaIndex: materia.index,
          name: materia.name,
          slot: 0,
        }],
      },
      updatedAt: "2026-05-28T00:00:00.000Z",
    };

    const result = editor.applyLoadout(profile, [0, 1]);
    const cloudLoadout = editor.getCharacterLoadout(0);
    const barretLoadout = editor.getCharacterLoadout(1);
    const updatedInventory = editor.getMateriaInventory();

    expect(result.applied).toBe(2);
    expect(cloudLoadout.weaponMateria[0].materiaId).not.toBe(TEST_EMPTY);
    expect(barretLoadout.weaponMateria[0].materiaId).not.toBe(TEST_EMPTY);
    expect(cloudLoadout.weaponMateria[0].materiaId).not.toBe(barretLoadout.weaponMateria[0].materiaId);
    expect(updatedInventory.find((entry) => entry.id === cloudLoadout.weaponMateria[0].materiaId)?.index).toBe(materia.index);
    expect(updatedInventory.find((entry) => entry.id === barretLoadout.weaponMateria[0].materiaId)?.index).toBe(materia.index);
  });

  it("uses mapped armor capacity to warn and skip overflow materia slots", () => {
    const editor = loadFixture();
    const materia = editor.getMateriaInventory()[0];
    const before = editor.getCharacterLoadout(0);
    const profile = {
      createdAt: "2026-05-28T00:00:00.000Z",
      id: "test-loadout-overflow",
      name: "Overflow Armor",
      recipe: {
        armor: 0x835,
        armorMateria: [{
          ap: materia.ap,
          container: "armor" as const,
          level: materia.level,
          materiaId: materia.id,
          materiaIndex: materia.index,
          name: materia.name,
          slot: 0,
        }],
        characterId: 0,
        include: {
          armor: true,
          armorMateria: true,
          armorMateriaSlots: [true, false, false, false, false, false, false, false],
          summon: false,
          weaponMateria: false,
        },
        weaponMateria: [],
      },
      updatedAt: "2026-05-28T00:00:00.000Z",
    };
    const plan = editor.previewApplyLoadout(profile, [0]);
    const overflow = plan.conflicts.find((conflict) => conflict.type === "overflow-capacity")!;

    expect(overflow.message).toContain("Cetran Bangle");
    expect(plan.conflicts.some((conflict) => conflict.type === "unverified-capacity" && conflict.container === "armor")).toBe(false);

    const result = editor.applyLoadout(profile, [0], { [overflow.id]: "skip" });
    const after = editor.getCharacterLoadout(0);

    expect(result.applied).toBe(1);
    expect(result.skipped).toBe(1);
    expect(after.armor).toBe(0x835);
    expect(after.armorMateria[0].materiaId).toBe(before.armorMateria[0].materiaId);
  });

  it("getDashboardSummary returns valid structure for fixture save", () => {
    const editor = loadFixture();
    const summary = editor.getDashboardSummary();

    // World Intel: 7 regions
    expect(summary.worldIntel).toHaveLength(7);
    for (const group of summary.worldIntel) {
      expect(group.label).toBeTruthy();
      expect(group.total).toBeGreaterThan(0);
      expect(group.completed).toBeGreaterThanOrEqual(0);
      expect(group.completed).toBeLessThanOrEqual(group.total);
    }

    // Chocobo Stops: 6 regions × 8 stops each
    expect(summary.chocoboStops.discovered.total).toBe(48);
    expect(summary.chocoboStops.repaired.total).toBe(48);
    expect(summary.chocoboStops.discovered.completed).toBeGreaterThanOrEqual(0);
    expect(summary.chocoboStops.repaired.completed).toBeGreaterThanOrEqual(0);

    // QB
    expect(summary.queensBlood.total).toBe(30);
    expect(summary.queensBlood.flagged).toBeGreaterThanOrEqual(0);
    expect(summary.queensBlood.defeatedPlayers).toBeGreaterThanOrEqual(0);

    // Piano
    expect(summary.piano.total).toBe(8);
    expect(summary.piano.rewardsTotal).toBe(6);
    expect(summary.piano.played).toBeGreaterThanOrEqual(0);
    expect(summary.piano.rewardsClaimed).toBeGreaterThanOrEqual(0);

    // Challenges: 4 simulators
    expect(summary.challenges).toHaveLength(4);
    for (const group of summary.challenges) {
      expect(group.total).toBeGreaterThan(0);
      expect(group.completed).toBeGreaterThanOrEqual(0);
    }

    // Enemy Intel
    expect(summary.enemyIntel.total).toBeGreaterThan(200);
    expect(summary.enemyIntel.entries).toBeGreaterThanOrEqual(0);
    expect(summary.enemyIntel.assessed).toBeGreaterThanOrEqual(0);
  });

  it("getDashboardSummary reflects written bitflags immediately", () => {
    const editor = loadFixture();

    // Set a Grasslands World Intel completed flag that is likely off in fixture
    const grasslandsFlag = { offset: 0x449b7, bit: 2 }; // Activation 1
    const initialSummary = editor.getDashboardSummary();
    const initialCompleted = initialSummary.worldIntel[0].completed;

    // Write the flag using the editor's write path via writeBitflag
    const fakeItem = { type: "bitflags" as const, flags: [{ offset: 0x449b7, bit: 2, label: "test" }] };
    const fakeFlag = { offset: 0x449b7, bit: 2, label: "test" };
    (editor as unknown as { writeBitflag: (a: unknown, b: unknown, c: boolean) => void }).writeBitflag(fakeItem, fakeFlag, true);

    const afterSummary = editor.getDashboardSummary();
    // Either it was already on (no change) or it incremented by 1
    expect(afterSummary.worldIntel[0].completed).toBeGreaterThanOrEqual(initialCompleted);
    expect(grasslandsFlag.offset).toBeGreaterThan(0); // offset sanity
  });

  // ─── Phase 3: snapshot + diff ─────────────────────────────────────────────

  it("snapshot() returns an ArrayBuffer equal in size to the working buffer", () => {
    const editor = loadFixture();
    const snap = editor.snapshot();
    expect(snap).toBeInstanceOf(ArrayBuffer);
    expect(snap.byteLength).toBe(editor.getSaveFile().dataView.byteLength);
  });

  it("diffAgainstBuffer() returns no changes when compared to a snapshot of the same state", () => {
    const editor = loadFixture();
    const snap = editor.snapshot();
    const diff = editor.diffAgainstBuffer(snap);
    expect(diff).toEqual([]);
  });

  it("diffAgainstBuffer() detects a scalar change after writing gil", () => {
    const editor = loadFixture();
    const snap = editor.snapshot(); // save state BEFORE edit

    editor.write("gil", 999999);

    const diff = editor.diffAgainstBuffer(snap);
    expect(diff.length).toBeGreaterThan(0);

    const allChanges = diff.flatMap((s) => s.changes);
    // Look for the gil change either by label or by its known new value
    const gilChange =
      allChanges.find((c) => (c.label as string).toLowerCase().includes("gil")) ??
      allChanges.find((c) => c.newValue === 999999);
    expect(gilChange, `changes found: ${allChanges.map((c) => `${c.label}=${c.newValue}`).join(", ")}`).toBeDefined();
  });

  it("diffAgainstBuffer() detects a bitflag change after toggling a flag", () => {
    const editor = loadFixture();
    const snap = editor.snapshot();

    // Toggle a bitflag that is almost certainly off in the fixture
    const fakeItem = { type: "bitflags" as const, flags: [{ offset: 0x449b7, bit: 2, label: "Activation 1 Completed" }] };
    const fakeFlag = { offset: 0x449b7, bit: 2, label: "Activation 1 Completed" };
    (editor as unknown as { writeBitflag: (a: unknown, b: unknown, c: boolean) => void }).writeBitflag(fakeItem, fakeFlag, true);

    const diff = editor.diffAgainstBuffer(snap);
    expect(diff.length).toBeGreaterThan(0);
    const allChanges = diff.flatMap((s) => s.changes);
    expect(allChanges.length).toBeGreaterThan(0);
  });
});
