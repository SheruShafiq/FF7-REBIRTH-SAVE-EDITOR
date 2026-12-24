import {
  CHARACTER_COUNT,
  CHARACTER_WEAPON_OFFSET,
  WEAPON_DATA_ID_SHIFT,
  WEAPON_DATA_INDEX_SHIFT,
  WEAPON_SLOTS,
  characterOffset,
  weaponDataOffset,
} from "./saveLayout";

const EMPTY = 0xffffffff;

/** Which characters carry the weapon in each inventory row (rows nobody carries are left out). */
export function readWeaponWearers(view: DataView): Map<number, number[]> {
  const slotById = new Map<number, number>();
  for (let slot = 0; slot < WEAPON_SLOTS; slot += 1) {
    const offset = weaponDataOffset(slot);
    if (view.getUint32(offset + WEAPON_DATA_INDEX_SHIFT, true) !== EMPTY) {
      slotById.set(view.getUint32(offset + WEAPON_DATA_ID_SHIFT, true), slot);
    }
  }

  const wearers = new Map<number, number[]>();
  for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
    const slot = slotById.get(view.getUint32(characterOffset(characterId, CHARACTER_WEAPON_OFFSET), true));
    if (slot !== undefined) wearers.set(slot, [...(wearers.get(slot) ?? []), characterId]);
  }
  return wearers;
}
