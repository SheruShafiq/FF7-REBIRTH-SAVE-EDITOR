import { describe, expect, it } from "vitest";

import type { Item, ItemBitflags } from "../../core/types";
import { getEquipmentMateriaSlotInfo } from "./equipmentMateriaSlots";
import { itemList, materiaList, weaponList } from "./resource";
import { ITEM_TYPE_ARMOR } from "./saveLayout";
import template from "./template";

const repeated = (names: readonly string[]) => names.filter((name, index) => names.indexOf(name) !== index);

function labels(items: readonly Item[]): string[] {
  return items.flatMap((item) => [
    ..."name" in item && item.name ? [item.name] : [],
    ...item.type === "bitflags" ? (item as ItemBitflags).flags.map((flag) => flag.label) : [],
    ..."items" in item && Array.isArray(item.items) ? labels(item.items as Item[]) : [],
  ]);
}

describe("names of game data", () => {
  const names = [...itemList, ...materiaList, ...weaponList].map((entry) => entry.name);
  const slotNames = [...itemList.filter((item) => item.type === ITEM_TYPE_ARMOR), ...weaponList]
    .map((entry) => (getEquipmentMateriaSlotInfo("armor", entry.index) ?? getEquipmentMateriaSlotInfo("weapon", entry.index))?.name ?? "");

  it("have no raw character codes, double spaces or spaces at the ends", () => {
    const odd = [...names, ...slotNames, ...labels(template.items)].filter((name) => /\\u|^\s|\s$| {2}/u.test(name));

    expect(odd).toEqual([]);
  });

  it("are unique within one type, and so are the card numbers", () => {
    for (const type of new Set(itemList.map((item) => item.type))) {
      expect(repeated(itemList.filter((item) => item.type === type).map((item) => item.name)), `type ${type}`).toEqual([]);
    }

    expect(repeated(itemList.flatMap((item) => /^Card (\d+)/u.exec(item.name)?.[1] ?? []))).toEqual([]);
  });

  it("know the materia slots of all armor and weapons except four that nobody has checked yet", () => {
    const missing = [
      ...itemList.filter((item) => item.type === ITEM_TYPE_ARMOR && !getEquipmentMateriaSlotInfo("armor", item.index)),
      ...weaponList.filter((weapon) => !getEquipmentMateriaSlotInfo("weapon", weapon.index)),
    ];

    expect(missing.map((entry) => entry.name).toSorted()).toEqual(["Masamune", "Midgar Bangle Mk. II", "Shinra Bangle Mk. II", "Warmage's Armband"]);
  });

  it("are the same in the slot table and the item lists", () => {
    const own = [...itemList.filter((item) => item.type === ITEM_TYPE_ARMOR), ...weaponList].map((entry) => entry.name);

    expect(own.filter((name, index) => slotNames[index] && slotNames[index] !== name)).toEqual([]);
  });
});
