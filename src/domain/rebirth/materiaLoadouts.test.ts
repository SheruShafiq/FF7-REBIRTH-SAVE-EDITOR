import { describe, expect, it } from "vitest";

import type { CharacterLoadoutRecipe, LoadoutConflictResolution, LoadoutFieldSelection, MateriaLoadoutProfile } from "../../core/model";
import { fixtureBytes, hexOffsets, onlyChanges, openFixture, trackChanges, type FixtureName } from "../../test/saveFixtures";
import { findEquipmentProblems } from "./equipmentChecks";
import { applyLoadout, getCharacterLoadout, previewApplyLoadout } from "./materiaLoadouts";

const EMPTY = 0xffffffff;
const NOBODY = 0x10;
/** Characters, items, weapons and materia: nothing a loadout touches lies beyond. */
const END = 0xc7a68;

const fieldOffset = { accessory: 0xd8, armor: 0xd0, summon: 0xd4, weapon: 0xcc } as const;
const armorSlot = (character: number, slot: number) => character * 0x100 + 0xac + slot * 4;
const weaponSlot = (character: number, slot: number) => character * 0x100 + 0xf4 + slot * 4;
const materiaRow = (id: number) => 0xbfa68 + (id - 600_000) * 0x20;
const itemRow = (id: number) => 0x4fa68 + (id - 100_000) * 0x20;
const ownerMark = (id: number) => materiaRow(id) + 0x11;

const ALL: LoadoutFieldSelection = { accessory: true, armor: true, armorMateria: true, summon: true, weapon: true, weaponMateria: true };
const NOTHING: LoadoutFieldSelection = { accessory: false, armor: false, armorMateria: false, summon: false, weapon: false, weaponMateria: false };

function smallView(name: FixtureName): DataView {
  return new DataView(fixtureBytes(name).slice(0, END));
}

const copy = (view: DataView) => new DataView(view.buffer.slice(0));
const u32 = (view: DataView, offset: number) => view.getUint32(offset, true);
const profileOf = (recipe: CharacterLoadoutRecipe, include: LoadoutFieldSelection): MateriaLoadoutProfile => ({
  createdAt: "2026-12-22T00:00:00.000Z",
  id: "test",
  name: "Test",
  recipe: { ...recipe, include },
  updatedAt: "2026-12-22T00:00:00.000Z",
});
const captured = (view: DataView, character: number, include: LoadoutFieldSelection) => profileOf(getCharacterLoadout(view, character), include);

/** Fixture whose materia rows 0-99 and two armor rows hold what another playthrough picked up there. */
function otherPlaythrough(): DataView {
  const view = smallView("late");
  const swapRows = (a: number, b: number, from: number, length: number) => {
    const bytes = new Uint8Array(view.buffer);
    const first = bytes.slice(a + from, a + from + length);
    bytes.copyWithin(a + from, b + from, b + from + length);
    bytes.set(first, b + from);
  };

  for (let row = 0; row < 50; row += 1) {
    swapRows(materiaRow(600_000 + row), materiaRow(600_099 - row), 4, 0x0d);
  }

  return view;
}

describe("loadouts leave the save as they found it", () => {
  it.each(["early", "late"] as const)("putting every character's own loadout back changes nothing (%s)", (name) => {
    const editor = openFixture(name);

    expect(hexOffsets(trackChanges(editor, () => {
      for (let character = 0; character < 9; character += 1) {
        const profile = profileOf(editor.getCharacterLoadout(character), ALL);
        expect(editor.applyLoadout(profile, [character]).changed).toBe(false);
      }
    }))).toEqual([]);
    expect(editor.getSaveFile().dirty).toBe(false);
  });

  it("changes only equipment fields and owner marks", () => {
    const editor = openFixture("late");
    const profile = profileOf(editor.getCharacterLoadout(0), ALL);
    const marks = editor.getMateriaInventory().map((entry) => [ownerMark(entry.id), ownerMark(entry.id) + 1] as const);
    const fields = Array.from({ length: 9 }, (_, character) => [
      [character * 0x100 + 0xac, character * 0x100 + 0xdc] as const,
      [character * 0x100 + 0xf4, character * 0x100 + 0x114] as const,
    ]).flat();

    expect(onlyChanges(editor, [...fields, ...marks], () => editor.applyLoadout(profile, [1, 2, 3])).length).toBeGreaterThan(0);
  });

  it("previews on a copy and tells exactly what applying does", () => {
    const editor = openFixture("late");
    const profile = profileOf(editor.getCharacterLoadout(0), ALL);
    const before = Array.from({ length: 9 }, (_, character) => editor.getCharacterLoadout(character));
    let plan!: ReturnType<typeof editor.previewApplyLoadout>;

    expect(trackChanges(editor, () => { plan = editor.previewApplyLoadout(profile, [1]); })).toEqual([]);

    editor.applyLoadout(profile, [1]);

    const changed = before.flatMap((loadout, character) =>
      (JSON.stringify(loadout) === JSON.stringify(editor.getCharacterLoadout(character)) ? [] : [character]));
    expect(plan.changes.map((change) => change.characterId).toSorted()).toEqual(changed);
    expect(plan.changes[0]).toMatchObject({ characterId: 1, isTarget: true });
    expect(plan.changes.some((change) => !change.isTarget && change.lost.length > 0)).toBe(true);
  });
});

describe("damage from version 1.3.0", () => {
  /** What every apply in 1.3.0 did: all worn summons marked as worn by nobody. */
  const wipeSummonMarks = (view: DataView) => {
    for (let character = 0; character < 9; character += 1) {
      const summon = u32(view, character * 0x100 + fieldOffset.summon);
      if (summon !== EMPTY) view.setUint8(ownerMark(summon), NOBODY);
    }
  };

  it("finds nothing to repair in undamaged saves", () => {
    expect(openFixture("early").getRepairableEquipment()).toEqual([]);
    expect(openFixture("late").getRepairableEquipment()).toEqual([]);
  });

  it("repairs the owner marks when asked, and only those bytes", () => {
    const original = openFixture("late");
    const editor = openFixture("late", wipeSummonMarks);
    const damaged = editor.getRepairableEquipment();

    expect(damaged).toHaveLength(7);
    expect(editor.getSaveFile().dirty).toBe(false);
    expect(onlyChanges(editor, damaged.map(({ offset }) => [offset, offset + 1]), () => editor.repairEquipment("ownerMark"))).toHaveLength(7);
    expect(editor.getSaveFile().dirty).toBe(true);
    expect(new Uint8Array(editor.snapshot()).every((byte, offset) => byte === original.getSaveFile().dataView.getUint8(offset))).toBe(true);
  });

  it("does not repair silently when a loadout is applied", () => {
    const editor = openFixture("late", wipeSummonMarks);
    const profile = profileOf(editor.getCharacterLoadout(0), ALL);

    expect(trackChanges(editor, () => editor.applyLoadout(profile, [0]))).toEqual([]);
    expect(editor.getRepairableEquipment().length).toBeGreaterThan(0);
  });

  it("lets a save that was damaged before opening be saved", () => {
    expect(openFixture("late", wipeSummonMarks).validateInventorySafety().issues).toEqual([]);
  });
});

describe("gear with fewer materia slots", () => {
  function armorProfile(armorIndex: number): MateriaLoadoutProfile {
    return profileOf({ armorIndex, armorMateria: [], characterId: 0, include: NOTHING, weaponMateria: [] }, { ...NOTHING, armor: true });
  }

  /** Barret's Enhanced Spirithound Armlet: 6 slots, one spare copy. */
  function smallArmorIndex(view: DataView): number {
    const barret = u32(view, 0x100 + fieldOffset.armor);
    return u32(view, itemRow(barret) + 8);
  }

  it("frees the materia of slots the new armor does not have, and says so", () => {
    const view = smallView("late");
    const index = smallArmorIndex(view);
    const stranded = [6, 7].map((slot) => u32(view, armorSlot(3, slot)));
    const plan = previewApplyLoadout(view, armorProfile(index), [3]);

    expect(stranded).not.toContain(EMPTY);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].lost).toHaveLength(2);
    expect(plan.changes[0].gear[0]).toMatchObject({ field: "armor" });

    applyLoadout(view, armorProfile(index), [3]);

    expect([6, 7].map((slot) => u32(view, armorSlot(3, slot)))).toEqual([EMPTY, EMPTY]);
    expect(stranded.map((id) => view.getUint8(ownerMark(id)))).toEqual([NOBODY, NOBODY]);
    expect(findEquipmentProblems(view)).toEqual([]);
  });

  it("never fills a slot the armor does not have, whatever is chosen", () => {
    const base = smallView("late");
    const profile = captured(base, 3, { ...NOTHING, armorMateria: true });
    const overflowId = previewApplyLoadout(base, profile, [1]).conflicts.find((conflict) => conflict.type === "overflow-capacity")!;

    expect(overflowId.leftOut).toHaveLength(2);

    for (const choice of ["skip", "replace", "best-match", "auto-create"] as LoadoutConflictResolution[]) {
      const view = copy(base);
      const resolutions = Object.fromEntries(previewApplyLoadout(base, profile, [1]).conflicts.map((conflict) => [conflict.id, choice]));
      const wasThere = [6, 7].map((slot) => u32(view, armorSlot(1, slot)));

      applyLoadout(view, profile, [1], resolutions);
      expect([6, 7].map((slot) => u32(view, armorSlot(1, slot))), choice).toEqual(wasThere);
    }
  });

  it("leaves out weapon materia beyond six slots", () => {
    const view = smallView("late");
    const recipe = getCharacterLoadout(view, 0);
    const free = Array.from({ length: 400 }, (_, row) => 600_000 + row).filter((id) => u32(view, materiaRow(id) + 4) === 0x2711 && view.getUint8(ownerMark(id)) === NOBODY);

    expect(free.length).toBeGreaterThan(0);
    recipe.weaponMateria = [{ container: "weapon", materiaId: free[0], materiaIndex: 0x2711, slot: 7 }];
    applyLoadout(view, profileOf(recipe, { ...NOTHING, weaponMateria: true }), [0]);

    expect(u32(view, weaponSlot(0, 7))).toBe(EMPTY);
    expect(view.getUint8(ownerMark(free[0]))).toBe(NOBODY);
  });

  it("says that a weapon below its full level may have fewer slots", () => {
    const early = smallView("early");
    const plan = previewApplyLoadout(early, captured(early, 0, { ...NOTHING, weaponMateria: true }), [0]);

    expect(plan.warnings).toEqual([expect.objectContaining({ limit: 6, type: "unverified-capacity" })]);
  });
});

describe("loadouts from another save", () => {
  it("looks for materia by what it is, not by its row number", () => {
    const other = otherPlaythrough();
    const profile = captured(smallView("late"), 0, { ...NOTHING, armorMateria: true, weaponMateria: true });
    const wanted = [...profile.recipe.weaponMateria, ...profile.recipe.armorMateria].filter((slot) => slot.materiaId !== EMPTY);

    applyLoadout(other, profile, [0]);

    for (const slot of wanted) {
      const id = u32(other, slot.container === "weapon" ? weaponSlot(0, slot.slot) : armorSlot(0, slot.slot));
      if (id !== EMPTY) expect(u32(other, materiaRow(id) + 4), `${slot.container} ${slot.slot}`).toBe(slot.materiaIndex);
    }
  });

  it("asks for a new pick when an old loadout knows only a row number", () => {
    const view = smallView("late");
    const recipe = getCharacterLoadout(view, 0);

    for (const field of ["weaponIndex", "armorIndex", "accessoryIndex", "summonIndex"] as const) delete recipe[field];

    const before = copy(view);
    const result = applyLoadout(view, profileOf(recipe, { ...ALL, armorMateria: false, weaponMateria: false }), [1]);

    expect(result.gearConflicts!.map((conflict) => conflict.reason)).toEqual(Array(4).fill("needs-recapture"));
    expect(new Uint8Array(view.buffer)).toEqual(new Uint8Array(before.buffer));
  });

  it("finds gear when only its type is given", () => {
    const view = smallView("late");
    const armorIndex = u32(view, itemRow(u32(view, 0x100 + fieldOffset.armor)) + 8);
    const profile = profileOf({ armorIndex, armorMateria: [], characterId: 0, include: NOTHING, weaponMateria: [] }, { ...NOTHING, armor: true });

    expect(applyLoadout(view, profile, [0]).applied).toBe(1);
    expect(u32(view, itemRow(u32(view, fieldOffset.armor)) + 8)).toBe(armorIndex);
  });
});

describe("rules for gear and materia", () => {
  it("keeps armor on when the loadout has none, and takes an accessory or summon off", () => {
    const view = smallView("late");
    const armor = u32(view, fieldOffset.armor);
    const profile = profileOf(
      { accessory: EMPTY, armor: EMPTY, armorMateria: [], characterId: 0, include: NOTHING, summon: EMPTY, weapon: EMPTY, weaponMateria: [] },
      { ...ALL, armorMateria: false, weaponMateria: false },
    );
    const result = applyLoadout(view, profile, [0]);

    expect(result.gearConflicts!.map((conflict) => conflict.reason).toSorted()).toEqual(["empty-armor", "empty-weapon"]);
    expect(u32(view, fieldOffset.armor)).toBe(armor);
    expect(u32(view, fieldOffset.accessory)).toBe(EMPTY);
    expect(u32(view, fieldOffset.summon)).toBe(EMPTY);
  });

  it("refuses a summon in a weapon slot and a normal materia as summon", () => {
    const view = smallView("late");
    const summon = u32(view, fieldOffset.summon);
    const healing = u32(view, weaponSlot(0, 0));
    const recipe = getCharacterLoadout(view, 0);

    recipe.weaponMateria = [{ container: "weapon", materiaId: summon, materiaIndex: u32(view, materiaRow(summon) + 4), slot: 0 }];
    recipe.summon = healing;
    recipe.summonIndex = u32(view, materiaRow(healing) + 4);

    const before = copy(view);
    const result = applyLoadout(view, profileOf(recipe, { ...NOTHING, summon: true, weaponMateria: true }), [0]);

    expect(result.gearConflicts![0].reason).toBe("wrong-kind");
    expect(new Uint8Array(view.buffer)).toEqual(new Uint8Array(before.buffer));
  });

  it("does not hand out a stack with quantity 0", () => {
    const view = smallView("late");
    const row = Array.from({ length: 1000 }, (_, slot) => 100_000 + slot)
      .find((id) => view.getUint8(itemRow(id) + 2) === 0x4 && u32(view, itemRow(id) + 0xc) === 0)!;
    const profile = profileOf(
      { armor: row, armorIndex: u32(view, itemRow(row) + 8), armorMateria: [], characterId: 0, include: NOTHING, weaponMateria: [] },
      { ...NOTHING, armor: true },
    );

    expect(applyLoadout(view, profile, [0]).gearConflicts![0].reason).toBe("missing");
  });

  it("gives a replaced piece back to the stock for the next character", () => {
    const view = smallView("late");
    const cloudArmor = u32(view, fieldOffset.armor);
    const barretArmor = u32(view, 0x100 + fieldOffset.armor);

    // Cloud takes a copy of Barret's armor first; his own single armor is then free.
    view.setUint32(itemRow(cloudArmor) + 0xc, 1, true);
    applyLoadout(view, captured(view, 1, { ...NOTHING, armor: true }), [0]);
    expect(u32(view, fieldOffset.armor)).toBe(barretArmor);

    const profile = profileOf(
      { armor: cloudArmor, armorIndex: u32(view, itemRow(cloudArmor) + 8), armorMateria: [], characterId: 0, include: NOTHING, weaponMateria: [] },
      { ...NOTHING, armor: true },
    );
    expect(applyLoadout(view, profile, [2]).gearConflicts).toEqual([]);
    expect(u32(view, 0x200 + fieldOffset.armor)).toBe(cloudArmor);
  });

  it("swaps an item two characters want, only when chosen and never for weapons", () => {
    const view = smallView("late");
    const profile = captured(view, 0, { ...NOTHING, accessory: true, armor: true, summon: true, weapon: true });
    const plan = previewApplyLoadout(view, profile, [1]);
    const swaps = plan.gearConflicts!.filter((conflict) => conflict.canSwap);
    const gear = (character: number, field: keyof typeof fieldOffset) => u32(view, character * 0x100 + fieldOffset[field]);
    const cloud = { accessory: gear(0, "accessory"), armor: gear(0, "armor"), summon: gear(0, "summon"), weapon: gear(0, "weapon") };
    const barret = { accessory: gear(1, "accessory"), armor: gear(1, "armor"), summon: gear(1, "summon"), weapon: gear(1, "weapon") };

    expect(swaps.length).toBeGreaterThan(0);
    expect(swaps.map((conflict) => conflict.field)).not.toContain("weapon");

    applyLoadout(view, profile, [1], Object.fromEntries(swaps.map((conflict) => [conflict.id, "swap"])));

    for (const { field } of swaps) {
      expect([gear(0, field), gear(1, field)], field).toEqual([barret[field], cloud[field]]);
    }
    expect(gear(1, "weapon")).toBe(barret.weapon);
    expect(findEquipmentProblems(view)).toEqual([]);
  });

  it("creates only materia that exists, with AP its level table allows", () => {
    const create = (materiaIndex: number, ap: number) => {
      const view = smallView("late");
      const recipe = getCharacterLoadout(view, 0);
      recipe.weaponMateria = [{ ap, container: "weapon", level: 1, materiaId: 1, materiaIndex, slot: 0 }];
      const profile = profileOf(recipe, { ...NOTHING, weaponMateria: true });
      const [conflict] = previewApplyLoadout(view, profile, [0]).conflicts;
      const result = applyLoadout(view, profile, [0], { [conflict.id]: "auto-create" });
      return { created: result.created, row: materiaRow(u32(view, weaponSlot(0, 0))), view };
    };

    expect(create(0x7777, 0).created).toBe(0);

    const { created, row, view } = create(0x2711, 5_000_000_000 % 0x100000000);
    expect(created).toBe(1);
    expect([u32(view, row + 8), view.getUint8(row + 0x10), view.getUint8(row + 0x11)]).toEqual([1_200, 4, 0]);
  });
});

describe("many random loadouts", () => {
  /** Fixed seed, so a failure can be run again. */
  function random(seed: number): (limit: number) => number {
    let state = seed;
    return (limit) => {
      state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0;
      return (state >>> 8) % limit;
    };
  }

  it("never leave the equipment in a state the game does not write", () => {
    const next = random(20_261_222);
    const start = { early: smallView("early"), late: smallView("late"), other: otherPlaythrough() };
    const names = ["early", "late", "other"] as const;
    const choices: LoadoutConflictResolution[] = ["best-match", "replace", "skip", "auto-create", "swap"];

    for (const name of ["early", "late"] as const) expect(findEquipmentProblems(start[name])).toEqual([]);
    const known = new Set(findEquipmentProblems(start.other).map((problem) => problem.key));

    for (let round = 0; round < 150; round += 1) {
      const target = names[next(3)];
      const view = copy(start[target]);
      const before = copy(view);
      const include = Object.fromEntries(Object.keys(ALL).map((key) => [key, next(3) > 0])) as LoadoutFieldSelection;
      const profile = captured(start[names[next(3)]], next(9), include);
      const targets = [...new Set(Array.from({ length: 1 + next(4) }, () => next(9)))];
      const plan = previewApplyLoadout(view, profile, targets);
      const resolutions = Object.fromEntries([...plan.conflicts, ...plan.gearConflicts!].map((conflict) => [conflict.id, choices[next(5)]]));
      const expected = previewApplyLoadout(view, profile, targets, resolutions).changes;

      applyLoadout(view, profile, targets, resolutions);

      const label = `round ${round}: ${target}, targets ${targets.join("+")}`;
      expect(findEquipmentProblems(view).filter((problem) => target !== "other" || !known.has(problem.key)), label).toEqual([]);

      const touched = Array.from({ length: 9 }, (_, character) => character).filter((character) =>
        [...Object.values(fieldOffset), ...Array.from({ length: 8 }, (_unused, slot) => [0xac + slot * 4, 0xf4 + slot * 4]).flat()]
          .some((field) => u32(before, character * 0x100 + field) !== u32(view, character * 0x100 + field)));
      expect(expected.map((change) => change.characterId).toSorted(), label).toEqual(touched);

      // Items and weapons rows are only read.
      const same = (from: number, to: number) => Buffer.compare(new Uint8Array(view.buffer.slice(from, to)), new Uint8Array(before.buffer.slice(from, to))) === 0;
      expect(same(0x914, 0x60a68) && same(0xb3a68, 0xbfa68), label).toBe(true);
    }
  }, 60_000);
});
