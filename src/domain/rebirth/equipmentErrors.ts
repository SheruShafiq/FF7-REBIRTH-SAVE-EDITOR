export type InventoryEntryKind = "generic" | "materia" | "weapon";

/** Message used when a delete is refused because a character has the entry equipped. */
export const EQUIPPED_GEAR_DELETE_MESSAGE = "This gear is equipped by a character. Unequip it in game (or equip something else) before deleting it.";

/**
 * Thrown when a weapon, armor, or accessory that a character wears would be removed
 * or turned into something they cannot wear. That would leave the character's
 * equipment field pointing at a missing or impossible row.
 */
export class EquippedGearDeleteError extends Error {
  readonly characterIds: number[];
  readonly kind: InventoryEntryKind;
  readonly slot: number;

  constructor(kind: InventoryEntryKind, slot: number, characterIds: number[]) {
    super(EQUIPPED_GEAR_DELETE_MESSAGE);
    this.name = "EquippedGearDeleteError";
    this.characterIds = characterIds;
    this.kind = kind;
    this.slot = slot;
  }
}
