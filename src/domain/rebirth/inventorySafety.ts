import type { InventorySafetyIssue, InventorySafetyReport } from "../../core/model";
import { findEquipmentProblems, type EquipmentProblemKind } from "./equipmentChecks";
import { RESERVED_ROWS } from "./inventoryRules";
import { characters, itemList, materias } from "./resource";
import {
  CHARACTER_ACCESSORY_OFFSET,
  CHARACTER_ARMOR_OFFSET,
  CHARACTER_COUNT,
  CHARACTER_STRIDE,
  CHARACTER_SUMMON_OFFSET,
  CHARACTER_WEAPON_OFFSET,
  EMPTY_SLOT as EMPTY,
  EQUIPMENT_MATERIA_SLOTS,
  ITEM_ID_SHIFT,
  ITEM_INDEX_SHIFT,
  ITEM_QUANTITY_SHIFT,
  ITEM_RECORD_LENGTH as ITEM_LENGTH,
  ITEM_SLOTS,
  ITEM_TYPE_ACCESSORY,
  ITEM_TYPE_ARMOR,
  ITEM_TYPE_QUEENS_BLOOD as QB_TYPE,
  ITEM_TYPE_SHIFT,
  ITEM_TYPE_TREASURE_TROVE as TREASURE_TROVE_TYPE,
  MATERIA_DATA_ID_SHIFT,
  MATERIA_DATA_INDEX_SHIFT,
  MATERIA_DATA_LENGTH,
  MATERIA_SLOTS,
  WEAPON_DATA_ID_SHIFT,
  WEAPON_DATA_INDEX_SHIFT,
  WEAPON_DATA_LENGTH,
  WEAPON_SLOTS,
  characterMateriaSlotOffset,
  characterOffset,
  itemSlotOffset,
  materiaDataOffset,
  weaponDataOffset,
} from "./saveLayout";

interface ItemSlotSnapshot {
  id: number;
  index: number;
  name: string;
  quantity: number;
  slot: number;
  type: number;
}

const itemByIndex = new Map(itemList.map((item) => [item.index, item]));

export function validateInventorySafety(currentView: DataView, originalView?: DataView): InventorySafetyReport {
  const issues: InventorySafetyIssue[] = [];
  const current = scanItemSlots(currentView);
  const original = originalView ? scanItemSlots(originalView) : [];
  const originalCounts = countByKey(original);
  const currentCounts = new Map<string, number>();

  for (const slot of current) {
    const known = itemByIndex.get(slot.index);
    const currentOccurrence = incrementCount(currentCounts, slotKey(slot));
    const isNewOccurrence = !originalView || currentOccurrence > (originalCounts.get(slotKey(slot)) || 0);

    // Entries that were already in the opened file stay as they are: a later game
    // version may have items this list does not know yet.
    if (!known) {
      if (!isNewOccurrence) continue;

      issues.push(
        issue(
          "error",
          "invalid-entry",
          slot,
          `Inventory slot ${slot.slot + 1} contains an unknown item index ${toHex(slot.index)}.`,
          [toHex(slot.index)],
        ),
      );
      continue;
    }

    if (isNewOccurrence && known.type !== slot.type) {
      issues.push(
        issue(
          "error",
          "invalid-entry",
          slot,
          `Inventory slot ${slot.slot + 1} has ${known.name} stored as type ${toHex(slot.type)}, expected ${toHex(known.type)}.`,
          [known.name, toHex(slot.type), toHex(known.type)],
        ),
      );
    }

    if (isNewOccurrence && isQueenBloodBooster(slot)) {
      issues.push(
        issue(
          "warning",
          "qb-booster",
          slot,
          `${slot.name} is a Queen's Blood booster pack, not a card. Booster packs are progression-linked and should not be bulk-created.`,
          [slot.name],
        ),
      );
    }

    if (isNewOccurrence && slot.type === TREASURE_TROVE_TYPE) {
      issues.push(
        issue(
          "warning",
          "treasure-trove",
          slot,
          `${slot.name} is a Treasure Trove trophy. The game may cross-check trophies against minigame and challenge records.`,
          [slot.name],
        ),
      );
    }
  }

  issues.push(...findDanglingEquipmentReferences(currentView, current, originalView));
  issues.push(...findNewEquipmentProblems(currentView, originalView));
  issues.push(...findUnknownMateria(currentView, originalView));
  issues.push(...findCrowdedTables(currentView, originalView));

  if (current.length >= ITEM_SLOTS) {
    issues.push({
      message: "The item inventory table has no empty slots. Additional item edits may fail or overwrite data unless space is freed first.",
      severity: "warning",
      type: "capacity",
    });
  }

  const errors = issues.filter((entry) => entry.severity === "error");
  const warnings = issues.filter((entry) => entry.severity === "warning");

  return {
    errors,
    issues,
    safe: errors.length === 0 && warnings.length === 0,
    warnings,
  };
}

const BLOCKING_PROBLEMS: readonly EquipmentProblemKind[] = ["materiaTwice", "noWeapon", "wrongMateriaKind", "wrongWeapon"];

/** Reports only what changed since the file was opened, so odd but untouched saves can still be saved. */
function findNewEquipmentProblems(view: DataView, originalView?: DataView): InventorySafetyIssue[] {
  const known = new Set(originalView ? findEquipmentProblems(originalView).map((problem) => problem.key) : []);

  return findEquipmentProblems(view)
    .filter((problem) => !known.has(problem.key))
    .map((problem) => {
      const character = characters[problem.characterId] ?? "?";

      return {
        details: [character, problem.item],
        message: `${character}: ${problem.item} (${problem.kind})`,
        messageKey: `app.inventorySafety.equipment.${problem.kind}`,
        messageParams: { character, item: problem.item },
        severity: BLOCKING_PROBLEMS.includes(problem.kind) ? "error" as const : "warning" as const,
        type: "equipment" as const,
      };
    });
}

function countRows(view: DataView, rows: number, indexOffset: (slot: number) => number): Map<number, number> {
  const counts = new Map<number, number>();

  for (let slot = 0; slot < rows; slot += 1) {
    const offset = indexOffset(slot);

    if (offset + 4 > view.byteLength) break;

    const index = view.getUint32(offset, true);

    if (index !== EMPTY) counts.set(index, (counts.get(index) ?? 0) + 1);
  }

  return counts;
}

const materiaRows = (view: DataView) => countRows(view, MATERIA_SLOTS, (slot) => materiaDataOffset(slot) + MATERIA_DATA_INDEX_SHIFT);
const weaponRows = (view: DataView) => countRows(view, WEAPON_SLOTS, (slot) => weaponDataOffset(slot) + WEAPON_DATA_INDEX_SHIFT);
const total = (counts: Map<number, number>) => [...counts.values()].reduce((sum, count) => sum + count, 0);

function findUnknownMateria(view: DataView, originalView?: DataView): InventorySafetyIssue[] {
  const original = originalView ? materiaRows(originalView) : new Map<number, number>();

  return [...materiaRows(view)]
    .filter(([index, count]) => materias[index] === undefined && count > (original.get(index) ?? 0))
    .map(([index]) => ({
      details: [toHex(index)],
      message: `The materia list contains an unknown materia ${toHex(index)}.`,
      messageKey: "app.inventorySafety.unknownMateria",
      messageParams: { index: toHex(index) },
      severity: "error" as const,
      type: "invalid-entry" as const,
    }));
}

/** The game needs a free row for every weapon or materia it hands out. */
function findCrowdedTables(view: DataView, originalView?: DataView): InventorySafetyIssue[] {
  return ([["weapons", weaponRows, WEAPON_SLOTS], ["materia", materiaRows, MATERIA_SLOTS]] as const)
    .filter(([, count, size]) => {
      const used = total(count(view));
      return size - used < RESERVED_ROWS && (!originalView || used > total(count(originalView)));
    })
    .map(([table, count, size]) => {
      const free = size - total(count(view));

      return {
        message: `Only ${free} free ${table} rows are left. The game may have no room for the next one you get.`,
        messageKey: `app.inventorySafety.crowded.${table}`,
        messageParams: { free },
        severity: "warning" as const,
        type: "capacity" as const,
      };
    });
}

function scanItemSlots(view: DataView): ItemSlotSnapshot[] {
  const slots: ItemSlotSnapshot[] = [];

  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    const offset = itemSlotOffset(slot);

    if (offset + ITEM_LENGTH > view.byteLength) {
      break;
    }

    const index = view.getUint32(offset + ITEM_INDEX_SHIFT, true);

    if (index === EMPTY) {
      continue;
    }

    const item = itemByIndex.get(index);

    slots.push({
      id: view.getUint32(offset + ITEM_ID_SHIFT, true),
      index,
      name: item?.name ?? `Unknown ${toHex(index)}`,
      quantity: view.getUint32(offset + ITEM_QUANTITY_SHIFT, true),
      slot,
      type: view.getUint8(offset + ITEM_TYPE_SHIFT),
    });
  }

  return slots;
}

interface EquipmentReferenceTargets {
  accessoryIds: Set<number>;
  armorIds: Set<number>;
  materiaIds: Set<number>;
  weaponIds: Set<number>;
}

interface EquipmentReference {
  characterId: number;
  field: "accessory" | "armor" | "armor materia" | "summon" | "weapon" | "weapon materia";
  instanceId: number;
  slot?: number;
}

/**
 * Every character equipment field must point at an existing inventory row:
 * weapon -> weapon data row, armor/accessory -> generic item row of that type,
 * summon and weapon/armor materia -> materia data row. A dangling reference is
 * what deleting equipped gear used to leave behind. References that were
 * already dangling in the original save are not reported (the user did not
 * cause them), which keeps the check from blocking odd-but-vanilla saves.
 */
function findDanglingEquipmentReferences(
  view: DataView,
  itemSlots: ItemSlotSnapshot[],
  originalView?: DataView,
): InventorySafetyIssue[] {
  if (view.byteLength < CHARACTER_COUNT * CHARACTER_STRIDE) {
    return [];
  }

  const current = collectDanglingReferences(view, collectReferenceTargets(view, itemSlots));

  if (!current.length) {
    return [];
  }

  const originalKeys = originalView && originalView.byteLength >= CHARACTER_COUNT * CHARACTER_STRIDE
    ? new Set(
      collectDanglingReferences(originalView, collectReferenceTargets(originalView, scanItemSlots(originalView)))
        .map(referenceKey),
    )
    : new Set<string>();

  return current
    .filter((reference) => !originalKeys.has(referenceKey(reference)))
    .map((reference) => {
      const name = characters[reference.characterId] || `Character ${reference.characterId}`;
      const where = reference.slot === undefined ? reference.field : `${reference.field} slot ${reference.slot + 1}`;

      return {
        details: [name, where, toHex(reference.instanceId)],
        message: `${name}'s ${where} points at ${toHex(reference.instanceId)}, which no longer exists in the inventory. Re-equip that slot before saving.`,
        severity: "error" as const,
        type: "dangling-equipment" as const,
      };
    });
}

function collectReferenceTargets(view: DataView, itemSlots: ItemSlotSnapshot[]): EquipmentReferenceTargets {
  const weaponIds = new Set<number>();
  const materiaIds = new Set<number>();

  for (let slot = 0; slot < WEAPON_SLOTS; slot += 1) {
    const offset = weaponDataOffset(slot);

    if (offset + WEAPON_DATA_LENGTH > view.byteLength) {
      break;
    }

    if (view.getUint32(offset + WEAPON_DATA_INDEX_SHIFT, true) !== EMPTY) {
      weaponIds.add(view.getUint32(offset + WEAPON_DATA_ID_SHIFT, true));
    }
  }

  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    const offset = materiaDataOffset(slot);

    if (offset + MATERIA_DATA_LENGTH > view.byteLength) {
      break;
    }

    if (view.getUint32(offset + MATERIA_DATA_INDEX_SHIFT, true) !== EMPTY) {
      materiaIds.add(view.getUint32(offset + MATERIA_DATA_ID_SHIFT, true));
    }
  }

  return {
    accessoryIds: new Set(itemSlots.filter((slot) => slot.type === ITEM_TYPE_ACCESSORY).map((slot) => slot.id)),
    armorIds: new Set(itemSlots.filter((slot) => slot.type === ITEM_TYPE_ARMOR).map((slot) => slot.id)),
    materiaIds,
    weaponIds,
  };
}

function collectDanglingReferences(view: DataView, targets: EquipmentReferenceTargets): EquipmentReference[] {
  const dangling: EquipmentReference[] = [];
  const check = (characterId: number, field: EquipmentReference["field"], offset: number, valid: Set<number>, slot?: number) => {
    const instanceId = view.getUint32(offset, true);

    if (instanceId !== EMPTY && !valid.has(instanceId)) {
      dangling.push({ characterId, field, instanceId, slot });
    }
  };

  for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
    check(characterId, "weapon", characterOffset(characterId, CHARACTER_WEAPON_OFFSET), targets.weaponIds);
    check(characterId, "armor", characterOffset(characterId, CHARACTER_ARMOR_OFFSET), targets.armorIds);
    check(characterId, "accessory", characterOffset(characterId, CHARACTER_ACCESSORY_OFFSET), targets.accessoryIds);
    check(characterId, "summon", characterOffset(characterId, CHARACTER_SUMMON_OFFSET), targets.materiaIds);

    for (let slot = 0; slot < EQUIPMENT_MATERIA_SLOTS; slot += 1) {
      check(characterId, "weapon materia", characterMateriaSlotOffset(characterId, "weapon", slot), targets.materiaIds, slot);
      check(characterId, "armor materia", characterMateriaSlotOffset(characterId, "armor", slot), targets.materiaIds, slot);
    }
  }

  return dangling;
}

function referenceKey(reference: EquipmentReference): string {
  return `${reference.characterId}:${reference.field}:${reference.slot ?? -1}:${reference.instanceId}`;
}

function isQueenBloodBooster(slot: ItemSlotSnapshot): boolean {
  return slot.type === QB_TYPE && /^QB Booster Pack:/u.test(slot.name);
}

function slotKey(slot: ItemSlotSnapshot): string {
  return `${slot.type}:${slot.index}`;
}

function countByKey(slots: ItemSlotSnapshot[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const slot of slots) {
    incrementCount(counts, slotKey(slot));
  }

  return counts;
}

function incrementCount(counts: Map<string, number>, key: string): number {
  const next = (counts.get(key) || 0) + 1;

  counts.set(key, next);

  return next;
}

function issue(
  severity: InventorySafetyIssue["severity"],
  type: InventorySafetyIssue["type"],
  slot: ItemSlotSnapshot,
  message: string,
  details?: string[],
): InventorySafetyIssue {
  return {
    details,
    itemIndex: slot.index,
    message,
    severity,
    slot: slot.slot,
    type,
  };
}

function toHex(value: number): string {
  return `0x${value.toString(16)}`;
}
