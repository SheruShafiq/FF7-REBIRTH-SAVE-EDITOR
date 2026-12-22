import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getInt, setInt } from "../../core/byteOps";
import type { MateriaLoadoutProfile } from "../../core/model";
import { EQUIPPED_GEAR_DELETE_MESSAGE, EquippedGearDeleteError } from "./bulkInventory";
import {
  QUEENS_BLOOD_DEFEATED_OFFSET,
  getTransferableSectionMasks,
  queensBloodPlayerFlags,
  transferableSections,
} from "./dashboardDefinitions";
import { GILGAMESH_REWARD_ITEM_GUARD, GILGAMESH_REWARD_MATERIA_GUARD } from "./experimentalProgress";
import {
  GILGAMESH_OUT_OF_RANGE_MESSAGE,
  GILGAMESH_UNKNOWN_PHASE_MESSAGE,
  applyGilgameshPhaseRevert,
  detectGilgameshPhase,
} from "./gilgameshPhases";
import {
  RebirthSaveEditor,
  SAVE_VALIDATION_MESSAGES,
  SECTION_IMPORT_SIZE_MISMATCH_MESSAGE,
  validateRebirthSave,
} from "./RebirthSaveEditor";
import { itemList } from "./resource";
import {
  CHARACTER_ACCESSORY_OFFSET,
  CHARACTER_ARMOR_OFFSET,
  CHARACTER_SUMMON_OFFSET,
  CHARACTER_WEAPON_OFFSET,
  EMPTY_SLOT,
  GIL_ITEM_INDEX,
  ITEM_SLOTS,
  MATERIA_SLOTS,
  REBIRTH_SAVE_SIZE,
  WEAPON_SLOTS,
  characterOffset,
  itemSlotOffset,
  materiaDataOffset,
  weaponDataOffset,
} from "./saveLayout";

const fixturePath = path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav");
let cachedFixture: ArrayBuffer | undefined;

function fixtureBuffer(): ArrayBuffer {
  if (!cachedFixture) {
    const buffer = readFileSync(fixturePath);
    cachedFixture = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  }

  return cachedFixture.slice(0);
}

function loadEditor(buffer = fixtureBuffer(), filename = "ff7rebirth001.sav"): RebirthSaveEditor {
  const editor = new RebirthSaveEditor();
  editor.loadArrayBuffer(filename, buffer);
  return editor;
}

function u32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function findGilSlot(view: DataView): number {
  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    if (u32(view, itemSlotOffset(slot) + 0x8) === GIL_ITEM_INDEX) return slot;
  }
  throw new Error("Fixture has no gil row.");
}

function findEmptyItemSlot(view: DataView, except = -1): number {
  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    if (slot !== except && u32(view, itemSlotOffset(slot) + 0x8) === EMPTY_SLOT) return slot;
  }
  throw new Error("Fixture has no empty item row.");
}

function findWeaponSlotById(view: DataView, id: number): number {
  for (let slot = 0; slot < WEAPON_SLOTS; slot += 1) {
    if (u32(view, weaponDataOffset(slot)) === id && u32(view, weaponDataOffset(slot) + 0x4) !== EMPTY_SLOT) return slot;
  }
  return -1;
}

function findItemSlotById(view: DataView, id: number): number {
  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    if (u32(view, itemSlotOffset(slot) + 0x4) === id && u32(view, itemSlotOffset(slot) + 0x8) !== EMPTY_SLOT) return slot;
  }
  return -1;
}

function findMateriaSlotById(view: DataView, id: number): number {
  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    if (u32(view, materiaDataOffset(slot)) === id && u32(view, materiaDataOffset(slot) + 0x4) !== EMPTY_SLOT) return slot;
  }
  return -1;
}

function bytesEqual(a: ArrayBuffer, b: ArrayBuffer): boolean {
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);

  if (left.length !== right.length) return false;

  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return false;
  }

  return true;
}

function gearProfile(recipe: Partial<MateriaLoadoutProfile["recipe"]>): MateriaLoadoutProfile {
  return {
    createdAt: "2026-10-12T00:00:00.000Z",
    id: "gear-test",
    name: "Gear Test",
    recipe: {
      armorMateria: [],
      characterId: 0,
      include: { armorMateria: false, summon: false, weaponMateria: false },
      weaponMateria: [],
      ...recipe,
    },
    updatedAt: "2026-10-12T00:00:00.000Z",
  };
}

describe("save validation", () => {
  it("accepts the real fixture", () => {
    expect(validateRebirthSave("ff7rebirth001.sav", fixtureBuffer())).toEqual({ isValid: true });
  });

  it("keeps the filename message", () => {
    expect(validateRebirthSave("cloud.sav", fixtureBuffer()).message).toBe(SAVE_VALIDATION_MESSAGES.invalidFilename);
  });

  it("rejects empty, truncated, oversized, and wrong-header files", () => {
    const full = fixtureBuffer();
    const oversized = new Uint8Array(REBIRTH_SAVE_SIZE + 1);
    oversized.set(new Uint8Array(full));
    const wrongHeader = full.slice(0);
    new Uint8Array(wrongHeader)[4] = 0x31;

    expect(validateRebirthSave("ff7rebirth001.sav", new ArrayBuffer(0))).toMatchObject({ code: "empty", isValid: false, message: SAVE_VALIDATION_MESSAGES.empty });
    expect(validateRebirthSave("ff7rebirth001.sav", full.slice(0, REBIRTH_SAVE_SIZE - 1))).toMatchObject({ code: "truncated", message: SAVE_VALIDATION_MESSAGES.truncated });
    expect(validateRebirthSave("ff7rebirth001.sav", new ArrayBuffer(1))).toMatchObject({ code: "truncated", isValid: false });
    expect(validateRebirthSave("ff7rebirth001.sav", oversized.buffer)).toMatchObject({ code: "oversized", message: SAVE_VALIDATION_MESSAGES.oversized });
    expect(validateRebirthSave("ff7rebirth001.sav", wrongHeader)).toMatchObject({ code: "invalidHeader", message: SAVE_VALIDATION_MESSAGES.invalidHeader });
  });

  it("does not load a truncated save into the editor", () => {
    const editor = new RebirthSaveEditor();
    const loaded = editor.loadArrayBuffer("ff7rebirth001.sav", fixtureBuffer().slice(0, 1024));

    expect(loaded.validation.isValid).toBe(false);
    expect(() => editor.getGameJson()).toThrow("No valid FF7 Rebirth save is loaded.");
  });
});

describe("transactional writes", () => {
  it("restores the buffer and dirty flag when a multi-step write throws part-way", () => {
    const editor = loadEditor();
    const before = editor.snapshot();

    expect(() => editor.transaction(() => {
      editor.write("gil", 4242);
      editor.setEnemyIntelState(0, "assessed");
      // Out-of-bounds write: a programming error that must fail loudly.
      editor.writeInt({ offset: REBIRTH_SAVE_SIZE, type: "variable", dataType: "uint8" }, 1);
    })).toThrow(RangeError);

    expect(bytesEqual(editor.snapshot(), before)).toBe(true);
    expect(editor.getSaveFile().dirty).toBe(false);
    expect(editor.read("gil")).toBe(2000);
  });

  it("rolls back a preset-style batch of flag writes that fails mid-way", () => {
    const editor = loadEditor();
    const before = editor.snapshot();
    const item = { type: "bitflags" as const, flags: [{ offset: 0x449b7, bit: 2, label: "" }, { offset: REBIRTH_SAVE_SIZE + 5, bit: 0, label: "" }] };

    expect(() => editor.transaction(() => {
      for (const flag of item.flags) editor.writeBitflag(item, flag, true);
    })).toThrow(RangeError);

    expect(bytesEqual(editor.snapshot(), before)).toBe(true);
    expect(editor.getSaveFile().dirty).toBe(false);
  });

  it("rejects out-of-bounds single-field writes before mutating", () => {
    const editor = loadEditor();
    const before = editor.snapshot();

    expect(() => editor.writeInt({ offset: REBIRTH_SAVE_SIZE - 2, type: "variable", dataType: "uint32" }, 1)).toThrow(RangeError);
    expect(bytesEqual(editor.snapshot(), before)).toBe(true);
  });

  it("keeps successful transactions applied", () => {
    const editor = loadEditor();

    editor.transaction(() => editor.write("gil", 77));

    expect(editor.read("gil")).toBe(77);
    expect(editor.getSaveFile().dirty).toBe(true);
  });
});

describe("module-level state across loads and clones", () => {
  it("reads gil correctly after loading a second save where gil moved", () => {
    const first = fixtureBuffer();
    const firstView = new DataView(first);
    const gilSlot = findGilSlot(firstView);
    const second = first.slice(0);
    const secondView = new DataView(second);
    const newSlot = findEmptyItemSlot(secondView);

    // Move the gil row to a different slot with a different amount.
    new Uint8Array(second).copyWithin(itemSlotOffset(newSlot) + 0x2, itemSlotOffset(gilSlot) + 0x2, itemSlotOffset(gilSlot) + 0x20);
    secondView.setUint32(itemSlotOffset(newSlot) + 0xc, 31337, true);
    secondView.setUint32(itemSlotOffset(gilSlot) + 0x8, EMPTY_SLOT, true);
    secondView.setUint32(itemSlotOffset(gilSlot) + 0xc, 0, true);
    secondView.setUint8(itemSlotOffset(gilSlot) + 0x2, 0xff);
    expect(newSlot).not.toBe(gilSlot);

    const editor = loadEditor(first);
    expect(editor.read("gil")).toBe(2000);

    editor.loadArrayBuffer("ff7rebirth002.sav", second);
    expect(editor.read("gil")).toBe(31337);

    editor.write("gil", 99);
    expect(new DataView(editor.snapshot()).getUint32(itemSlotOffset(newSlot) + 0xc, true)).toBe(99);
  });

  it("drops the gil cache when the gil row is deleted", () => {
    const editor = loadEditor();
    const gilSlot = findGilSlot(editor.getSaveFile().dataView);

    expect(editor.read("gil")).toBe(2000);
    editor.deleteInventoryEntry({ kind: "generic", slot: gilSlot });
    expect(editor.read("gil")).toBe(0);

    // Re-create gil in a different row: reads must follow it, not the old slot.
    const newSlot = findEmptyItemSlot(editor.getSaveFile().dataView, gilSlot);
    setInt(itemSlotOffset(newSlot) + 0x8, "uint32", GIL_ITEM_INDEX);
    setInt(itemSlotOffset(newSlot) + 0xc, "uint32", 500);
    expect(editor.read("gil")).toBe(500);
  });

  it("keeps a clone independent from the original editor", () => {
    const original = loadEditor();
    const copy = original.clone();

    // Module-level reads still target the original right after cloning.
    expect(getInt(itemSlotOffset(findGilSlot(original.getSaveFile().dataView)) + 0xc, "uint32")).toBe(2000);

    copy.write("gil", 111);
    expect(copy.read("gil")).toBe(111);
    expect(original.read("gil")).toBe(2000);

    original.write("gil", 222);
    expect(original.read("gil")).toBe(222);
    expect(copy.read("gil")).toBe(111);
    expect(original.getSaveFile().dataView.buffer).not.toBe(copy.getSaveFile().dataView.buffer);
  });

  it("restoreSnapshot restores working bytes, original baseline, and dirty flag", () => {
    const editor = loadEditor();
    const originalBytes = editor.getSaveFile().originalBytes;
    const originalGil = Number(editor.read("gil"));

    editor.write("gil", originalGil + 500);
    const editedBytes = editor.export({ markClean: false });

    // Simulate loading something else, then rolling back via restoreSnapshot.
    editor.loadArrayBuffer("ff7rebirth002.sav", fixtureBuffer());
    expect(editor.getSaveFile().dirty).toBe(false);

    const restored = editor.restoreSnapshot("ff7rebirth001.sav", editedBytes, originalBytes, true);

    expect(restored.filename).toBe("ff7rebirth001.sav");
    expect(restored.dirty).toBe(true);
    expect(editor.read("gil")).toBe(originalGil + 500);
    expect(bytesEqual(restored.originalBytes, originalBytes)).toBe(true);
    const diff = editor.diffAgainstBuffer(restored.originalBytes);
    const gilDiff = diff.flatMap((section) => section.changes).find((change) => change.itemId === "gil");
    expect(gilDiff).toEqual(expect.objectContaining({ newValue: originalGil + 500, oldValue: originalGil }));
  });

  it("refreshes equippableWeaponNames on weapon slot edits and resets summon/equippedBy on materia clear", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;

    // Find an empty weapon slot and write a weapon through the schema write path.
    let emptyWeaponSlot = -1;
    for (let slot = 0; slot < WEAPON_SLOTS; slot += 1) {
      if (u32(view, weaponDataOffset(slot) + 0x4) === EMPTY_SLOT) {
        emptyWeaponSlot = slot;
        break;
      }
    }
    expect(emptyWeaponSlot).toBeGreaterThanOrEqual(0);
    editor.setWeaponSlot(emptyWeaponSlot, 0x3ea); // Sleek Saber
    const newWeaponId = u32(view, weaponDataOffset(emptyWeaponSlot));
    const equippableWeapons = editor.getGameJson().resources?.equippableWeaponNames as Record<number, string>;
    expect(equippableWeapons[newWeaponId]).toBe("Sleek Saber");

    // Clear Cloud's summon materia slot through schema materia-N write and confirm equippedBy + summons resource update.
    const summonId = u32(view, characterOffset(0, CHARACTER_SUMMON_OFFSET));
    const summonSlot = findMateriaSlotById(view, summonId);
    expect(summonSlot).toBeGreaterThanOrEqual(0);
    editor.write(`materia-${summonSlot}`, EMPTY_SLOT);
    expect(view.getUint8(materiaDataOffset(summonSlot) + 0x11)).toBe(0x10);
    const summons = editor.getGameJson().resources?.summons as Record<number, string>;
    expect(summons[summonId]).toBeUndefined();
  });
});

describe("section import", () => {
  const grasslands = transferableSections.find((section) => section.id === "world-intel-grasslands")!;
  const chocobo = transferableSections.find((section) => section.id === "chocobo-stops")!;
  const shared = 0x449bb;

  function sourceWithByte(offset: number, value: number): ArrayBuffer {
    const buffer = fixtureBuffer();
    new DataView(buffer).setUint8(offset, value);
    return buffer;
  }

  it("copies only World Intel bits from a byte shared with Chocobo Stops", () => {
    const editor = loadEditor(sourceWithByte(shared, 0x00));

    editor.importSection(sourceWithByte(shared, 0xff), grasslands);

    expect(editor.getSaveFile().dataView.getUint8(shared)).toBe(0x01);
  });

  it("copies only Chocobo Stop bits from the shared byte (legacy byteRanges call)", () => {
    const editor = loadEditor(sourceWithByte(shared, 0x00));

    editor.importSection(sourceWithByte(shared, 0xff), chocobo.byteRanges);

    expect(editor.getSaveFile().dataView.getUint8(shared)).toBe(0xfe);
  });

  it("never lets one section clear another section's bits", () => {
    const editor = loadEditor(sourceWithByte(shared, 0xff));

    editor.importSection(sourceWithByte(shared, 0x00), grasslands);

    expect(editor.getSaveFile().dataView.getUint8(shared)).toBe(0xfe);
  });

  it("gives every shared byte disjoint, non-empty masks", () => {
    const owners = new Map<number, number[]>();

    for (const section of transferableSections) {
      for (const [offset, mask] of getTransferableSectionMasks(section)) {
        owners.set(offset, [...(owners.get(offset) ?? []), mask]);
      }
    }

    for (const [offset, masks] of owners) {
      if (masks.length < 2) continue;
      const union = masks.reduce((all, mask) => {
        expect(all & mask, `overlapping masks at 0x${offset.toString(16)}`).toBe(0);
        return all | mask;
      }, 0);
      expect(union, `no section owns any bit at 0x${offset.toString(16)}`).toBeGreaterThan(0);
    }
  });

  it("rejects mismatched sources and malformed ranges without writing", () => {
    const editor = loadEditor();
    const before = editor.snapshot();
    const badHeader = fixtureBuffer();
    new Uint8Array(badHeader)[0] = 0x7f;

    expect(() => editor.importSection(fixtureBuffer().slice(0, 4096), grasslands)).toThrow(SECTION_IMPORT_SIZE_MISMATCH_MESSAGE);
    expect(() => editor.importSection(badHeader, grasslands)).toThrow(SAVE_VALIDATION_MESSAGES.invalidHeader);
    expect(() => editor.importSection(fixtureBuffer(), [{ start: 0x20, end: 0x10 }])).toThrow(RangeError);
    expect(() => editor.importSection(fixtureBuffer(), [{ start: -4, end: 0x10 }])).toThrow(RangeError);
    expect(() => editor.importSection(fixtureBuffer(), [{ start: REBIRTH_SAVE_SIZE - 1, end: REBIRTH_SAVE_SIZE + 1 }])).toThrow(RangeError);
    expect(bytesEqual(editor.snapshot(), before)).toBe(true);
    expect(editor.getSaveFile().dirty).toBe(false);
  });
});

describe("inventory deletes and equipment references", () => {
  it("refuses to delete an equipped weapon, armor, or accessory", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    const before = editor.snapshot();
    const weaponSlot = findWeaponSlotById(view, u32(view, characterOffset(0, CHARACTER_WEAPON_OFFSET)));
    const armorSlot = findItemSlotById(view, u32(view, characterOffset(0, CHARACTER_ARMOR_OFFSET)));
    const accessorySlot = findItemSlotById(view, u32(view, characterOffset(0, CHARACTER_ACCESSORY_OFFSET)));

    expect(weaponSlot).toBeGreaterThanOrEqual(0);
    expect(armorSlot).toBeGreaterThanOrEqual(0);
    expect(accessorySlot).toBeGreaterThanOrEqual(0);

    expect(() => editor.deleteInventoryEntry({ kind: "weapon", slot: weaponSlot })).toThrow(EQUIPPED_GEAR_DELETE_MESSAGE);
    expect(() => editor.deleteInventoryEntry({ kind: "generic", slot: armorSlot })).toThrow(EquippedGearDeleteError);
    try {
      editor.deleteInventoryEntry({ kind: "generic", slot: accessorySlot });
      throw new Error("expected a refusal");
    } catch (error) {
      expect(error).toBeInstanceOf(EquippedGearDeleteError);
      expect((error as EquippedGearDeleteError).characterIds).toContain(0);
    }

    expect(bytesEqual(editor.snapshot(), before)).toBe(true);
    expect(editor.getSaveFile().dirty).toBe(false);
  });

  it("still deletes unequipped armor", () => {
    const editor = loadEditor();
    // Copper Bracer is not in the fixture, so this creates a new, unequipped row.
    const added = editor.addInventoryEntry({ index: 0x7d4, kind: "generic" });

    expect(added.added).toBe(1);
    expect(editor.deleteInventoryEntry({ kind: "generic", slot: added.slot! }).deleted).toBe(1);
  });

  it("clears the summon slot reference when its materia is deleted", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    const summonId = u32(view, characterOffset(0, CHARACTER_SUMMON_OFFSET));
    const slot = findMateriaSlotById(view, summonId);

    expect(summonId).not.toBe(EMPTY_SLOT);
    expect(slot).toBeGreaterThanOrEqual(0);

    editor.deleteInventoryEntry({ kind: "materia", slot });

    expect(u32(view, characterOffset(0, CHARACTER_SUMMON_OFFSET))).toBe(EMPTY_SLOT);
    expect(editor.validateInventorySafety().errors.filter((issue) => issue.type === "dangling-equipment")).toEqual([]);
  });

  it("flags new dangling equipment references before export", () => {
    const editor = loadEditor();

    expect(editor.validateInventorySafety().errors).toEqual([]);

    setInt(characterOffset(1, CHARACTER_WEAPON_OFFSET), "uint32", 0x7ffffff0);
    setInt(characterOffset(2, 0xf4), "uint32", 0x7ffffff1);

    const errors = editor.validateInventorySafety().errors.filter((issue) => issue.type === "dangling-equipment");

    expect(errors).toHaveLength(2);
    expect(errors[0].message).toContain("weapon");
    expect(errors[1].message).toContain("weapon materia slot 1");
  });

  it("does not mark Queen's Blood opponents defeated when a card is added", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    const flagBytes = queensBloodPlayerFlags.map((flag) => view.getUint8(flag.offset));
    const counter = u32(view, QUEENS_BLOOD_DEFEATED_OFFSET);

    const result = editor.addInventoryEntry({ index: 0x5687, kind: "generic" });

    expect(result.added + result.updated).toBe(1);
    expect(queensBloodPlayerFlags.map((flag) => view.getUint8(flag.offset))).toEqual(flagBytes);
    expect(u32(view, QUEENS_BLOOD_DEFEATED_OFFSET)).toBe(counter);
  });
});

describe("loadout gear validation", () => {
  it("skips gear ids that are missing or belong to another character", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    const cloudWeapon = u32(view, characterOffset(0, CHARACTER_WEAPON_OFFSET));
    const barretWeapon = u32(view, characterOffset(1, CHARACTER_WEAPON_OFFSET));
    const missing = gearProfile({ include: { weapon: true, armorMateria: false, summon: false, weaponMateria: false }, weapon: 0x7ffffff0 });
    const wrongCharacter = gearProfile({ include: { weapon: true, armorMateria: false, summon: false, weaponMateria: false }, weapon: cloudWeapon });

    const plan = editor.previewApplyLoadout(missing, [1]);
    expect(plan.gearConflicts).toEqual([expect.objectContaining({ characterId: 1, field: "weapon", reason: "missing" })]);

    const missingResult = editor.applyLoadout(missing, [1]);
    expect(missingResult.applied).toBe(0);
    expect(missingResult.skipped).toBe(1);
    expect(u32(view, characterOffset(1, CHARACTER_WEAPON_OFFSET))).toBe(barretWeapon);

    const wrongResult = editor.applyLoadout(wrongCharacter, [1]);
    expect(wrongResult.gearConflicts).toEqual([expect.objectContaining({ field: "weapon", reason: "wrong-character" })]);
    expect(u32(view, characterOffset(1, CHARACTER_WEAPON_OFFSET))).toBe(barretWeapon);
  });

  it("never equips the same armor instance on two characters", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    const added = editor.addInventoryEntry({ index: 0x7d4, kind: "generic" });
    const armorId = u32(view, itemSlotOffset(added.slot!) + 0x4);
    const barretArmor = u32(view, characterOffset(1, CHARACTER_ARMOR_OFFSET));
    const profile = gearProfile({ armor: armorId, include: { armor: true, armorMateria: false, summon: false, weaponMateria: false } });

    const plan = editor.previewApplyLoadout(profile, [0, 1]);
    expect(plan.gearConflicts).toEqual([expect.objectContaining({ characterId: 1, currentOwner: 0, field: "armor", reason: "in-use" })]);

    const result = editor.applyLoadout(profile, [0, 1]);

    expect(result.applied).toBe(1);
    expect(u32(view, characterOffset(0, CHARACTER_ARMOR_OFFSET))).toBe(armorId);
    expect(u32(view, characterOffset(1, CHARACTER_ARMOR_OFFSET))).toBe(barretArmor);
  });

  it("re-applying a character's own gear is not a conflict", () => {
    const editor = loadEditor();
    const recipe = editor.getCharacterLoadout(0);
    const profile = gearProfile({
      ...recipe,
      include: { accessory: true, armor: true, armorMateria: false, summon: true, weapon: true, weaponMateria: false },
    });

    expect(editor.previewApplyLoadout(profile, [0]).gearConflicts).toEqual([]);
    expect(editor.applyLoadout(profile, [0]).applied).toBe(4);
  });

  it("preserves summon materia equippedBy bytes when applying a loadout", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    const cloudSummonId = u32(view, characterOffset(0, CHARACTER_SUMMON_OFFSET));
    const aerithSummonId = u32(view, characterOffset(3, CHARACTER_SUMMON_OFFSET));
    const redSummonId = u32(view, characterOffset(4, CHARACTER_SUMMON_OFFSET));

    // Apply a loadout that does not touch summons at all; every summon's equippedBy must stay intact.
    const untouched = gearProfile({
      include: { accessory: false, armor: false, armorMateria: false, summon: false, weapon: false, weaponMateria: false },
    });
    editor.applyLoadout(untouched, [0]);

    const afterUntouched = new Map(editor.getMateriaInventory().map((m) => [m.id, m.equippedBy]));
    expect(afterUntouched.get(cloudSummonId)).toBe(0);
    expect(afterUntouched.get(aerithSummonId)).toBe(3);
    expect(afterUntouched.get(redSummonId)).toBe(4);

    // Unequipping Cloud's summon clears its equippedBy back to 0x10 while keeping others intact.
    const unequipSummon = gearProfile({
      include: { accessory: false, armor: false, armorMateria: false, summon: true, weapon: false, weaponMateria: false },
      summon: EMPTY_SLOT,
    });
    editor.applyLoadout(unequipSummon, [0]);

    const afterUnequip = new Map(editor.getMateriaInventory().map((m) => [m.id, m.equippedBy]));
    expect(afterUnequip.get(cloudSummonId)).toBe(0x10);
    expect(afterUnequip.get(aerithSummonId)).toBe(3);
    expect(afterUnequip.get(redSummonId)).toBe(4);
  });

  it("allows stacked armor/accessory sharing up to row quantity and blocks beyond stock", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    // Add a stack of 2 Copper Bracers (0x7d4).
    const added = editor.addInventoryEntry({ index: 0x7d4, kind: "generic", quantity: 2 });
    const armorId = u32(view, itemSlotOffset(added.slot!) + 0x4);
    const tifaBefore = u32(view, characterOffset(2, CHARACTER_ARMOR_OFFSET));
    const profile = gearProfile({
      armor: armorId,
      armorIndex: 0x7d4,
      include: { armor: true, armorMateria: false, summon: false, weaponMateria: false },
    });

    const plan = editor.previewApplyLoadout(profile, [0, 1, 2]);
    expect(plan.gearConflicts).toEqual([
      expect.objectContaining({ characterId: 2, field: "armor", itemName: "Copper Bracer", reason: "out-of-stock" }),
    ]);

    const result = editor.applyLoadout(profile, [0, 1, 2]);
    expect(result.applied).toBe(2);
    expect(result.skipped).toBe(1);
    expect(u32(view, characterOffset(0, CHARACTER_ARMOR_OFFSET))).toBe(armorId);
    expect(u32(view, characterOffset(1, CHARACTER_ARMOR_OFFSET))).toBe(armorId);
    expect(u32(view, characterOffset(2, CHARACTER_ARMOR_OFFSET))).toBe(tifaBefore);
  });

  it("never duplicates a qty-1 item when the current wearer appears later in targets", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    const added = editor.addInventoryEntry({ index: 0x7d4, kind: "generic", quantity: 1 });
    const armorId = u32(view, itemSlotOffset(added.slot!) + 0x4);
    const cloudBefore = u32(view, characterOffset(0, CHARACTER_ARMOR_OFFSET));

    // Give Tifa (id 2) the single Copper Bracer first.
    setInt(characterOffset(2, CHARACTER_ARMOR_OFFSET), "uint32", armorId);

    // Apply that Copper Bracer to [Cloud (0), Tifa (2)] — Cloud must NOT steal or duplicate it.
    const profile = gearProfile({
      armor: armorId,
      armorIndex: 0x7d4,
      include: { armor: true, armorMateria: false, summon: false, weaponMateria: false },
    });

    const plan = editor.previewApplyLoadout(profile, [0, 2]);
    expect(plan.gearConflicts).toEqual([
      expect.objectContaining({ characterId: 0, currentOwner: 2, field: "armor", itemName: "Copper Bracer", reason: "in-use" }),
    ]);

    editor.applyLoadout(profile, [0, 2]);
    expect(u32(view, characterOffset(0, CHARACTER_ARMOR_OFFSET))).toBe(cloudBefore);
    expect(u32(view, characterOffset(2, CHARACTER_ARMOR_OFFSET))).toBe(armorId);
  });

  it("transfers armor, accessory, weapon, and summon cross-save using stable type indices", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    const ownedAccessoryIndexes = new Set(
      editor.getInventorySnapshot().items.filter((item) => item.type === 0x5).map((item) => item.index),
    );
    const accessoryIndex = itemList.find((item) => item.type === 0x5 && !ownedAccessoryIndexes.has(item.index))!.index;
    const addedArmor = editor.addInventoryEntry({ index: 0x7d4, kind: "generic", quantity: 1 });
    const addedAccessory = editor.addInventoryEntry({ index: accessoryIndex, kind: "generic", quantity: 1 });
    const armorId = u32(view, itemSlotOffset(addedArmor.slot!) + 0x4);
    const accessoryId = u32(view, itemSlotOffset(addedAccessory.slot!) + 0x4);
    const cloudWeaponId = u32(view, characterOffset(0, CHARACTER_WEAPON_OFFSET));
    const cloudSummonId = u32(view, characterOffset(0, CHARACTER_SUMMON_OFFSET));

    // Pretend the profile came from another save with totally different instance IDs,
    // but matching stable type indices.
    const crossSave = gearProfile({
      accessory: 0x7ffffff1,
      accessoryIndex,
      armor: 0x7ffffff2,
      armorIndex: 0x7d4,
      include: { accessory: true, armor: true, armorMateria: false, summon: true, weapon: true, weaponMateria: false },
      summon: 0x7ffffff3,
      summonIndex: 0x36b1, // Ifrit (already on Cloud in fixture)
      weapon: 0x7ffffff4,
      weaponIndex: 0x3e9, // Buster Sword
    });

    const plan = editor.previewApplyLoadout(crossSave, [0]);
    expect(plan.gearConflicts).toEqual([]);

    const result = editor.applyLoadout(crossSave, [0]);
    expect(result.applied).toBe(4);
    expect(u32(view, characterOffset(0, CHARACTER_ARMOR_OFFSET))).toBe(armorId);
    expect(u32(view, characterOffset(0, CHARACTER_ACCESSORY_OFFSET))).toBe(accessoryId);
    expect(u32(view, characterOffset(0, CHARACTER_WEAPON_OFFSET))).toBe(cloudWeaponId);
    expect(u32(view, characterOffset(0, CHARACTER_SUMMON_OFFSET))).toBe(cloudSummonId);
  });

  it("checks materia capacity against the character's actual remaining armor when recipe armor is skipped", () => {
    const editor = loadEditor();
    const materia = editor.getMateriaInventory().find((entry) => entry.equippedBy === 0x10) ?? editor.getMateriaInventory()[0];
    // Cloud wears Metal Bracer (1 slot: slot 0 only). The recipe asks for an 8-slot Cetran Bracer
    // that is NOT in this save, plus armor materia in slot 3 (index 3). Because the armor swap will
    // be skipped, Cloud keeps Metal Bracer (1 slot) and slot 3 must trigger overflow-capacity.
    const profile = gearProfile({
      armor: 0x7ffffff9,
      armorIndex: 0x837, // Cetran Bracer (8 slots, missing from fixture)
      armorMateria: [{
        ap: materia.ap,
        container: "armor",
        level: materia.level,
        materiaId: materia.id,
        materiaIndex: materia.index,
        name: materia.name,
        slot: 3,
      }],
      include: { armor: true, armorMateria: true, armorMateriaSlots: [false, false, false, true, false, false, false, false], summon: false, weaponMateria: false },
    });

    const plan = editor.previewApplyLoadout(profile, [0]);
    expect(plan.gearConflicts).toEqual([expect.objectContaining({ field: "armor", reason: "missing" })]);
    const overflow = plan.conflicts.find((conflict) => conflict.type === "overflow-capacity");
    expect(overflow).toBeDefined();
    expect(overflow!.message).toContain("Metal Bracer");

    const beforeSlot3 = editor.getCharacterLoadout(0).armorMateria[3].materiaId;
    editor.applyLoadout(profile, [0], { [overflow!.id]: "skip" });
    expect(editor.getCharacterLoadout(0).armorMateria[3].materiaId).toBe(beforeSlot3);
  });
});

describe("gilgamesh safety", () => {
  it("leaves unrelated items in the captured reward rows untouched", () => {
    const editor = loadEditor();
    const view = editor.getSaveFile().dataView;
    const itemRow = itemSlotOffset(GILGAMESH_REWARD_ITEM_GUARD.slot);
    const materiaRow = materiaDataOffset(GILGAMESH_REWARD_MATERIA_GUARD.slot);

    // Something else (a QB card and a Wind materia) lives in those rows here.
    setInt(itemRow + 0x2, "uint8", 0xd);
    setInt(itemRow + 0x8, "uint32", 0x5687);
    setInt(itemRow + 0xc, "uint32", 1);
    setInt(materiaRow + 0x4, "uint32", 0x2717);
    const itemBytes = new Uint8Array(view.buffer.slice(itemRow, itemRow + 0x20));
    const materiaBytes = new Uint8Array(view.buffer.slice(materiaRow, materiaRow + 0x20));

    const result = editor.applyGilgameshResetCandidate();

    expect(result.skippedRewardSlots).toHaveLength(2);
    expect(result.skippedPatches).toBeGreaterThan(0);
    expect(new Uint8Array(view.buffer.slice(itemRow, itemRow + 0x20))).toEqual(itemBytes);
    expect(new Uint8Array(view.buffer.slice(materiaRow, materiaRow + 0x20))).toEqual(materiaBytes);
  });

  it("requires a confident phase detection unless explicitly allowed", () => {
    const view = new DataView(fixtureBuffer());

    if (detectGilgameshPhase(view).detectedIndex !== null) {
      return; // Fixture replaced by an island capture; nothing to assert here.
    }

    const before = view.buffer.slice(0);

    expect(() => applyGilgameshPhaseRevert(view, 1)).toThrow(GILGAMESH_UNKNOWN_PHASE_MESSAGE);
    expect(bytesEqual(view.buffer as ArrayBuffer, before)).toBe(true);

    const result = applyGilgameshPhaseRevert(view, 1, { allowUnknownPhase: true });
    expect(result.countersSkipped).toBe(true);
  });

  it("refuses a save that is too small for the patch surface before writing", () => {
    const view = new DataView(fixtureBuffer().slice(0, 0x100000));
    const before = view.buffer.slice(0);

    expect(() => applyGilgameshPhaseRevert(view, 1, { allowUnknownPhase: true })).toThrow(GILGAMESH_OUT_OF_RANGE_MESSAGE);
    expect(bytesEqual(view.buffer as ArrayBuffer, before)).toBe(true);
  });

  it("editor phase revert refuses an undetected phase without touching the save", () => {
    const editor = loadEditor();

    if (editor.detectGilgameshPhase().detectedIndex !== null) {
      return;
    }

    const before = editor.snapshot();

    expect(() => editor.applyGilgameshPhaseRevert(1)).toThrow(GILGAMESH_UNKNOWN_PHASE_MESSAGE);
    expect(bytesEqual(editor.snapshot(), before)).toBe(true);
    expect(editor.getSaveFile().dirty).toBe(false);
  });
});
