import { bitToOffset, getActiveDataView, getInt, setInt } from "../../core/byteOps";
import { getItem, getOriginalDataView, getResource, setFieldResource, updateResources } from "../../core/editorContext";
import { numbersInId } from "../../core/format";

import type {
  Item,
  ItemBitflag,
  ItemBitflags,
  ItemInt,
  ItemSection,
  Resource,
  ResourceGroups,
} from "../../core/types";

import {
  characterLevels,
  chocoboRaces,
  craftmanshipLevels,
  itemList,
  itemTypes,
  materiaList,
  materiaTypes,
  outfits,
  partyLevels,
  pianoPieces,
} from "./resource";
import { equip, equipChoices, parseEquipField, slotExists, type EquipField } from "./equipment";
import { isStackable, maxQuantity } from "./inventoryRules";
import { PARTY_FORMATION_EMPTY_ID, readActivePartyFormation, writeActivePartyFormation } from "./partyFormation";
import { syncQueensBloodCounter } from "./queensBlood";
import { changeItemRow, changeMateriaRow, changeWeaponRow, itemRowWearers, materiaLevelForAp } from "./rowEdits";
import {
  CHALLENGE_UNSET_TIME,
  EMPTY_SLOT,
  GIL_ITEM_INDEX,
  ITEM_ID_SHIFT,
  ITEM_INDEX_SHIFT,
  ITEM_QUANTITY_SHIFT,
  ITEM_RECORD_LENGTH,
  ITEM_SLOTS,
  ITEM_TABLE_BASE,
  ITEM_TYPE_KEY_ITEM,
  ITEM_TYPE_SHIFT,
  ITEM_TYPE_TRADING_TOKEN,
  MATERIA_DATA_EQUIPPED_BY_SHIFT,
  MATERIA_DATA_ID_SHIFT,
  MATERIA_DATA_INDEX_SHIFT,
  MATERIA_DATA_LENGTH,
  MATERIA_SLOTS,
  MATERIA_UNEQUIPPED,
  WEAPON_DATA_ID_SHIFT,
  WEAPON_DATA_INDEX_SHIFT,
  WEAPON_DATA_LENGTH,
  WEAPON_SLOTS,
  isSummonMateriaIndex,
} from "./saveLayout";

// Cache for the gil row so reads avoid scanning the whole table on every access. The
// cache is keyed to the DataView it was computed for and re-verified on every
// use, so a new load, a cloned editor, or a deleted/moved gil row never serves
// a stale slot. `invalidateInventoryCaches` drops it explicitly.
let gilSlotCache: { slot: number; view: DataView } | undefined;

/** Drops every hook-level cache derived from the current save's inventory. */
export function invalidateInventoryCaches(): void {
  gilSlotCache = undefined;
}

/** Called by the editor context before parsing a newly loaded save. */
export function beforeItemsParsing(): void {
  invalidateInventoryCaches();
}

/** Called by the editor context when a different editor instance becomes active. */
export function onContextActivated(): void {
  invalidateInventoryCaches();
}

/**
 * `gilIndexOffset` is the schema gil item's offset, i.e. the item index field
 * (+0x8) of inventory row 0.
 */
function findGilSlot(gilIndexOffset: number): number {
  const view = getActiveDataView();

  if (
    gilSlotCache
    && gilSlotCache.view === view
    && getInt(gilIndexOffset + gilSlotCache.slot * ITEM_RECORD_LENGTH, "uint32") === GIL_ITEM_INDEX
  ) {
    return gilSlotCache.slot;
  }

  gilSlotCache = undefined;

  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    if (getInt(gilIndexOffset + slot * ITEM_RECORD_LENGTH, "uint32") === GIL_ITEM_INDEX) {
      gilSlotCache = { slot, view };
      return slot;
    }
  }

  return -1;
}

/** 1-based level that this much experience gives. */
function levelForExperience(steps: readonly number[], experience: number): number {
  return Math.max(1, steps.filter((step) => experience >= step).length);
}

/** Start of the level, or the experience the opened save had if that already was this level. */
function experienceForLevel(steps: readonly number[], level: number, offset: number): number {
  const original = originalUint32(offset);

  return original !== undefined && levelForExperience(steps, original) === level
    ? original
    : steps[level - 1] || steps[0];
}

function originalUint32(offset: number): number | undefined {
  return getOriginalDataView()?.getUint32(offset, true);
}

/** Offset of a schema `item-N` / `materia-N` / `weapon-N` row's index field relative to its row start. */
const ITEM_ROW_INDEX_TO_TYPE = ITEM_INDEX_SHIFT - ITEM_TYPE_SHIFT;
const ITEM_ROW_INDEX_TO_ID = ITEM_INDEX_SHIFT - ITEM_ID_SHIFT;
const ITEM_ROW_INDEX_TO_QUANTITY = ITEM_QUANTITY_SHIFT - ITEM_INDEX_SHIFT;

export function overrideParseItem(item: Item): Item {
  if ("id" in item && item.id?.match(/relationship-/)) {
    const itemInt = item as ItemInt;

    const [index] = numbersInId(item.id);

    itemInt.hidden = ![1, 2, 3, 4, 5].includes(index);

    return itemInt;
  }

  return item;
}

export function overrideShift(item: Item, shifts: number[]): number[] {
  if ("id" in item && item.id?.match(/abilities-/)) {
    return shifts.slice(0, -1);
  }

  return shifts;
}

export function overrideItem(item: Item): Item {
  if ("id" in item && item.id?.match(/abilities-/)) {
    const itemSection = item as ItemSection;

    const [targetedCharacter, characterIndex] = numbersInId(item.id);

    itemSection.hidden = targetedCharacter !== characterIndex;

    return itemSection;
  } else if ("id" in item && item.id === "materiaLevel") {
    const itemInt = item as ItemInt;

    const index = getInt(itemInt.offset - 0xc, "uint32");

    const materia = materiaList.find((materia) => materia.index === index);

    itemInt.max = materia ? materia.ap.length : 1;
  } else if ("id" in item && item.id === "materiaAp") {
    const itemInt = item as ItemInt;

    const index = getInt(itemInt.offset - 0x4, "uint32");

    const materia = materiaList.find((materia) => materia.index === index);

    itemInt.max = materia ? materia.ap.at(-1) : 0;
  } else if ("id" in item && item.id === "itemQuantity") {
    const itemInt = item as ItemInt;

    // itemQuantity sits at row +0xc; the type byte is at row +0x2.
    const type = getInt(itemInt.offset - (ITEM_QUANTITY_SHIFT - ITEM_TYPE_SHIFT), "uint8");

    if (type === ITEM_TYPE_TRADING_TOKEN) {
      itemInt.max = undefined;
    } else {
      // A stack that is already larger (raised by a mod) can still go up to where it is and down from there.
      const stackMax = isStackable(type) || type === ITEM_TYPE_KEY_ITEM ? 99 : maxQuantity(type);
      itemInt.max = Math.max(stackMax, getInt(itemInt.offset, "uint32"));
    }

    return itemInt;
  } else if ("id" in item && item.id?.startsWith("equip-")) {
    const field = parseEquipField(item.id);

    if (!field) return item;

    const prepared = withChoices(item as ItemInt, equipResourceKey(field.kind), equipChoices(field));

    // Slots the gear does not have only show while something still sits in them.
    return slotExists(field) ? prepared : {
      ...prepared,
      hidden: getInt(field.offset, "uint32") === EMPTY_SLOT,
      hint: "The equipped gear does not have this slot. The game does not show what is in it, so take it out here.",
    };
  } else if ("id" in item && item.id?.match(/^item-\d+$/)) {
    const itemInt = item as ItemInt;
    const type = getInt(itemInt.offset - ITEM_ROW_INDEX_TO_TYPE, "uint8");

    // Worn armor can only turn into other armor, and a worn accessory into another accessory.
    if (itemRowWearers((itemInt.offset - ITEM_INDEX_SHIFT - ITEM_TABLE_BASE) / ITEM_RECORD_LENGTH).length) {
      return withChoices(itemInt, "wornItem", Object.fromEntries(
        itemList.filter((entry) => entry.type === type).map((entry) => [entry.index, entry.name]),
      ));
    }

    return item;
  } else if ("id" in item && item.id?.match(/pianoScore-/)) {
    const itemInt = item as ItemInt;

    const isCompleted = getInt(itemInt.offset - 0x7, "bit", { bit: 7 });

    itemInt.disabled = !isCompleted;

    return itemInt;
  }

  return item;
}

function equipResourceKey(kind: EquipField["kind"]): string {
  if (kind === "weapon") return "equipWeapon";
  return kind === "armor" || kind === "accessory" ? "equipItem" : "equipMateria";
}

/** Gives one field its own dropdown list; `kind` decides which icons the list shows. */
function withChoices(item: ItemInt, kind: string, choices: Resource): ItemInt {
  const resource = `${kind}@${item.offset}`;

  setFieldResource(resource, choices);

  return { ...item, resource };
}

export function overrideGetInt(item: Item): [boolean, number | undefined] {
  if ("id" in item && item.id?.startsWith("partySlot-")) {
    const [slot] = numbersInId(item.id);
    const formation = readActivePartyFormation();

    return [true, formation.active[slot] ?? 0x10];
  } else if ("id" in item && item.id === "gil") {
    const itemInt = item as ItemInt;
    const slotIndex = findGilSlot(itemInt.offset);

    if (slotIndex >= 0) {
      return [true, getInt(itemInt.offset + slotIndex * ITEM_RECORD_LENGTH + ITEM_ROW_INDEX_TO_QUANTITY, "uint32")];
    }
    return [true, 0];
  } else if ("id" in item && item.id === "partyLevel") {
    const itemInt = item as ItemInt;

    return [true, levelForExperience(partyLevels, getInt(itemInt.offset, "uint32"))];
  } else if ("id" in item && item.id?.match(/outfit-/)) {
    const [, character] = item.id.split("-");

    let int = 0;

    outfits[character].some((outfit) => {
      const flag = getInt(outfit.offset, "bit", { bit: outfit.bit });

      if (flag) {
        int = outfit.index;
        return true;
      }
    });

    return [true, int];
  } else if ("id" in item && item.id === "craftmanshipLevel") {
    const itemInt = item as ItemInt;

    return [true, levelForExperience(craftmanshipLevels, getInt(itemInt.offset, "uint32"))];
  } else if ("id" in item && item.id?.match(/completionTime-/)) {
    const itemInt = item as ItemInt;

    const int = getInt(itemInt.offset, "uint32");

    if (int === CHALLENGE_UNSET_TIME) {
      return [true, 0x0];
    }
  } else if ("id" in item && item.id?.match(/pianoRank-/)) {
    const itemInt = item as ItemInt;

    const [index] = numbersInId(item.id);

    const scores = pianoPieces[index]?.scores;

    if (!scores) {
      return [true, 0x0];
    }

    const isCompleted = getInt(itemInt.offset - 0x7, "bit", { bit: 7 });
    const score = getInt(itemInt.offset, "uint32");

    if (!isCompleted) {
      return [true, 0x0];
    }

    return [true, levelForExperience(scores, score)];
  }

  return [false, undefined];
}

export function overrideSetInt(item: Item, value: string): boolean {
  if ("id" in item && item.id?.startsWith("partySlot-")) {
    const [slot] = numbersInId(item.id);
    const formation = [...readActivePartyFormation().active];

    const character = parsePartyCharacterValue(value);

    if (character === PARTY_FORMATION_EMPTY_ID) {
      for (let index = slot; index < formation.length; index += 1) {
        formation[index] = PARTY_FORMATION_EMPTY_ID;
      }
    } else {
      formation[slot] = character;
    }

    writeActivePartyFormation(formation);

    return true;
  } else if ("id" in item && item.id?.startsWith("equip-")) {
    const field = parseEquipField(item.id);

    if (!field) return false;

    equip(field, Number(value));
    refreshGearNames();

    return true;
  } else if ("id" in item && item.id?.match(/^(materia|weapon|item)-\d+$/)) {
    const [kind] = item.id.split("-");
    const [slot] = numbersInId(item.id);
    const change = { item: changeItemRow, materia: changeMateriaRow, weapon: changeWeaponRow }[kind]!;

    change(slot, Number(value));
    invalidateInventoryCaches();
    refreshGearNames();
    updateResources({ item: "inventoryItemNames", materia: "inventoryMateriaNames", weapon: "inventoryWeaponNames" }[kind]);

    return true;
  } else if ("id" in item && item.id === "gil") {
    const itemInt = item as ItemInt;
    const slotIndex = findGilSlot(itemInt.offset);

    if (slotIndex >= 0) {
      setInt(itemInt.offset + slotIndex * ITEM_RECORD_LENGTH + ITEM_ROW_INDEX_TO_QUANTITY, "uint32", value);
    }

    return true;
  } else if ("id" in item && item.id === "partyLevel") {
    const itemInt = item as ItemInt;

    setInt(itemInt.offset, "uint32", experienceForLevel(partyLevels, parseInt(value), itemInt.offset));

    return true;
  } else if ("id" in item && item.id?.match(/outfit-/)) {
    const [, character] = item.id.split("-");

    const outfit = outfits[character].find(
      (outfit) => outfit.index === parseInt(value),
    );

    outfits[character].forEach((outfit) => {
      setInt(outfit.offset, "bit", 0, { bit: outfit.bit });
    });

    if (outfit) {
      setInt(outfit.offset, "bit", 1, { bit: outfit.bit });
    }

    return true;
  } else if ("id" in item && item.id === "craftmanshipLevel") {
    const itemInt = item as ItemInt;

    setInt(itemInt.offset, "uint32", experienceForLevel(craftmanshipLevels, parseInt(value), itemInt.offset));

    return true;
  } else if ("id" in item && item.id?.match(/completionTime-/)) {
    const itemInt = item as ItemInt;

    const [, index] = numbersInId(item.id);
    const record = itemInt.offset - 0x4 * (index + 1);

    challengeBeforeEdit = readChallengeTimes(getActiveDataView()!, record);

    // Unset is written as a very large time; start from zero so that one typed part counts alone.
    if (getInt(itemInt.offset, "uint32") === CHALLENGE_UNSET_TIME) {
      setInt(itemInt.offset, "uint32", 0x0);
    }
  } else if ("id" in item && item.id?.match(/pianoRank-/)) {
    const itemInt = item as ItemInt;

    const [index] = numbersInId(item.id);

    const scores = pianoPieces[index]?.scores;

    if (!scores) {
      return true;
    }

    const rank = parseInt(value);

    const score = experienceForLevel(scores, rank, itemInt.offset);

    setInt(itemInt.offset - 0x7, "bit", rank === 0x0 ? 0 : 1, { bit: 7 });
    setInt(itemInt.offset, "uint32", score);

    checkPianoRank(index, itemInt.offset, score);

    return true;
  }

  return false;
}

const CHALLENGE_DIFFICULTIES = 5;

interface ChallengeTimes {
  difficulty: number;
  /** Difficulty with the best time, which is what the game nearly always shows. */
  fastest: number;
  times: number[];
}

let challengeBeforeEdit: ChallengeTimes | undefined;

const isTime = (time: number) => time > 0 && time < CHALLENGE_UNSET_TIME;

function readChallengeTimes(view: DataView, record: number): ChallengeTimes {
  const times = Array.from({ length: CHALLENGE_DIFFICULTIES }, (_, index) => view.getUint32(record + 0x4 * (index + 1), true));
  const best = Math.min(...times.filter(isTime));

  return { difficulty: view.getUint8(record + 0x1), fastest: best === Infinity ? 0x5 : times.indexOf(best), times };
}

/**
 * Completion follows a time that is added or removed, not one that is only changed: the
 * game itself completes some challenges without a time, and keeps one without the mark.
 */
function updateChallengeRecord(record: number, recordIndex: number, index: number): void {
  const before = challengeBeforeEdit;
  const now = readChallengeTimes(getActiveDataView()!, record);

  challengeBeforeEdit = undefined;

  if (!before) return;

  if (before.difficulty === before.fastest && now.fastest !== now.difficulty) {
    setInt(record + 0x1, "uint8", now.fastest);
  }

  const added = !isTime(before.times[index]) && isTime(now.times[index]);
  const removed = isTime(before.times[index]) && !isTime(now.times[index]);

  if (!added && !removed) return;

  const originalView = getOriginalDataView();
  const originalTimes = originalView && readChallengeTimes(originalView, record).times;
  const originalDone = originalView && originalTimes && !isTime(originalTimes[index])
    ? (originalView.getUint8(record) >> (index + 2)) & 1
    : 0;

  setInt(record, "bit", added ? 1 : originalDone, { bit: index + 2 });

  const progression = getItem(`challengeProgression-${recordIndex}`) as ItemInt | undefined;

  if (!progression) return;

  const anyDifficulty = getInt(record, "uint8", { binary: { bitStart: 1, bitLength: 5 } }) > 0;
  const originalComplete = originalView && originalTimes && !originalTimes.some(isTime)
    ? (originalView.getUint8(progression.offset) >> progression.bit!) & 1
    : 0;
  const completed = added || anyDifficulty ? 1 : originalComplete;

  setInt(progression.offset, "bit", completed, { bit: progression.bit });

  // Challenges that belong to a quest are also counted there.
  if ([0x3, 0x2c, 0x39, 0x30, 0x58].includes(recordIndex)) {
    setInt(progression.offset - 0x285, "bit", completed, { bit: progression.bit }); // Gus's Party
  }

  if (recordIndex === 0x5e) {
    setInt(progression.offset - 0x288, "bit", completed, { bit: 3 }); // UPA Challenge
  }
}

/** Dropdown lists whose names or stock depend on who wears what. */
function refreshGearNames(): void {
  ["accessories", "armors", "equippableMateriaNames", "equippableWeaponNames", "inventoryMateriaNames", "summons"]
    .forEach((resource) => updateResources(resource));
}

function parsePartyCharacterValue(value: string): number {
  const trimmed = value.trim();

  if (!trimmed) {
    return PARTY_FORMATION_EMPTY_ID;
  }

  const parsed = Number(trimmed);

  return Number.isFinite(parsed) ? parsed : PARTY_FORMATION_EMPTY_ID;
}

export function afterSetInt(item: Item, flag: ItemBitflag): void {
  if ("id" in item && item.id === "characterLevel") {
    const itemInt = item as ItemInt;

    const level = getInt(itemInt.offset, "uint8");

    setInt(itemInt.offset + 0x20, "uint32", experienceForLevel(characterLevels, level - 14, itemInt.offset + 0x20));
  } else if ("id" in item && item.id === "characterExperience") {
    const itemInt = item as ItemInt;

    const experience = getInt(itemInt.offset, "uint32");


    setInt(itemInt.offset - 0x20, "uint8", levelForExperience(characterLevels, experience) + 14);
  } else if ("id" in item && item.id === "materiaLevel") {
    const itemInt = item as ItemInt;

    const index = getInt(itemInt.offset - 0xc, "uint32");
    const level = getInt(itemInt.offset, "uint8");

    const materia = materiaList.find((materia) => materia.index === index);

    let ap = 0;

    if (materia) {
      ap = materia.ap[level - 1];
    }

    setInt(itemInt.offset - 0x8, "uint32", ap);
  } else if ("id" in item && item.id === "materiaAp") {
    const itemInt = item as ItemInt;

    const index = getInt(itemInt.offset - 0x4, "uint32");
    const ap = getInt(itemInt.offset, "uint32");

    const level = materiaLevelForAp(index, ap);

    setInt(itemInt.offset + 0x8, "uint8", level);
  } else if ("id" in item && item.id === "itemQuantity") {
    updateResources("accessories");
    updateResources("armors");
  } else if ("id" in item && item.id?.match(/completionTime-/)) {
    const itemInt = item as ItemInt;

    const [recordIndex, index] = numbersInId(item.id);

    const record = itemInt.offset - 0x4 * (index + 1);

    if (getInt(itemInt.offset, "uint32") === 0x0) {
      setInt(itemInt.offset, "uint32", CHALLENGE_UNSET_TIME);
    }

    updateChallengeRecord(record, recordIndex, index);
  } else if ("id" in item && item.id?.match(/chocoboRace-/)) {
    const itemInt = item as ItemInt;

    const [, type] = item.id.split("-");
    const [index] = numbersInId(item.id);

    let offset = itemInt.offset - (index ? index * 0x4 : 0x0);
    let bit = 0;
    let value = 0;

    if (type === "gradeiii") {
      const raceIndex = chocoboRaces.gradeIII.findIndex(
        (race) => race.index === index,
      );

      offset = offset - 0x328818 + bitToOffset(5 + raceIndex);
      value = getInt(itemInt.offset, "uint32") > 0 ? 1 : 0;
      bit = (5 + raceIndex) % 8;
    } else if (type === "gradeii") {
      const raceIndex = chocoboRaces.gradeII.findIndex(
        (race) => race.index === index,
      );

      offset = offset - 0x328817 + bitToOffset(6 + raceIndex);
      value = getInt(itemInt.offset, "uint32") > 0 ? 1 : 0;
      bit = (6 + raceIndex) % 8;
    } else if (type === "gradei") {
      offset -= 0x3288a1;
      value = getInt(itemInt.offset, "uint32") === 1 ? 1 : 0;
      bit = 3;
    }

    setInt(offset, "bit", value, { bit });
  } else if ("id" in item && item.id?.match(/gearsAndGambits-/)) {
    const itemInt = item as ItemInt;

    const [index] = numbersInId(item.id);

    const int = getInt(itemInt.offset, "uint32");

    let offset = itemInt.offset;

    switch (index) {
      case 0:
        offset -= 0x3a6719;
        break;
      case 1:
        offset -= 0x3a6789;
        break;
      case 2:
        offset -= 0x3a6791;
        break;
      case 3:
        offset -= 0x3a661d;
        break;
    }

    setInt(offset, "bit", int > 0 ? 1 : 0, { bit: index });
  } else if ("id" in item && item.id?.match(/pianoScore-/)) {
    const itemInt = item as ItemInt;

    const [index] = numbersInId(item.id);

    const score = getInt(itemInt.offset, "uint32");

    checkPianoRank(index, itemInt.offset, score);
  } else if ("id" in item && item.id?.match(/pianoReward-/)) {
    const rewardItem = getItem("pianoReward-0") as ItemInt;

    let count = 0;

    for (let i = 0x0; i < 0x6; i += 0x1) {
      const offset = rewardItem.offset + bitToOffset(6 + i);
      const bit = (rewardItem.bit! + i) % 8;

      const checked = getInt(offset, "bit", { bit });

      if (checked) {
        count += 1;
      }
    }

    const checked = count === 6;

    setInt(rewardItem.offset - 0x1, "bit", checked ? 1 : 0, { bit: 6 }); // Piano Quest Complete
    setInt(rewardItem.offset + 0x1, "bit", checked ? 1 : 0, { bit: 6 }); // Aerith can play Piano
    setInt(rewardItem.offset + 0x1, "bit", checked ? 1 : 0, { bit: 7 }); // Yuffie can play Piano
  } else if ("id" in item && item.id?.match(/queensBlood-/)) {
    syncQueensBloodCounter();
  } else if ("id" in item && item.id === "hiddenEvents") {
    const itemBitflags = item as ItemBitflags;

    const checked = getInt(flag.offset, "bit", { bit: flag.bit });

    const index = itemBitflags.flags.findIndex(
      (item) => item.offset === flag.offset && item.bit === flag.bit,
    );

    const hiddenFlag = itemBitflags.flags[index + 1];

    if (hiddenFlag?.hidden) {
      setInt(hiddenFlag.offset, "bit", checked, { bit: hiddenFlag.bit });
    }
  }
}

function checkPianoRank(index: number, offset: number, score: number): void {
  if (index >= 6) {
    return;
  }

  offset = offset - index * 0x10 - 0x9c266 + bitToOffset(7 + index);

  const bit = (7 + index) % 8;

  const checked = score >= pianoPieces[index].scores[2];

  setInt(offset, "bit", checked ? 1 : 0, { bit: bit });
}

let itemTypeLookup: Map<number, number> | undefined;

/** Catalogue index -> item type, built once (itemList is static). */
function itemTypeByIndex(): Map<number, number> {
  itemTypeLookup ??= new Map(itemList.map((item) => [item.index, item.type]));

  return itemTypeLookup;
}

export function getItemNames(): Resource {
  const names: Resource = {};

  itemList.forEach((item) => {
    names[item.index] = item.name;
  });

  names[EMPTY_SLOT] = "-";

  return names;
}

export function getItemResourceGroups(): ResourceGroups {
  return itemTypes.reduce((groups: ResourceGroups, type) => {
    groups.push({
      name: type.name,
      options: itemList
        .filter((item) => item.type === type.index)
        .map((item) => item.index),
    });

    return groups;
  }, []);
}

export function getInventoryNames(itemType: number): Resource {
  const names: Resource = {};

  const itemItem = getItem("item-0") as ItemInt;

  const items = getItemNames() as Resource;

  for (let i = 0x0; i < ITEM_SLOTS; i += 0x1) {
    const id = getInt(itemItem.offset + i * ITEM_RECORD_LENGTH - ITEM_ROW_INDEX_TO_ID, "uint32");
    const index = getInt(itemItem.offset + i * ITEM_RECORD_LENGTH, "uint32");

    const type = itemTypeByIndex().get(index);
    const quantity = getInt(itemItem.offset + i * ITEM_RECORD_LENGTH + ITEM_ROW_INDEX_TO_QUANTITY, "uint32");

    // Rows with quantity 0 stay in the save after the last copy is gone.
    if (type === itemType && (quantity > 0 || itemRowWearers(i).length > 0)) {
      names[id] = items[index];
    }
  }

  names[EMPTY_SLOT] = "-";

  return names;
}

export function getInventoryItemNames(): Resource {
  const names: Resource = {};

  const itemItem = getItem("item-0") as ItemInt;

  const items = getItemNames() as Resource;

  for (let i = 0x0; i < ITEM_SLOTS; i += 0x1) {
    const index = getInt(itemItem.offset + i * ITEM_RECORD_LENGTH, "uint32");

    if (index !== EMPTY_SLOT) {
      names[i] = items[index];
    }
  }

  return names;
}

export function getInventoryMateriaNames(
  idAsKey: boolean,
  type: string,
): Resource {
  const names: Resource = {};

  const materiaItem = getItem("materia-0") as ItemInt;

  const materias = getResource("materias") as Resource;
  const characters = getResource("characters") as Resource;

  const indexToId = MATERIA_DATA_INDEX_SHIFT - MATERIA_DATA_ID_SHIFT;
  const indexToEquippedBy = MATERIA_DATA_EQUIPPED_BY_SHIFT - MATERIA_DATA_INDEX_SHIFT;

  for (let i = 0x0; i < MATERIA_SLOTS; i += 0x1) {
    const id = getInt(materiaItem.offset + i * MATERIA_DATA_LENGTH - indexToId, "uint32");
    const materia = getInt(materiaItem.offset + i * MATERIA_DATA_LENGTH, "uint32");
    const character = getInt(materiaItem.offset + i * MATERIA_DATA_LENGTH + indexToEquippedBy, "uint8");
    const isSummon = isSummonMateriaIndex(materia);

    if (materia !== EMPTY_SLOT && (type === "all" || isSummon === (type === "summons"))) {
      const owner = character !== MATERIA_UNEQUIPPED ? characters[character]?.[0] : undefined;
      names[idAsKey ? id : i] = `${materias[materia]}${owner ? ` (${owner})` : ""}`;
    }
  }

  names[EMPTY_SLOT] = "-";

  return names;
}

export function getMateriaResourceGroups(): ResourceGroups {
  return materiaTypes.reduce((groups: ResourceGroups, type) => {
    groups.push({
      name: type.name,
      options: materiaList
        .filter((materia) => materia.type === type.index)
        .map((materia) => materia.index),
    });

    return groups;
  }, []);
}

export function getInventoryWeaponNames(idAsKey: boolean): Resource {
  const names: Resource = {};

  const weaponItem = getItem("weapon-0") as ItemInt;

  const weapons = getResource("weapons") as Resource;

  const indexToId = WEAPON_DATA_INDEX_SHIFT - WEAPON_DATA_ID_SHIFT;

  for (let i = 0x0; i < WEAPON_SLOTS; i += 0x1) {
    const id = getInt(weaponItem.offset + i * WEAPON_DATA_LENGTH - indexToId, "uint32");
    const index = getInt(weaponItem.offset + i * WEAPON_DATA_LENGTH, "uint32");

    if (index !== EMPTY_SLOT) {
      names[idAsKey ? id : i] = weapons[index];
    }
  }

  names[EMPTY_SLOT] = "-";

  return names;
}
