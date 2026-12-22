import { describe, expect, it } from "vitest";

import { bulkAddCategories } from "./bulkInventory";
import { getItem } from "../../core/editorContext";
import type { Item, ItemInt, Resource } from "../../core/types";
import { hexOffsets, openFixture, trackChanges } from "../../test/saveFixtures";
import type { RebirthSaveEditor } from "./RebirthSaveEditor";

const EMPTY = 0xffffffff;
const ITEM_ROW = (slot: number) => 0x4fa68 + slot * 0x20;
const WEAPON_DETAIL = (slot: number) => 0x5fa68 + slot * 0x20;
const WEAPON_DATA = (slot: number) => 0xb3a68 + slot * 0x60;
const MATERIA_DETAIL = (slot: number) => 0x60a68 + slot * 0x20;
const MATERIA_DATA = (slot: number) => 0xbfa68 + slot * 0x20;

const view = (editor: RebirthSaveEditor) => editor.getSaveFile().dataView;
const u32 = (editor: RebirthSaveEditor, offset: number) => view(editor).getUint32(offset, true);

/** A row's bytes, without the id at +0x4 that every row keeps. */
function rowBytes(editor: RebirthSaveEditor, offset: number, length: number, withoutId = false): string {
  const bytes = [...new Uint8Array(view(editor).buffer, offset, length)];

  if (withoutId) bytes.fill(0, 4, 8);

  return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function findRow(editor: RebirthSaveEditor, table: "items" | "materia" | "weapons", index: number): number {
  return editor.getInventorySnapshot()[table].find((row) => row.index === index)!.slot;
}

describe("stacks", () => {
  it("never makes a stack smaller when copies are added", () => {
    const editor = openFixture("late");
    const quantities = () => new Map(editor.getInventorySnapshot().items.map((row) => [row.slot, row.quantity]));
    const before = quantities();

    for (const category of bulkAddCategories) {
      editor.bulkAdd({ allowDuplicates: true, category: category.id, copiesPerEntry: 1, materiaLevelMode: "max", materiaTargetLevel: 1 });
    }

    const after = quantities();
    expect([...before.values()].some((quantity) => quantity > 99)).toBe(true);
    expect([...before].filter(([slot, quantity]) => after.get(slot)! < quantity)).toEqual([]);
  });

  it("leaves a stack above 99 alone when single copies are added, and lets it go down one by one", () => {
    const editor = openFixture("late");
    const big = editor.getInventorySnapshot().items.find((row) => row.type === 0x1 && row.quantity > 200)!;
    const changed = trackChanges(editor, () => editor.addInventoryEntry({ index: big.index, kind: "generic", quantity: 5 }));

    expect(changed).toEqual([]);

    const field = { ...(getItem("itemQuantity") as ItemInt), offset: ITEM_ROW(big.slot) + 0xc };
    editor.writeInt(field, big.quantity - 1);
    expect(u32(editor, field.offset)).toBe(big.quantity - 1);
  });

  it("adds single pieces only once and keeps rows free for the game", () => {
    const editor = openFixture("late");

    for (const category of ["weapons", "materia", "outfits", "keyItems", "queensBloodCards"] as const) {
      editor.bulkAdd({ allowDuplicates: true, category, copiesPerEntry: 9, materiaLevelMode: "max", materiaTargetLevel: 1 });
    }

    const { items, materia, weapons } = editor.getInventorySnapshot();
    expect(items.filter((row) => [0x9, 0xd].includes(row.type) && row.quantity > 1)).toEqual([]);
    expect(128 - weapons.length).toBe(16);
    expect(1024 - materia.length).toBeGreaterThanOrEqual(16);
  });
});

describe("rows", () => {
  it("empties weapon, materia and item rows to exactly what the game keeps in unused rows", () => {
    const editor = openFixture("late");
    const { weapons, materia, items } = editor.getInventorySnapshot();
    const weapon = weapons.find((row) => row.index === 0x3ee)!.slot;
    const orb = materia.at(-1)!.slot;
    const item = items.find((row) => row.type === 0x1)!.slot;

    editor.deleteInventoryEntry({ kind: "weapon", slot: weapon });
    editor.deleteInventoryEntry({ kind: "materia", slot: orb });
    editor.deleteInventoryEntry({ kind: "generic", slot: item });

    expect(rowBytes(editor, WEAPON_DATA(weapon), 0x60)).toBe(rowBytes(editor, WEAPON_DATA(126), 0x60));
    expect(rowBytes(editor, WEAPON_DETAIL(weapon), 0x20, true)).toBe(rowBytes(editor, WEAPON_DETAIL(126), 0x20, true));
    expect(rowBytes(editor, MATERIA_DATA(orb), 0x20)).toBe(rowBytes(editor, MATERIA_DATA(900), 0x20));
    expect(rowBytes(editor, MATERIA_DETAIL(orb), 0x20, true)).toBe(rowBytes(editor, MATERIA_DETAIL(900), 0x20, true));
    expect(rowBytes(editor, ITEM_ROW(item), 0x20, true)).toBe(rowBytes(editor, ITEM_ROW(900), 0x20, true));
  });

  it.each(["materia", "weapon"])("clears a %s row the same way from the page and from the delete tool", (kind) => {
    const slot = kind === "materia" ? 300 : 40;
    const fromPage = openFixture("late");
    const fromTool = openFixture("late");

    fromPage.write(`${kind}-${slot}`, EMPTY);
    fromTool.deleteInventoryEntry({ kind: kind as "materia" | "weapon", slot });

    const [data, length] = kind === "materia" ? [MATERIA_DATA(slot), 0x20] : [WEAPON_DATA(slot), 0x60];
    expect(rowBytes(fromPage, data, length)).toBe(rowBytes(fromTool, data, length));
  });

  it("gives a new weapon in a used row no ability or skills of the old one", () => {
    const editor = openFixture("late");
    const slot = findRow(editor, "weapons", 0x3ee);
    const before = rowBytes(editor, WEAPON_DATA(slot), 0x60);

    editor.setWeaponSlot(slot, 0x3f0);
    expect(rowBytes(editor, WEAPON_DATA(slot) + 8, 0x58)).toBe(rowBytes(editor, WEAPON_DATA(126) + 8, 0x58));

    editor.setWeaponSlot(slot, 0x3ee);
    expect(rowBytes(editor, WEAPON_DATA(slot), 0x60)).toBe(before);
  });

  it("keeps AP, level and wearer when the materia type is stepped away and back", () => {
    const editor = openFixture("late");
    const worn = u32(editor, 0xf4);
    const slot = editor.getMateriaInventory().find((entry) => entry.id === worn)!.slot;
    const type = editor.read(`materia-${slot}`) as number;

    expect(trackChanges(editor, () => {
      for (const next of [0x2712, EMPTY, 0x36b1]) editor.write(`materia-${slot}`, next);
      editor.write(`materia-${slot}`, type);
    }).filter((offset) => offset < 0x60a78 + slot * 0x20 || offset > 0x60a7b + slot * 0x20)).toEqual([]);
  });

  it("takes worn materia out of the character's slot when its row is emptied", () => {
    const editor = openFixture("late");
    const slot = editor.getMateriaInventory().find((entry) => entry.id === u32(editor, 0xf4))!.slot;

    editor.write(`materia-${slot}`, EMPTY);

    expect(u32(editor, 0xf4)).toBe(EMPTY);
    expect(editor.validateInventorySafety().issues).toEqual([]);
  });

  it("refuses to turn worn gear into something the wearer cannot use", () => {
    const editor = openFixture("late");
    const weaponSlot = editor.getInventorySnapshot().weapons.find((row) => u32(editor, WEAPON_DATA(row.slot)) === u32(editor, 0xcc))!.slot;
    const armorSlot = u32(editor, 0xd0) - 100_000;

    expect(trackChanges(editor, () => {
      expect(() => editor.setWeaponSlot(weaponSlot, 0x3f0)).toThrow("equipped by a character");
      expect(() => editor.setWeaponSlot(weaponSlot, EMPTY)).toThrow("equipped by a character");
      expect(() => editor.write(`item-${armorSlot}`, 0x64)).toThrow("equipped by a character");
    })).toEqual([]);

    const prepared = editor.prepareItem(getItem(`item-${armorSlot}`) as ItemInt);
    const offered = Object.keys(editor.getGameJson().resources![prepared.resource!]).map(Number);
    expect(offered.length).toBeGreaterThan(20);
    expect(offered.every((index) => index >= 0x7d0 && index < 0x850)).toBe(true);
  });
});

describe("number limits", () => {
  it("keeps every number inside the limits of its field", () => {
    const editor = openFixture("late");
    const [hp] = numberFields(editor.getGameJson().items).filter((item) => item.min === 1 && item.max === 9999);
    const experience = getItem("characterExperience") as ItemInt;

    editor.writeInt(experience, 5_000_000_000);
    expect(editor.readInt(experience)).toBe(9_999_999);
    editor.writeInt(experience, 0);
    expect(editor.readInt(experience)).toBe(7_200);
    editor.writeInt(hp, 0);
    expect(editor.readInt(hp)).toBe(1);
    editor.writeInt(hp, 5_000_000);
    expect(editor.readInt(hp)).toBe(9_999);
  });

  it("writes nothing for an empty or unreadable number", () => {
    const editor = openFixture("late");
    const level = getItem("characterLevel") as ItemInt;

    expect(trackChanges(editor, () => {
      for (const text of ["", "  ", "abc", NaN]) editor.writeInt(level, text);
    })).toEqual([]);
    expect(editor.getSaveFile().dirty).toBe(false);
  });
});

describe("challenge times", () => {
  const COMPLETED_WITHOUT_TIME = [103, 118, 129, 136, 169, 170];

  it.each(COMPLETED_WITHOUT_TIME)("challenge %i stays completed when a time is typed and removed again", (record) => {
    const editor = openFixture("late");
    const seconds = timePart(editor, record, 2);

    expect(hexOffsets(trackChanges(editor, () => {
      editor.writeInt(seconds, 42);
      expect(editor.readInt(seconds)).toBe(42);
      editor.writeInt(seconds, 0);
    }))).toEqual([]);
  });

  it("does not mark a challenge completed when only its existing time changes", () => {
    const editor = openFixture("late");
    const difficulty = [0, 1, 2, 3].find((index) => u32(editor, 0x4adf4 + 94 * 0x40 + 4 * (index + 1)) < 0x7fffffff)!;
    const seconds = timePart(editor, 94, 2, difficulty);
    const completed = () => view(editor).getUint8(0x44f8d);
    const before = completed();

    editor.writeInt(seconds, (editor.readInt(seconds) + 1) % 60);

    expect(completed()).toBe(before);
  });
});

function numberFields(items: readonly Item[]): ItemInt[] {
  return items.flatMap((item) => {
    if (item.type === "variable") return [item as ItemInt];
    return "items" in item && Array.isArray(item.items) ? numberFields(item.items as Item[]) : [];
  });
}

/** Hours, minutes or seconds (part 0-2) of one difficulty of a challenge record. */
function timePart(editor: RebirthSaveEditor, record: number, part: number, difficulty = 0): ItemInt {
  return numberFields(editor.getGameJson().items).filter((item) => item.id === `completionTime-${record}-${difficulty}`)[part];
}

describe("equipping from the party page", () => {
  const CLOUD_WEAPON = 0xcc;
  const choices = (editor: RebirthSaveEditor, id: string): Resource =>
    editor.getGameJson().resources![editor.prepareItem(getItem(id) as ItemInt).resource!] as Resource;

  it("offers each character only weapons of their own", () => {
    const editor = openFixture("late");

    expect(Object.values(choices(editor, "equip-weapon-0"))).toContain("Buster Sword");
    expect(Object.values(choices(editor, "equip-weapon-0"))).not.toContain("Gatling Gun");
    expect(Object.values(choices(editor, "equip-weapon-1"))).toContain("Gatling Gun");
    expect(Object.keys(choices(editor, "equip-weapon-0"))).not.toContain(String(EMPTY));
  });

  it("leaves no trace after stepping through every choice and back", () => {
    const editor = openFixture("late");

    for (const id of ["equip-weapon-0", "equip-armor-1", "equip-accessory-2", "equip-summon-3", "equip-weaponMateria-1-0", "equip-armorMateria-7-3"]) {
      const start = editor.read(id) as number;
      const options = Object.keys(choices(editor, id)).slice(0, 25).map(Number);

      expect(hexOffsets(trackChanges(editor, () => {
        for (const option of options) editor.write(id, option);
        editor.write(id, start);
      })), id).toEqual([]);
      expect(editor.validateInventorySafety().issues).toEqual([]);
    }
  });

  it("shows only the materia slots the armor has, and lets stranded materia out", () => {
    const editor = openFixture("late");
    const hidden = (slot: number) => (editor.prepareItem(getItem(`equip-armorMateria-${slot}-1`) as ItemInt) as ItemInt).hidden;
    const free = editor.getMateriaInventory().find((entry) => entry.equippedBy === 0x10 && entry.index === 0x2711)!.id;

    expect([0, 5, 6, 7].map((slot) => Boolean(hidden(slot)))).toEqual([false, false, true, true]);
    expect(() => editor.write("equip-armorMateria-6-1", free)).toThrow("does not have this materia slot");

    view(editor).setUint32(0x1ac + 6 * 4, free, true);
    expect(hidden(6)).toBe(false);
    expect(Object.keys(choices(editor, "equip-armorMateria-6-1")).map(Number).toSorted((a, b) => a - b)).toEqual([free, EMPTY]);

    editor.write("equip-armorMateria-6-1", EMPTY);
    expect(editor.validateInventorySafety().issues).toEqual([]);
  });

  it("moves materia from its holder and keeps the owner mark right", () => {
    const editor = openFixture("late");
    const materia = u32(editor, 0x100 + 0xf4);
    const slot = editor.getMateriaInventory().find((entry) => entry.id === materia)!.slot;

    editor.write("equip-weaponMateria-0-0", materia);

    expect(u32(editor, 0xf4)).toBe(materia);
    expect(u32(editor, 0x100 + 0xf4)).toBe(EMPTY);
    expect(view(editor).getUint8(MATERIA_DATA(slot) + 0x11)).toBe(0);
    expect(editor.validateInventorySafety().issues).toEqual([]);
  });

  it("refuses another character's weapon, no weapon, no armor and the wrong kind of materia", () => {
    const editor = openFixture("late");
    const summon = u32(editor, 0xd4);

    expect(trackChanges(editor, () => {
      expect(() => editor.write("equip-weapon-0", u32(editor, 0x100 + CLOUD_WEAPON))).toThrow("cannot equip");
      expect(() => editor.write("equip-weapon-0", EMPTY)).toThrow("must keep");
      expect(() => editor.write("equip-armor-0", EMPTY)).toThrow("must keep");
      expect(() => editor.write("equip-weaponMateria-0-1", summon)).toThrow("summon slot");
      expect(() => editor.write("equip-summon-1", u32(editor, 0xf4))).toThrow("summon slot");
    })).toEqual([]);
  });
});

describe("save diff", () => {
  it("counts changes in places it has no name for", () => {
    const editor = openFixture("late");
    const before = editor.snapshot();

    expect(editor.getUnnamedChanges(before)).toEqual({ bytes: 0, ranges: [] });

    view(editor).setUint8(0x627d53, view(editor).getUint8(0x627d53) ^ 1);
    editor.write("characterLevel", 60);

    expect(editor.getUnnamedChanges(before)).toEqual({ bytes: 1, ranges: [{ end: 0x627d54, start: 0x627d53 }] });
    expect(editor.diffAgainstBuffer(before).flatMap((section) => section.changes)).toHaveLength(2);
  });

  it("does not count named changes twice, also for outfits", () => {
    const editor = openFixture("late");
    const before = editor.snapshot();

    editor.write("outfit-cloud", 2);
    expect(editor.getUnnamedChanges(before).bytes).toBe(0);
  });
});
