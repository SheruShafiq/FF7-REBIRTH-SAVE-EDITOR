/**
 * Equipping from the Party page. A piece of gear is recorded in two places: the
 * character's own field, and (for materia and summons) an owner mark on the materia
 * row. In every save the game wrote, both agree, each materia sits in one slot, a
 * weapon belongs to its character and no stack is worn more often than it is owned.
 */
import { getActiveDataView, getInt, setInt } from "../../core/byteOps";
import type { Resource } from "../../core/types";
import { resolveEquipmentTypeIndex } from "./equipmentInventory";
import { getEquipmentMateriaSlotInfo } from "./equipmentMateriaSlots";
import { MATERIA_PLACES, charactersEquipping, clearMateriaEquipReferences } from "./inventoryRows";
import { characters, itemList, materias, weapons } from "./resource";
import {
  CHARACTER_ACCESSORY_OFFSET,
  CHARACTER_ARMOR_OFFSET,
  CHARACTER_SUMMON_OFFSET,
  CHARACTER_WEAPON_OFFSET,
  EMPTY_SLOT,
  ITEM_ID_SHIFT,
  ITEM_INDEX_SHIFT,
  ITEM_QUANTITY_SHIFT,
  ITEM_SLOTS,
  ITEM_TYPE_ACCESSORY,
  ITEM_TYPE_ARMOR,
  ITEM_TYPE_SHIFT,
  MATERIA_DATA_EQUIPPED_BY_SHIFT,
  MATERIA_DATA_ID_SHIFT,
  MATERIA_DATA_INDEX_SHIFT,
  MATERIA_SLOTS,
  MATERIA_UNEQUIPPED,
  WEAPON_DATA_ID_SHIFT,
  WEAPON_DATA_INDEX_SHIFT,
  WEAPON_SLOTS,
  characterMateriaSlotOffset,
  characterOffset,
  isSummonMateriaIndex,
  itemSlotOffset,
  materiaDataOffset,
  weaponDataOffset,
  weaponOwnerCharacter,
} from "./saveLayout";

export interface EquipField {
  characterId: number;
  kind: "accessory" | "armor" | "armorMateria" | "summon" | "weapon" | "weaponMateria";
  offset: number;
}

/** Thrown when a character cannot wear the chosen gear; nothing is changed. */
export class EquipmentRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EquipmentRuleError";
  }
}

const GEAR_OFFSETS = {
  accessory: CHARACTER_ACCESSORY_OFFSET,
  armor: CHARACTER_ARMOR_OFFSET,
  summon: CHARACTER_SUMMON_OFFSET,
  weapon: CHARACTER_WEAPON_OFFSET,
} as const;

/** Reads schema ids such as "equip-armor-3" and "equip-weaponMateria-5-3" (slot, character). */
export function parseEquipField(id: string): EquipField | undefined {
  const match = /^equip-(weapon|armor|accessory|summon|weaponMateria|armorMateria)(?:-(\d))?-(\d+)$/.exec(id);

  if (!match) {
    return undefined;
  }

  const kind = match[1] as EquipField["kind"];
  const characterId = Number(match[3]);
  const offset = kind === "weaponMateria" || kind === "armorMateria"
    ? characterMateriaSlotOffset(characterId, kind === "weaponMateria" ? "weapon" : "armor", Number(match[2]))
    : characterOffset(characterId, GEAR_OFFSETS[kind]);

  return { characterId, kind, offset };
}

/** False for a materia slot that the character's weapon or armor cannot have. */
export function slotExists(field: EquipField): boolean {
  if (field.kind !== "weaponMateria" && field.kind !== "armorMateria") {
    return true;
  }

  const container = field.kind === "weaponMateria" ? "weapon" : "armor";
  const gear = getInt(characterOffset(field.characterId, GEAR_OFFSETS[container]), "uint32");
  const typeIndex = resolveEquipmentTypeIndex(getActiveDataView()!, container === "weapon" ? "weapon" : "item", gear);
  const slots = getEquipmentMateriaSlotInfo(container, typeIndex)?.totalSlots;
  const slot = (field.offset - characterMateriaSlotOffset(field.characterId, container, 0)) / 4;

  return slots === undefined || slot < slots;
}

interface Choice {
  id: number;
  name: string;
}

function weaponChoices(characterId: number): Choice[] {
  return Array.from({ length: WEAPON_SLOTS }, (_, slot) => {
    const index = getInt(weaponDataOffset(slot) + WEAPON_DATA_INDEX_SHIFT, "uint32");

    return index !== EMPTY_SLOT && weaponOwnerCharacter(index) === characterId
      ? { id: getInt(weaponDataOffset(slot) + WEAPON_DATA_ID_SHIFT, "uint32"), name: weapons[index] }
      : undefined;
  }).filter((choice) => choice !== undefined);
}

const itemNames = new Map(itemList.map((item) => [item.index, item.name]));

function itemChoices(kind: "accessory" | "armor", characterId: number): Choice[] {
  const wanted = kind === "armor" ? ITEM_TYPE_ARMOR : ITEM_TYPE_ACCESSORY;
  const choices: Choice[] = [];

  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    const row = itemSlotOffset(slot);
    const index = getInt(row + ITEM_INDEX_SHIFT, "uint32");

    if (index === EMPTY_SLOT || getInt(row + ITEM_TYPE_SHIFT, "uint8") !== wanted) continue;

    const id = getInt(row + ITEM_ID_SHIFT, "uint32");
    const wornByOthers = charactersEquipping(id, [GEAR_OFFSETS[kind]]).filter((holder) => holder !== characterId).length;

    if (getInt(row + ITEM_QUANTITY_SHIFT, "uint32") > wornByOthers) {
      choices.push({ id, name: itemNames.get(index) ?? `0x${index.toString(16)}` });
    }
  }

  return choices;
}

function materiaRows(summons: boolean): (Choice & { slot: number })[] {
  const rows: (Choice & { slot: number })[] = [];

  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    const index = getInt(materiaDataOffset(slot) + MATERIA_DATA_INDEX_SHIFT, "uint32");

    if (index !== EMPTY_SLOT && isSummonMateriaIndex(index) === summons) {
      rows.push({ id: getInt(materiaDataOffset(slot) + MATERIA_DATA_ID_SHIFT, "uint32"), name: materias[index], slot });
    }
  }

  return rows;
}

/**
 * What this field can hold: gear the character may wear and materia nobody uses, plus
 * what it holds now. Choosing from this list never takes anything from anyone, so
 * stepping through it with the arrow keys leaves no trace once you step back.
 */
export function equipChoices(field: EquipField): Resource {
  const current = getInt(field.offset, "uint32");
  let choices: Choice[];

  if (field.kind === "weapon") {
    choices = weaponChoices(field.characterId);
  } else if (field.kind === "armor" || field.kind === "accessory") {
    choices = itemChoices(field.kind, field.characterId);
  } else {
    const canHold = slotExists(field);
    const worn = new Set(MATERIA_PLACES.map((place) => getInt(place.offset, "uint32")));
    choices = materiaRows(field.kind === "summon").filter((choice) => choice.id === current || (canHold && !worn.has(choice.id)));
  }

  const resource: Resource = Object.fromEntries(choices.map((choice) => [choice.id, choice.name]));

  if (current !== EMPTY_SLOT && resource[current] === undefined) {
    resource[current] = currentName(field.kind, current);
  }

  if (current === EMPTY_SLOT || (field.kind !== "weapon" && field.kind !== "armor")) {
    resource[EMPTY_SLOT] = "-";
  }

  return resource;
}

function currentName(kind: EquipField["kind"], id: number): string {
  if (kind !== "weapon" && kind !== "armor" && kind !== "accessory") {
    const row = [...materiaRows(true), ...materiaRows(false)].find((entry) => entry.id === id);
    if (row) return row.name;
  }

  return `0x${id.toString(16)}`;
}

export function equip(field: EquipField, id: number): void {
  const previous = getInt(field.offset, "uint32");
  const who = characters[field.characterId];

  if (id === previous) {
    return;
  }

  if (field.kind === "weapon" || field.kind === "armor") {
    if (id === EMPTY_SLOT) {
      throw new EquipmentRuleError(`${who} must keep ${field.kind === "weapon" ? "a weapon" : "an armor"} equipped.`);
    }
  }

  if (field.kind === "weapon" || field.kind === "armor" || field.kind === "accessory") {
    if (id !== EMPTY_SLOT) {
      const choices = field.kind === "weapon" ? weaponChoices(field.characterId) : itemChoices(field.kind, field.characterId);

      if (!choices.some((choice) => choice.id === id)) {
        throw new EquipmentRuleError(`${who} cannot equip this: it belongs to someone else, or every copy is in use.`);
      }
    }

    setInt(field.offset, "uint32", id);
    return;
  }

  if (id !== EMPTY_SLOT && !materiaRows(field.kind === "summon").some((row) => row.id === id)) {
    throw new EquipmentRuleError(field.kind === "summon"
      ? "Only summoning materia fits in the summon slot."
      : "Summoning materia only fits in the summon slot.");
  }

  if (id !== EMPTY_SLOT && !slotExists(field)) {
    throw new EquipmentRuleError(`${who}'s ${field.kind === "weaponMateria" ? "weapon" : "armor"} does not have this materia slot.`);
  }

  clearMateriaEquipReferences(id);
  setInt(field.offset, "uint32", id);
  syncMateriaOwners([previous, id]);
}

/** Makes the owner mark of these materia match the slot they sit in. */
export function syncMateriaOwners(ids: readonly number[]): void {
  const wanted = new Set(ids.filter((id) => id !== EMPTY_SLOT));

  if (!wanted.size) {
    return;
  }

  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    const row = materiaDataOffset(slot);
    const id = getInt(row + MATERIA_DATA_ID_SHIFT, "uint32");

    if (wanted.has(id)) {
      const owner = MATERIA_PLACES.find((place) => getInt(place.offset, "uint32") === id)?.characterId ?? MATERIA_UNEQUIPPED;
      const offset = row + MATERIA_DATA_EQUIPPED_BY_SHIFT;

      if (getInt(offset, "uint8") !== owner) setInt(offset, "uint8", owner);
    }
  }
}
