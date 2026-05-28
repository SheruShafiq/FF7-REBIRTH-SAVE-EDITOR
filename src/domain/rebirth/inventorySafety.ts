import type { InventorySafetyIssue, InventorySafetyReport } from "../../core/model";
import { itemList } from "./resource";

const EMPTY = 0xffffffff;
const ITEM_BASE = 0x4fa68;
const ITEM_LENGTH = 0x20;
const ITEM_SLOTS = 0x3e8;
const QB_TYPE = 0x0d;
const TREASURE_TROVE_TYPE = 0x0e;

interface ItemSlotSnapshot {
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
  const originalBySlot = new Map(original.map((slot) => [slot.slot, slot]));
  const originalCounts = countByKey(original);
  const currentCounts = new Map<string, number>();

  for (const slot of current) {
    const known = itemByIndex.get(slot.index);
    const currentOccurrence = incrementCount(currentCounts, slotKey(slot));
    const isNewOccurrence = !originalView || currentOccurrence > (originalCounts.get(slotKey(slot)) || 0);

    if (!known) {
      issues.push(issue("error", "invalid-entry", slot, `Inventory slot ${slot.slot + 1} contains an unknown item index ${toHex(slot.index)}.`));
      continue;
    }

    if (known.type !== slot.type) {
      issues.push(
        issue(
          "error",
          "invalid-entry",
          slot,
          `Inventory slot ${slot.slot + 1} has ${known.name} stored as type ${toHex(slot.type)}, expected ${toHex(known.type)}.`,
        ),
      );
    }

    if (slot.quantity <= 0 && !isUnchangedZeroQuantity(slot, originalBySlot.get(slot.slot))) {
      issues.push(issue("error", "zero-quantity", slot, `Inventory slot ${slot.slot + 1} has ${known.name} with zero quantity.`));
    }

    if (isNewOccurrence && isQueenBloodBooster(slot)) {
      issues.push(
        issue(
          "warning",
          "qb-booster",
          slot,
          `${slot.name} is a Queen's Blood booster pack, not a card. Booster packs are progression-linked and should not be bulk-created.`,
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
        ),
      );
    }
  }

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

function scanItemSlots(view: DataView): ItemSlotSnapshot[] {
  const slots: ItemSlotSnapshot[] = [];

  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    const offset = ITEM_BASE + slot * ITEM_LENGTH;

    if (offset + ITEM_LENGTH > view.byteLength) {
      break;
    }

    const index = view.getUint32(offset + 0x8, true);

    if (index === EMPTY) {
      continue;
    }

    const item = itemByIndex.get(index);

    slots.push({
      index,
      name: item?.name ?? `Unknown ${toHex(index)}`,
      quantity: view.getUint32(offset + 0xc, true),
      slot,
      type: view.getUint8(offset + 0x2),
    });
  }

  return slots;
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

function isUnchangedZeroQuantity(current: ItemSlotSnapshot, original: ItemSlotSnapshot | undefined): boolean {
  return Boolean(
    original
    && original.index === current.index
    && original.type === current.type
    && original.quantity === current.quantity
    && current.quantity === 0,
  );
}

function issue(
  severity: InventorySafetyIssue["severity"],
  type: InventorySafetyIssue["type"],
  slot: ItemSlotSnapshot,
  message: string,
): InventorySafetyIssue {
  return {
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
