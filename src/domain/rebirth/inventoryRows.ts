/**
 * Writers for whole weapon, materia and item rows. An emptied row gets exactly the
 * bytes the game itself keeps in rows it never used (one identical pattern in all
 * 31 saves checked), so nothing of the old entry reaches the next one.
 */
import { getInt, setInt } from "../../core/byteOps";
import {
  CHARACTER_COUNT,
  CHARACTER_SUMMON_OFFSET,
  EMPTY_SLOT,
  EQUIPMENT_MATERIA_SLOTS,
  ITEM_ID_SHIFT,
  ITEM_INDEX_SHIFT,
  ITEM_ORDER_SHIFT,
  ITEM_QUANTITY_SHIFT,
  ITEM_SLOTS,
  ITEM_TYPE_EMPTY,
  ITEM_TYPE_MATERIA,
  ITEM_TYPE_SHIFT,
  ITEM_TYPE_WEAPON,
  MATERIA_DATA_AP_SHIFT,
  MATERIA_DATA_EQUIPPED_BY_SHIFT,
  MATERIA_DATA_ID_SHIFT,
  MATERIA_DATA_INDEX_SHIFT,
  MATERIA_DATA_LEVEL_SHIFT,
  MATERIA_SLOTS,
  MATERIA_UNEQUIPPED,
  WEAPON_DATA_ID_SHIFT,
  WEAPON_DATA_INDEX_SHIFT,
  WEAPON_DATA_LENGTH,
  WEAPON_DATA_SKILLS_SHIFT,
  WEAPON_SKILL_COUNT,
  WEAPON_SLOTS,
  characterMateriaSlotOffset,
  characterOffset,
  itemSlotOffset,
  materiaDataOffset,
  materiaDetailOffset,
  weaponDataOffset,
  weaponDetailOffset,
} from "./saveLayout";

/** Item, weapon and materia rows share this layout in their first table. */
function writeDetailRow(offset: number, type: number, index: number, quantity: number, order: number): void {
  setInt(offset + ITEM_TYPE_SHIFT, "uint8", type);
  setInt(offset + ITEM_INDEX_SHIFT, "uint32", index);
  setInt(offset + ITEM_QUANTITY_SHIFT, "uint32", quantity);
  setInt(offset + ITEM_ORDER_SHIFT, "uint32", order);
}

function clearDetailRow(offset: number): void {
  writeDetailRow(offset, ITEM_TYPE_EMPTY, EMPTY_SLOT, 0, 0);
}

/** Keeps the place an entry already has in the "obtained" order. */
function orderFor(offset: number, slots: number, offsetForSlot: (slot: number) => number): number {
  const current = getInt(offset + ITEM_ORDER_SHIFT, "uint32");

  if (current > 0) {
    return current;
  }

  let highest = 0;

  for (let slot = 0; slot < slots; slot += 1) {
    highest = Math.max(highest, getInt(offsetForSlot(slot) + ITEM_ORDER_SHIFT, "uint32"));
  }

  return highest + 1;
}

export function clearItemRow(slot: number): void {
  clearDetailRow(itemSlotOffset(slot));
}

export function fillItemRow(slot: number, itemIndex: number, itemType: number, quantity: number): void {
  const offset = itemSlotOffset(slot);

  writeDetailRow(offset, itemType, itemIndex, quantity, orderFor(offset, ITEM_SLOTS, itemSlotOffset));
}

/** The weapon's learned ability, chosen skills and everything else after id and type. */
function resetWeaponData(slot: number): void {
  const offset = weaponDataOffset(slot);

  for (let shift = WEAPON_DATA_INDEX_SHIFT + 4; shift < WEAPON_DATA_LENGTH; shift += 4) {
    const isSkill = shift >= WEAPON_DATA_SKILLS_SHIFT && shift < WEAPON_DATA_SKILLS_SHIFT + WEAPON_SKILL_COUNT * 4;
    setInt(offset + shift, "uint32", isSkill ? EMPTY_SLOT : 0);
  }
}

export function clearWeaponRow(slot: number): void {
  clearDetailRow(weaponDetailOffset(slot));
  resetWeaponData(slot);
  setInt(weaponDataOffset(slot) + WEAPON_DATA_ID_SHIFT, "uint32", EMPTY_SLOT);
  setInt(weaponDataOffset(slot) + WEAPON_DATA_INDEX_SHIFT, "uint32", EMPTY_SLOT);
}

/** Puts a new weapon, without learned ability or skills, into the row. */
export function fillWeaponRow(slot: number, weaponIndex: number): void {
  const detail = weaponDetailOffset(slot);

  resetWeaponData(slot);
  writeDetailRow(detail, ITEM_TYPE_WEAPON, weaponIndex, 1, orderFor(detail, WEAPON_SLOTS, weaponDetailOffset));
  setInt(weaponDataOffset(slot) + WEAPON_DATA_ID_SHIFT, "uint32", getInt(detail + ITEM_ID_SHIFT, "uint32"));
  setInt(weaponDataOffset(slot) + WEAPON_DATA_INDEX_SHIFT, "uint32", weaponIndex);
}

export function clearMateriaRow(slot: number): void {
  const data = materiaDataOffset(slot);

  clearDetailRow(materiaDetailOffset(slot));
  setInt(data + MATERIA_DATA_ID_SHIFT, "uint32", EMPTY_SLOT);
  setInt(data + MATERIA_DATA_INDEX_SHIFT, "uint32", EMPTY_SLOT);
  setInt(data + MATERIA_DATA_AP_SHIFT, "uint32", 0);
  setInt(data + MATERIA_DATA_LEVEL_SHIFT, "uint8", 1);
  setInt(data + MATERIA_DATA_EQUIPPED_BY_SHIFT, "uint8", MATERIA_UNEQUIPPED);
}

export function fillMateriaRow(slot: number, materiaIndex: number, level: number, ap: number, equippedBy = MATERIA_UNEQUIPPED): void {
  const detail = materiaDetailOffset(slot);
  const data = materiaDataOffset(slot);

  writeDetailRow(detail, ITEM_TYPE_MATERIA, materiaIndex, 1, orderFor(detail, MATERIA_SLOTS, materiaDetailOffset));
  setInt(data + MATERIA_DATA_ID_SHIFT, "uint32", getInt(detail + ITEM_ID_SHIFT, "uint32"));
  setInt(data + MATERIA_DATA_INDEX_SHIFT, "uint32", materiaIndex);
  setInt(data + MATERIA_DATA_AP_SHIFT, "uint32", ap);
  setInt(data + MATERIA_DATA_LEVEL_SHIFT, "uint8", level);
  setInt(data + MATERIA_DATA_EQUIPPED_BY_SHIFT, "uint8", equippedBy);
}

/** Characters whose equipment field(s) reference the given instance id. */
export function charactersEquipping(instanceId: number, fieldOffsets: readonly number[]): number[] {
  if (instanceId === EMPTY_SLOT) {
    return [];
  }

  return Array.from({ length: CHARACTER_COUNT }, (_, characterId) => characterId).filter((characterId) =>
    fieldOffsets.some((field) => getInt(characterOffset(characterId, field), "uint32") === instanceId));
}

export interface MateriaPlace {
  characterId: number;
  field: "armor" | "summon" | "weapon";
  offset: number;
}

/** Every weapon, armor and summon slot of the nine characters. */
export const MATERIA_PLACES: readonly MateriaPlace[] = Array.from({ length: CHARACTER_COUNT }, (_, characterId) => [
  ...(["weapon", "armor"] as const).flatMap((field) =>
    Array.from({ length: EQUIPMENT_MATERIA_SLOTS }, (_unused, slot) => ({
      characterId,
      field,
      offset: characterMateriaSlotOffset(characterId, field, slot),
    }))),
  { characterId, field: "summon" as const, offset: characterOffset(characterId, CHARACTER_SUMMON_OFFSET) },
]).flat();

/** Takes a materia out of every slot that holds it, except `keep`. */
export function clearMateriaEquipReferences(materiaId: number, keep?: (place: MateriaPlace) => boolean): void {
  if (materiaId === EMPTY_SLOT) {
    return;
  }

  for (const place of MATERIA_PLACES) {
    if (!keep?.(place) && getInt(place.offset, "uint32") === materiaId) {
      setInt(place.offset, "uint32", EMPTY_SLOT);
    }
  }
}
