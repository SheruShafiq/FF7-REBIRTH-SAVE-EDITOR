/** What a normal game holds of each item type; the editor adds nothing beyond it. */
import {
  ITEM_TYPE_ACCESSORY,
  ITEM_TYPE_ARMOR,
  ITEM_TYPE_TRADING_TOKEN,
} from "./saveLayout";

const STACK_MAX = 99;
const TOKEN_MAX = 9_999_999;

/** Items (0x0), materials (0x1), armor and accessories stack. All other types are single pieces in every save seen. */
const STACKABLE_TYPES = new Set([0x0, 0x1, ITEM_TYPE_ARMOR, ITEM_TYPE_ACCESSORY, ITEM_TYPE_TRADING_TOKEN]);

/** Weapon and materia rows Bulk Add leaves free, so the game still has room for the next one it hands out. */
export const RESERVED_ROWS = 16;

export function isStackable(itemType: number): boolean {
  return STACKABLE_TYPES.has(itemType);
}

/** The most the editor adds up to. Stacks above it (raised by a mod) are never cut. */
export function maxQuantity(itemType: number): number {
  if (itemType === ITEM_TYPE_TRADING_TOKEN) return TOKEN_MAX;
  return isStackable(itemType) ? STACK_MAX : 1;
}
