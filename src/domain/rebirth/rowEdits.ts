/**
 * Changing what a weapon, materia or item row holds. The arrow keys write every step at
 * once, so the values of the entry you leave are remembered for this session and come
 * back when you return to it.
 */
import { getActiveDataView, getInt, setInt } from "../../core/byteOps";
import { EquippedGearDeleteError } from "./equipmentErrors";
import { syncMateriaOwners } from "./equipment";
import {
  MATERIA_PLACES,
  charactersEquipping,
  clearItemRow,
  clearMateriaEquipReferences,
  clearMateriaRow,
  clearWeaponRow,
  fillItemRow,
  fillMateriaRow,
  fillWeaponRow,
} from "./inventoryRows";
import { maxQuantity } from "./inventoryRules";
import { itemList, materiaList, weaponList } from "./resource";
import {
  CHARACTER_ACCESSORY_OFFSET,
  CHARACTER_ARMOR_OFFSET,
  CHARACTER_WEAPON_OFFSET,
  EMPTY_SLOT,
  ITEM_ID_SHIFT,
  ITEM_INDEX_SHIFT,
  ITEM_QUANTITY_SHIFT,
  ITEM_TYPE_ACCESSORY,
  ITEM_TYPE_ARMOR,
  ITEM_TYPE_SHIFT,
  MATERIA_DATA_AP_SHIFT,
  MATERIA_DATA_INDEX_SHIFT,
  MATERIA_DATA_LEVEL_SHIFT,
  WEAPON_DATA_INDEX_SHIFT,
  WEAPON_DATA_LENGTH,
  isSummonMateriaIndex,
  itemSlotOffset,
  materiaDataOffset,
  materiaDetailOffset,
  weaponDataOffset,
  weaponDetailOffset,
  weaponOwnerCharacter,
} from "./saveLayout";

const remembered = new WeakMap<DataView, Map<string, unknown>>();

function memory(): Map<string, unknown> {
  const view = getActiveDataView()!;
  let values = remembered.get(view);

  if (!values) {
    values = new Map();
    remembered.set(view, values);
  }

  return values;
}

export function materiaLevelForAp(materiaIndex: number, ap: number): number {
  const steps = materiaList.find((entry) => entry.index === materiaIndex)?.ap ?? [];

  return Math.max(1, steps.filter((step) => ap >= step).length);
}

interface MateriaValues {
  ap: number;
  level: number;
  places: number[];
}

export function changeMateriaRow(slot: number, nextIndex: number): void {
  const data = materiaDataOffset(slot);
  const id = getInt(materiaDetailOffset(slot) + ITEM_ID_SHIFT, "uint32");
  const currentIndex = getInt(data + MATERIA_DATA_INDEX_SHIFT, "uint32");
  const materia = materiaList.find((entry) => entry.index === nextIndex);

  if (currentIndex === nextIndex) return;
  if (nextIndex !== EMPTY_SLOT && !materia) throw new Error(`Unknown materia 0x${nextIndex.toString(16)}.`);

  const ap = getInt(data + MATERIA_DATA_AP_SHIFT, "uint32");

  if (currentIndex !== EMPTY_SLOT) {
    memory().set(`materia:${slot}:${currentIndex}`, {
      ap,
      level: getInt(data + MATERIA_DATA_LEVEL_SHIFT, "uint8"),
      places: MATERIA_PLACES.filter((place) => getInt(place.offset, "uint32") === id).map((place) => place.offset),
    } satisfies MateriaValues);
  }

  if (!materia) {
    clearMateriaEquipReferences(id);
    clearMateriaRow(slot);
    return;
  }

  const known = memory().get(`materia:${slot}:${nextIndex}`) as MateriaValues | undefined;
  const nextAp = known?.ap ?? (currentIndex === EMPTY_SLOT ? 0 : Math.min(ap, materia.ap.at(-1)!));

  // Summons and other materia use different slots, so a change of kind takes it off.
  if (currentIndex === EMPTY_SLOT || isSummonMateriaIndex(currentIndex) !== isSummonMateriaIndex(nextIndex)) {
    clearMateriaEquipReferences(id);
  }

  fillMateriaRow(slot, nextIndex, known?.level ?? materiaLevelForAp(nextIndex, nextAp), nextAp);

  if (known && known.places.length === 1 && getInt(known.places[0], "uint32") === EMPTY_SLOT
    && !MATERIA_PLACES.some((place) => getInt(place.offset, "uint32") === id)) {
    setInt(known.places[0], "uint32", id);
  }

  syncMateriaOwners([id]);
}

export function changeWeaponRow(slot: number, nextIndex: number): void {
  const data = weaponDataOffset(slot);
  const id = getInt(weaponDetailOffset(slot) + ITEM_ID_SHIFT, "uint32");
  const currentIndex = getInt(data + WEAPON_DATA_INDEX_SHIFT, "uint32");

  if (currentIndex === nextIndex) return;
  if (nextIndex !== EMPTY_SLOT && !weaponList.some((entry) => entry.index === nextIndex)) {
    throw new Error(`Unknown weapon 0x${nextIndex.toString(16)}.`);
  }

  const holders = currentIndex === EMPTY_SLOT ? [] : charactersEquipping(id, [CHARACTER_WEAPON_OFFSET]);

  if (holders.length && (nextIndex === EMPTY_SLOT || holders.some((holder) => weaponOwnerCharacter(nextIndex) !== holder))) {
    throw new EquippedGearDeleteError("weapon", slot, holders);
  }

  const valueOffsets = Array.from({ length: (WEAPON_DATA_LENGTH - 8) / 4 }, (_, index) => data + 8 + index * 4);

  if (currentIndex !== EMPTY_SLOT) {
    memory().set(`weapon:${slot}:${currentIndex}`, valueOffsets.map((offset) => getInt(offset, "uint32")));
  }

  if (nextIndex === EMPTY_SLOT) {
    clearWeaponRow(slot);
    return;
  }

  fillWeaponRow(slot, nextIndex);

  const known = memory().get(`weapon:${slot}:${nextIndex}`) as number[] | undefined;
  known?.forEach((value, index) => setInt(valueOffsets[index], "uint32", value));
}

/** Characters wearing the armor or accessory in this row. */
export function itemRowWearers(slot: number): number[] {
  const row = itemSlotOffset(slot);
  const type = getInt(row + ITEM_TYPE_SHIFT, "uint8");

  if (type !== ITEM_TYPE_ARMOR && type !== ITEM_TYPE_ACCESSORY) return [];

  return charactersEquipping(
    getInt(row + ITEM_ID_SHIFT, "uint32"),
    [type === ITEM_TYPE_ARMOR ? CHARACTER_ARMOR_OFFSET : CHARACTER_ACCESSORY_OFFSET],
  );
}

export function changeItemRow(slot: number, nextIndex: number): void {
  const row = itemSlotOffset(slot);
  const currentIndex = getInt(row + ITEM_INDEX_SHIFT, "uint32");
  const currentType = getInt(row + ITEM_TYPE_SHIFT, "uint8");
  const quantity = getInt(row + ITEM_QUANTITY_SHIFT, "uint32");
  const item = itemList.find((entry) => entry.index === nextIndex);

  if (currentIndex === nextIndex) return;
  if (nextIndex !== EMPTY_SLOT && !item) throw new Error(`Unknown item 0x${nextIndex.toString(16)}.`);

  const wearers = itemRowWearers(slot);

  if (wearers.length && item?.type !== currentType) {
    throw new EquippedGearDeleteError("generic", slot, wearers);
  }

  if (currentIndex !== EMPTY_SLOT) {
    memory().set(`item:${slot}:${currentIndex}`, quantity);
  }

  if (!item) {
    clearItemRow(slot);
    return;
  }

  const known = memory().get(`item:${slot}:${nextIndex}`) as number | undefined;

  fillItemRow(slot, nextIndex, item.type, known ?? Math.max(1, Math.min(quantity, maxQuantity(item.type))));
}
