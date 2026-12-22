// Equipment inventory model
//
// A character's weapon/armor/accessory/summon fields (character stride 0x100, offsets
// 0xcc/0xd0/0xd8/0xd4) hold *instance IDs*, not item type indices. An instance ID
// identifies a row in the weapon or item inventory; that row then carries the type
// index (0x3e9 = Buster Sword, 0x7d0 = Metal Bracer, ...).
//
// Item rows are STACKS: one row = one type + a quantity, and several characters may
// legitimately hold the same instance ID when the row's quantity covers them. Verified
// across saves 001/005/009 on 2026-08-11 — e.g. row 0x186a0 (Valkyrian Bangle, qty 2)
// is equipped by two characters at once, row 0x188d1 (qty 3) by two, and no save ever
// has more characters equipping a row than its quantity. So "equipped count <= quantity"
// is the invariant to preserve, NOT "one character per row".
//
// Weapon rows have no quantity; each row is a single weapon instance.

import {
  EMPTY_SLOT as EMPTY,
  ITEM_ID_SHIFT,
  ITEM_INDEX_SHIFT,
  ITEM_QUANTITY_SHIFT,
  ITEM_RECORD_LENGTH,
  ITEM_SLOTS,
  ITEM_TYPE_SHIFT,
  WEAPON_DATA_ID_SHIFT,
  WEAPON_DATA_INDEX_SHIFT,
  WEAPON_DATA_LENGTH,
  WEAPON_SLOTS,
  itemSlotOffset,
  weaponDataOffset,
  weaponOwnerCharacter,
} from "./saveLayout";

export type EquipmentInventoryKind = "item" | "weapon";

export interface EquipmentInventoryRow {
  id: number;
  quantity: number;
  slot: number;
  /** Item category byte (+0x2) for generic item rows (e.g. 0x4 armor, 0x5 accessory). */
  type?: number;
  typeIndex: number;
}

export function scanEquipmentInventory(dataView: DataView, kind: EquipmentInventoryKind): EquipmentInventoryRow[] {
  const rows: EquipmentInventoryRow[] = [];

  if (kind === "weapon") {
    for (let slot = 0; slot < WEAPON_SLOTS; slot += 1) {
      const offset = weaponDataOffset(slot);

      if (offset + WEAPON_DATA_LENGTH > dataView.byteLength) {
        break;
      }

      const typeIndex = dataView.getUint32(offset + WEAPON_DATA_INDEX_SHIFT, true);

      if (typeIndex === EMPTY) {
        continue;
      }

      rows.push({
        id: dataView.getUint32(offset + WEAPON_DATA_ID_SHIFT, true),
        // Weapon rows carry no quantity; each row is one weapon instance.
        quantity: 1,
        slot,
        typeIndex,
      });
    }

    return rows;
  }

  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    const offset = itemSlotOffset(slot);

    if (offset + ITEM_RECORD_LENGTH > dataView.byteLength) {
      break;
    }

    const typeIndex = dataView.getUint32(offset + ITEM_INDEX_SHIFT, true);

    if (typeIndex === EMPTY) {
      continue;
    }

    rows.push({
      id: dataView.getUint32(offset + ITEM_ID_SHIFT, true),
      quantity: dataView.getUint32(offset + ITEM_QUANTITY_SHIFT, true),
      slot,
      type: dataView.getUint8(offset + ITEM_TYPE_SHIFT),
      typeIndex,
    });
  }

  return rows;
}

export function findEquipmentRowById(
  rows: readonly EquipmentInventoryRow[],
  instanceId: number,
): EquipmentInventoryRow | undefined {
  return instanceId === EMPTY ? undefined : rows.find((row) => row.id === instanceId);
}

export function resolveEquipmentTypeIndex(
  dataView: DataView,
  kind: EquipmentInventoryKind,
  instanceId: number,
): number | undefined {
  return findEquipmentRowById(scanEquipmentInventory(dataView, kind), instanceId)?.typeIndex;
}

/**
 * Which character a weapon type belongs to, or undefined when the index is outside the
 * known weapon range. Used to stop a loadout equipping Cloud's sword onto Barret.
 */
export function weaponOwnerCharacterId(typeIndex: number): number | undefined {
  return weaponOwnerCharacter(typeIndex);
}
