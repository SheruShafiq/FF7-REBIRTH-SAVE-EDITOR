import { getInt, setInt } from "../../core/byteOps";
import { updateResources } from "../../core/editorContext";
import type { BulkAddCategory, BulkAddCategoryDefinition, BulkAddOptions, BulkAddResult } from "../../core/model";
import { invalidateInventoryCaches } from "./hooks";
import { itemList, materiaList, weaponList } from "./resource";
import {
  CHARACTER_ACCESSORY_OFFSET,
  CHARACTER_ARMOR_OFFSET,
  CHARACTER_COUNT,
  CHARACTER_SUMMON_OFFSET,
  CHARACTER_WEAPON_OFFSET,
  EMPTY_SLOT as EMPTY,
  EQUIPMENT_MATERIA_SLOTS,
  ITEM_ID_SHIFT,
  ITEM_SLOTS,
  ITEM_TYPE_ACCESSORY,
  ITEM_TYPE_ARMOR,
  MATERIA_SLOTS,
  WEAPON_SLOTS,
  characterMateriaSlotOffset,
  characterOffset,
  itemSlotOffset,
  materiaDataOffset,
  materiaDetailOffset,
  weaponDataOffset,
  weaponDetailOffset,
} from "./saveLayout";

const GENERIC_ITEM_MAX = 99;
const TOKEN_ITEM_MAX = 9_999_999;

/** Message used when a delete is refused because a character has the entry equipped. */
export const EQUIPPED_GEAR_DELETE_MESSAGE = "This gear is equipped by a character. Unequip it in game (or equip something else) before deleting it.";

/**
 * Thrown by `deleteInventoryEntry` when the weapon, armor, or accessory is
 * currently equipped. Deleting it would leave the character's equipment field
 * pointing at a removed row (the game expects a weapon to always be equipped).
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

export type InventoryEntryKind = "generic" | "materia" | "weapon";

export interface AddInventoryEntryOptions {
  index: number;
  itemType?: number;
  kind: InventoryEntryKind;
  materiaLevelMode?: "max" | "specific";
  materiaTargetLevel?: number;
  quantity?: number;
}

export interface DeleteInventoryEntryOptions {
  kind: InventoryEntryKind;
  slot: number;
}

export interface InventoryMutationResult extends BulkAddResult {
  deleted: number;
  slot?: number;
}

export const bulkAddCategories: BulkAddCategoryDefinition[] = [
  { id: "weapons", label: "Weapons", kind: "weapons" },
  { id: "materia", label: "Materia", kind: "materia" },
  { id: "items", label: "Items", kind: "generic", itemType: 0x0 },
  { id: "materials", label: "Materials", kind: "generic", itemType: 0x1 },
  { id: "keyItems", label: "Key Items", kind: "generic", itemType: 0x2 },
  { id: "armor", label: "Armor", kind: "generic", itemType: 0x4 },
  { id: "accessories", label: "Accessories", kind: "generic", itemType: 0x5 },
  { id: "tradingTokens", label: "Trading Tokens", kind: "generic", itemType: 0x8 },
  { id: "outfits", label: "Outfits", kind: "generic", itemType: 0x9 },
  { id: "transmuterChips", label: "Transmuter Chips", kind: "generic", itemType: 0xa },
  { id: "foliosManuscripts", label: "Folios & Manuscripts", kind: "generic", itemType: 0xb },
  { id: "chocoboGear", label: "Chocobo Gear", kind: "generic", itemType: 0xc },
  { id: "queensBloodCards", label: "Queen's Blood Cards", kind: "generic", itemType: 0xd, risk: "guarded" },
  {
    disabledReason: "Treasure Trove trophies are cross-checked by minigame and challenge progression, so bulk creation is blocked until trophy dependencies are mapped.",
    id: "treasureTrove",
    label: "Treasure Trove",
    kind: "generic",
    itemType: 0xe,
    risk: "blocked",
  },
];

export function bulkAdd(options: BulkAddOptions): BulkAddResult {
  const result = createResult();
  const category = bulkAddCategories.find((entry) => entry.id === options.category);

  if (!category) {
    result.skippedInvalid += 1;
    result.messages.push("Unknown bulk add category.");
    return result;
  }

  const copies = normalizeCopies(options);

  if (category.kind === "weapons") {
    addWeapons(copies, options.allowDuplicates, result);
  } else if (category.kind === "materia") {
    addMateria(copies, options, result);
  } else {
    addGenericItems(category.itemType!, copies, options.allowDuplicates, result);
  }

  refreshInventoryResources();
  summarizeResult(category.label, result);

  return result;
}

export function getInventorySnapshot() {
  return {
    items: scanGenericItemSlots(),
    materia: scanMateriaSlots(),
    weapons: scanWeaponSlots(),
  };
}

export function addInventoryEntry(options: AddInventoryEntryOptions): InventoryMutationResult {
  const result = createMutationResult();

  if (options.kind === "weapon") {
    const weapon = weaponList.find((entry) => entry.index === options.index);

    if (!weapon) {
      result.skippedInvalid += 1;
      result.messages.push("Unknown weapon.");
      return result;
    }

    const slot = findEmptyWeaponSlot();

    if (slot === -1) {
      result.skippedNoSpace += 1;
      result.messages.push("No empty weapon slots are available.");
      return result;
    }

    writeWeaponSlot(slot, weapon.index);
    result.added = 1;
    result.slot = slot;
    refreshInventoryResources();
    return result;
  }

  if (options.kind === "materia") {
    const materia = materiaList.find((entry) => entry.index === options.index);

    if (!materia) {
      result.skippedInvalid += 1;
      result.messages.push("Unknown materia.");
      return result;
    }

    const slot = findEmptyMateriaSlot();

    if (slot === -1) {
      result.skippedNoSpace += 1;
      result.messages.push("No empty materia slots are available.");
      return result;
    }

    const level = options.materiaLevelMode === "max"
      ? materia.ap.length
      : clamp(Math.floor(options.materiaTargetLevel || 1), 1, materia.ap.length);
    const ap = materia.ap[level - 1] ?? 0;

    writeMateriaSlot(slot, materia.index, level, ap);
    result.added = 1;
    result.slot = slot;
    refreshInventoryResources();
    return result;
  }

  const item = itemList.find((entry) => entry.index === options.index);
  const itemType = options.itemType ?? item?.type;

  if (!item || itemType === undefined || item.type !== itemType) {
    result.skippedInvalid += 1;
    result.messages.push("Unknown item.");
    return result;
  }

  if (itemType === 0xe || !isBulkSafeGenericItem(itemType, item.name)) {
    result.skippedInvalid += 1;
    result.messages.push(`${item.name} is guarded and cannot be added by the single-entry tool yet.`);
    return result;
  }

  const quantity = clamp(Math.floor(options.quantity || 1), 1, itemType === 0x8 ? TOKEN_ITEM_MAX : GENERIC_ITEM_MAX);
  const existing = scanGenericItemSlots().find((slot) => slot.index === item.index && slot.type === itemType);

  if (existing) {
    const max = itemType === 0x8 ? TOKEN_ITEM_MAX : GENERIC_ITEM_MAX;
    const nextQuantity = clamp(existing.quantity + quantity, 0, max);

    if (nextQuantity === existing.quantity) {
      result.skippedInvalid += 1;
      result.messages.push(`${item.name} is already at the maximum quantity.`);
      return result;
    }

    setInt(itemOffset(existing.slot, 0xc), "uint32", nextQuantity);
    result.updated = 1;
    result.slot = existing.slot;
  } else {
    const slot = findEmptyGenericItemSlot();

    if (slot === -1) {
      result.skippedNoSpace += 1;
      result.messages.push("No empty item slots are available.");
      return result;
    }

    writeGenericItemSlot(slot, item.index, item.type, quantity);
    result.added = 1;
    result.slot = slot;
  }

  refreshInventoryResources();
  return result;
}

export function deleteInventoryEntry(options: DeleteInventoryEntryOptions): InventoryMutationResult {
  const result = createMutationResult();

  if (options.kind === "weapon") {
    if (options.slot < 0 || options.slot >= WEAPON_SLOTS || getInt(weaponDataOffset(options.slot) + 0x4, "uint32") === EMPTY) {
      result.skippedInvalid += 1;
      result.messages.push("No weapon exists in that slot.");
      return result;
    }

    assertNotEquipped("weapon", options.slot, getInt(weaponDataOffset(options.slot), "uint32"), [CHARACTER_WEAPON_OFFSET]);
    clearWeaponSlot(options.slot);
    result.deleted = 1;
    result.slot = options.slot;
    refreshInventoryResources();
    return result;
  }

  if (options.kind === "materia") {
    if (options.slot < 0 || options.slot >= MATERIA_SLOTS || getInt(materiaDataOffset(options.slot) + 0x4, "uint32") === EMPTY) {
      result.skippedInvalid += 1;
      result.messages.push("No materia exists in that slot.");
      return result;
    }

    clearMateriaEquipReferences(getInt(materiaDataOffset(options.slot), "uint32"));
    clearMateriaSlot(options.slot);
    result.deleted = 1;
    result.slot = options.slot;
    refreshInventoryResources();
    return result;
  }

  if (options.slot < 0 || options.slot >= ITEM_SLOTS || getInt(itemOffset(options.slot, 0x8), "uint32") === EMPTY) {
    result.skippedInvalid += 1;
    result.messages.push("No item exists in that slot.");
    return result;
  }

  const itemType = getInt(itemOffset(options.slot, 0x2), "uint8");

  if (itemType === ITEM_TYPE_ARMOR || itemType === ITEM_TYPE_ACCESSORY) {
    assertNotEquipped(
      "generic",
      options.slot,
      getInt(itemOffset(options.slot, ITEM_ID_SHIFT), "uint32"),
      [itemType === ITEM_TYPE_ARMOR ? CHARACTER_ARMOR_OFFSET : CHARACTER_ACCESSORY_OFFSET],
    );
  }

  clearGenericItemSlot(options.slot);
  result.deleted = 1;
  result.slot = options.slot;
  refreshInventoryResources();
  return result;
}

function addWeapons(copies: number, allowDuplicates: boolean, result: BulkAddResult): void {
  for (const weapon of weaponList) {
    if (!allowDuplicates && scanWeaponSlots().some((slot) => slot.index === weapon.index)) {
      result.skippedExisting += 1;
      continue;
    }

    for (let copy = 0; copy < copies; copy += 1) {
      const slot = findEmptyWeaponSlot();

      if (slot === -1) {
        result.skippedNoSpace += 1;
        continue;
      }

      writeWeaponSlot(slot, weapon.index);
      result.added += 1;
    }
  }
}

function addMateria(copies: number, options: BulkAddOptions, result: BulkAddResult): void {
  for (const materia of materiaList) {
    if (!options.allowDuplicates && scanMateriaSlots().some((slot) => slot.index === materia.index)) {
      result.skippedExisting += 1;
      continue;
    }

    const level = options.materiaLevelMode === "max" ? materia.ap.length : clamp(options.materiaTargetLevel, 1, materia.ap.length);
    const ap = materia.ap[level - 1] ?? 0;

    for (let copy = 0; copy < copies; copy += 1) {
      const slot = findEmptyMateriaSlot();

      if (slot === -1) {
        result.skippedNoSpace += 1;
        continue;
      }

      writeMateriaSlot(slot, materia.index, level, ap);
      result.added += 1;
    }
  }
}

function addGenericItems(itemType: number, copies: number, allowDuplicates: boolean, result: BulkAddResult): void {
  if (itemType === 0xe) {
    result.skippedInvalid += 1;
    result.messages.push("Treasure Trove bulk add is blocked because trophy records are validated against game progression.");
    return;
  }

  const candidates = itemList.filter((item) => item.type === itemType && isBulkSafeGenericItem(itemType, item.name));

  for (const item of candidates) {
    const existing = scanGenericItemSlots().find((slot) => slot.index === item.index);

    if (existing) {
      if (!allowDuplicates) {
        result.skippedExisting += 1;
      } else {
        const max = itemType === 0x8 ? TOKEN_ITEM_MAX : GENERIC_ITEM_MAX;
        const nextQuantity = clamp(existing.quantity + copies, 0, max);

        if (nextQuantity === existing.quantity) {
          result.skippedInvalid += 1;
        } else {
          setInt(itemOffset(existing.slot, 0xc), "uint32", nextQuantity);
          result.updated += 1;
        }
      }

      continue;
    }

    const slot = findEmptyGenericItemSlot();

    if (slot === -1) {
      result.skippedNoSpace += 1;
      continue;
    }

    writeGenericItemSlot(slot, item.index, item.type, allowDuplicates ? copies : 1);
    result.added += 1;
  }
}

function isBulkSafeGenericItem(itemType: number, name: string): boolean {
  if (itemType === 0xd) {
    return /^Card\s+\d+:/u.test(name);
  }

  return true;
}

// Adding Queen's Blood cards deliberately does NOT touch opponent progress.
// An earlier version marked all 30 opponents defeated and overwrote the
// defeated counter on every card add. Real saves own cards with only some
// opponents beaten (e.g. 34 cards / 9 opponents), so that side effect was not
// needed for cards to appear and silently destroyed the player's progress. Use
// the explicit "Queen's Blood: All Players Defeated" preset to set those flags.

function writeGenericItemSlot(slot: number, itemIndex: number, itemType: number, quantity: number): void {
  const max = itemType === 0x8 ? TOKEN_ITEM_MAX : GENERIC_ITEM_MAX;
  const offset = itemSlotOffset(slot);

  setInt(offset + 0x2, "uint8", itemType);
  setInt(offset + 0x8, "uint32", itemIndex);
  setInt(offset + 0xc, "uint32", clamp(quantity, 0, max));
  setInt(offset + 0x10, "uint32", nextGenericItemOrder());
}

function writeWeaponSlot(slot: number, weaponIndex: number): void {
  const detailOffset = weaponDetailOffset(slot);
  const dataOffset = weaponDataOffset(slot);
  const id = getInt(detailOffset + 0x4, "uint32");

  setInt(detailOffset + 0x2, "uint8", 0x3);
  setInt(detailOffset + 0x8, "uint32", weaponIndex);
  setInt(detailOffset + 0xc, "uint32", 1);
  setInt(detailOffset + 0x10, "uint32", nextWeaponOrder());
  setInt(dataOffset, "uint32", id);
  setInt(dataOffset + 0x4, "uint32", weaponIndex);
}

function writeMateriaSlot(slot: number, materiaIndex: number, level: number, ap: number): void {
  const detailOffset = materiaDetailOffset(slot);
  const dataOffset = materiaDataOffset(slot);
  const id = getInt(detailOffset + 0x4, "uint32");

  setInt(detailOffset + 0x2, "uint8", 0x6);
  setInt(detailOffset + 0x8, "uint32", materiaIndex);
  setInt(detailOffset + 0xc, "uint32", 1);
  setInt(detailOffset + 0x10, "uint32", nextMateriaOrder());
  setInt(dataOffset, "uint32", id);
  setInt(dataOffset + 0x4, "uint32", materiaIndex);
  setInt(dataOffset + 0x8, "uint32", ap);
  setInt(dataOffset + 0x10, "uint8", level);
  setInt(dataOffset + 0x11, "uint8", 0x10);
}

function clearGenericItemSlot(slot: number): void {
  setInt(itemOffset(slot, 0x2), "uint8", 0xff);
  setInt(itemOffset(slot, 0x8), "uint32", EMPTY);
  setInt(itemOffset(slot, 0xc), "uint32", 0);
  setInt(itemOffset(slot, 0x10), "uint32", 0);
}

function clearWeaponSlot(slot: number): void {
  const detailOffset = weaponDetailOffset(slot);
  const dataOffset = weaponDataOffset(slot);

  setInt(detailOffset + 0x2, "uint8", 0xff);
  setInt(detailOffset + 0x8, "uint32", EMPTY);
  setInt(detailOffset + 0xc, "uint32", 0);
  setInt(detailOffset + 0x10, "uint32", 0);
  setInt(dataOffset + 0x4, "uint32", EMPTY);
}

function clearMateriaSlot(slot: number): void {
  const detailOffset = materiaDetailOffset(slot);
  const dataOffset = materiaDataOffset(slot);

  setInt(detailOffset + 0x2, "uint8", 0xff);
  setInt(detailOffset + 0x8, "uint32", EMPTY);
  setInt(detailOffset + 0xc, "uint32", 0);
  setInt(detailOffset + 0x10, "uint32", 0);
  setInt(dataOffset + 0x4, "uint32", EMPTY);
  setInt(dataOffset + 0x8, "uint32", 0);
  setInt(dataOffset + 0x10, "uint8", 0);
  setInt(dataOffset + 0x11, "uint8", 0x10);
}

/** Characters whose equipment field(s) reference the given instance id. */
export function charactersEquipping(instanceId: number, fieldOffsets: readonly number[]): number[] {
  if (instanceId === EMPTY) {
    return [];
  }

  const holders: number[] = [];

  for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
    if (fieldOffsets.some((field) => getInt(characterOffset(characterId, field), "uint32") === instanceId)) {
      holders.push(characterId);
    }
  }

  return holders;
}

function assertNotEquipped(kind: InventoryEntryKind, slot: number, instanceId: number, fieldOffsets: readonly number[]): void {
  const holders = charactersEquipping(instanceId, fieldOffsets);

  if (holders.length > 0) {
    throw new EquippedGearDeleteError(kind, slot, holders);
  }
}

function clearMateriaEquipReferences(materiaId: number): void {
  if (materiaId === EMPTY) {
    return;
  }

  for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
    for (const container of ["weapon", "armor"] as const) {
      for (let slot = 0; slot < EQUIPMENT_MATERIA_SLOTS; slot += 1) {
        const offset = characterMateriaSlotOffset(characterId, container, slot);

        if (getInt(offset, "uint32") === materiaId) {
          setInt(offset, "uint32", EMPTY);
        }
      }
    }

    // A summon materia equipped in the summon slot is referenced the same way.
    const summonOffset = characterOffset(characterId, CHARACTER_SUMMON_OFFSET);

    if (getInt(summonOffset, "uint32") === materiaId) {
      setInt(summonOffset, "uint32", EMPTY);
    }
  }
}

function scanGenericItemSlots(): { index: number; quantity: number; slot: number; type: number }[] {
  const slots: { index: number; quantity: number; slot: number; type: number }[] = [];

  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    const index = getInt(itemOffset(slot, 0x8), "uint32");

    if (index !== EMPTY) {
      slots.push({
        index,
        quantity: getInt(itemOffset(slot, 0xc), "uint32"),
        slot,
        type: getInt(itemOffset(slot, 0x2), "uint8"),
      });
    }
  }

  return slots;
}

function scanWeaponSlots(): { index: number; slot: number }[] {
  const slots: { index: number; slot: number }[] = [];

  for (let slot = 0; slot < WEAPON_SLOTS; slot += 1) {
    const index = getInt(weaponDataOffset(slot) + 0x4, "uint32");

    if (index !== EMPTY) {
      slots.push({ index, slot });
    }
  }

  return slots;
}

function scanMateriaSlots(): { ap: number; index: number; level: number; slot: number }[] {
  const slots: { ap: number; index: number; level: number; slot: number }[] = [];

  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    const index = getInt(materiaDataOffset(slot) + 0x4, "uint32");

    if (index !== EMPTY) {
      slots.push({
        ap: getInt(materiaDataOffset(slot) + 0x8, "uint32"),
        index,
        level: getInt(materiaDataOffset(slot) + 0x10, "uint8"),
        slot,
      });
    }
  }

  return slots;
}

function findEmptyGenericItemSlot(): number {
  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    if (getInt(itemOffset(slot, 0x8), "uint32") === EMPTY) {
      return slot;
    }
  }

  return -1;
}

function findEmptyWeaponSlot(): number {
  for (let slot = 0; slot < WEAPON_SLOTS; slot += 1) {
    if (getInt(weaponDataOffset(slot) + 0x4, "uint32") === EMPTY) {
      return slot;
    }
  }

  return -1;
}

function findEmptyMateriaSlot(): number {
  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    if (getInt(materiaDataOffset(slot) + 0x4, "uint32") === EMPTY) {
      return slot;
    }
  }

  return -1;
}

function nextGenericItemOrder(): number {
  return nextOrder(ITEM_SLOTS, (slot) => itemOffset(slot, 0x10));
}

function nextWeaponOrder(): number {
  return nextOrder(WEAPON_SLOTS, (slot) => weaponDetailOffset(slot) + 0x10);
}

function nextMateriaOrder(): number {
  return nextOrder(MATERIA_SLOTS, (slot) => materiaDetailOffset(slot) + 0x10);
}

function nextOrder(slots: number, offsetForSlot: (slot: number) => number): number {
  let order = 0;

  for (let slot = 0; slot < slots; slot += 1) {
    order = Math.max(order, getInt(offsetForSlot(slot), "uint32"));
  }

  return order + 1;
}

export function prioritizeCategory(category: BulkAddCategory): { count: number } {
  void category;

  // Disabled pending diagnostics: user testing confirmed this order field does
  // not control the in-game battle or inventory presentation order.
  return { count: 0 };
}

function refreshInventoryResources(): void {
  invalidateInventoryCaches();
  updateResources("accessories");
  updateResources("armors");
  updateResources("equippableMateriaNames");
  updateResources("equippableWeaponNames");
  updateResources("inventoryItemNames");
  updateResources("inventoryMateriaNames");
  updateResources("inventoryWeaponNames");
  updateResources("summons");
}

function summarizeResult(label: string, result: BulkAddResult): void {
  result.messages.push(
    `${label}: ${result.added} added, ${result.updated} updated, ${result.skippedExisting} already owned, ${result.skippedNoSpace} skipped for space.`,
  );
}

function normalizeCopies(options: BulkAddOptions): number {
  if (!options.allowDuplicates) {
    return 1;
  }

  return clamp(Math.floor(options.copiesPerEntry || 1), 1, 99);
}

function itemOffset(slot: number, shift: number): number {
  return itemSlotOffset(slot) + shift;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createResult(): BulkAddResult {
  return {
    added: 0,
    messages: [],
    skippedExisting: 0,
    skippedInvalid: 0,
    skippedNoSpace: 0,
    updated: 0,
  };
}

function createMutationResult(): InventoryMutationResult {
  return {
    ...createResult(),
    deleted: 0,
  };
}
