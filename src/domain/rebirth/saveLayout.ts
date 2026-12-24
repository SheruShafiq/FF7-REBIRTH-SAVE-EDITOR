/**
 * Shared FF7 Rebirth save layout constants.
 *
 * Every inventory/character table offset used by the domain layer lives here so
 * the readers and writers (bulk inventory, inventory safety, materia loadouts,
 * schema hooks) cannot drift apart. All offsets are absolute byte offsets into
 * the 23,381,104-byte Steam save and were verified against the fixture saves.
 */

/** Sentinel used by the game for "no entry" in ids, indexes, and equip refs. */
export const EMPTY_SLOT = 0xffffffff;

// ─── File identity ───────────────────────────────────────────────────────────

/** Every Steam FF7 Rebirth save is exactly this many bytes. */
export const REBIRTH_SAVE_SIZE = 23_381_104;

/** First bytes of every known save (`00 00 01 00 30 43 0e 00`). */
export const REBIRTH_SAVE_HEADER: readonly number[] = [0x00, 0x00, 0x01, 0x00, 0x30, 0x43, 0x0e, 0x00];

// ─── Character records ───────────────────────────────────────────────────────
// Character n starts at n * CHARACTER_STRIDE. Equipment fields hold *instance
// ids* (the per-row id stored in the inventory tables), not catalogue indexes.

export const CHARACTER_STRIDE = 0x100;
/** Cloud, Barret, Tifa, Aerith, Red XIII, Yuffie, Cait Sith, Zack, Sephiroth. */
export const CHARACTER_COUNT = 9;
/** uint32 weapon instance id (matches WEAPON_DATA row id). */
export const CHARACTER_WEAPON_OFFSET = 0xcc;
/** uint32 armor instance id (matches a generic item row id of type ITEM_TYPE_ARMOR). */
export const CHARACTER_ARMOR_OFFSET = 0xd0;
/** uint32 summon materia instance id (matches a MATERIA_DATA row id). */
export const CHARACTER_SUMMON_OFFSET = 0xd4;
/** uint32 accessory instance id (matches a generic item row id of type ITEM_TYPE_ACCESSORY). */
export const CHARACTER_ACCESSORY_OFFSET = 0xd8;
/** 8 x uint32 armor materia instance ids. */
export const CHARACTER_ARMOR_MATERIA_OFFSET = 0xac;
/** 8 x uint32 weapon materia instance ids. */
export const CHARACTER_WEAPON_MATERIA_OFFSET = 0xf4;
export const EQUIPMENT_MATERIA_SLOTS = 8;
/** Value of a materia row's equipped-by byte when nobody has it equipped. */
export const MATERIA_UNEQUIPPED = 0x10;

export function characterOffset(characterId: number, fieldOffset: number): number {
  return characterId * CHARACTER_STRIDE + fieldOffset;
}

export function characterMateriaSlotOffset(characterId: number, container: "armor" | "weapon", slot: number): number {
  const base = container === "weapon" ? CHARACTER_WEAPON_MATERIA_OFFSET : CHARACTER_ARMOR_MATERIA_OFFSET;

  return characterOffset(characterId, base + slot * 0x4);
}

// ─── Generic item table ──────────────────────────────────────────────────────
// 0x800 rows of 0x20 bytes: [+0x2 uint8 type][+0x4 uint32 id][+0x8 uint32 index]
// [+0xc uint32 quantity][+0x10 uint32 order]. Armor and accessories live here.
// Row ids run without a gap from 100000 to 102047 in every save seen so far.

export const ITEM_TABLE_BASE = 0x4fa68;
export const ITEM_RECORD_LENGTH = 0x20;
export const ITEM_SLOTS = 0x800;
export const ITEM_TYPE_SHIFT = 0x2;
export const ITEM_ID_SHIFT = 0x4;
export const ITEM_INDEX_SHIFT = 0x8;
export const ITEM_QUANTITY_SHIFT = 0xc;
export const ITEM_ORDER_SHIFT = 0x10;
/** Type byte of a row that holds nothing. */
export const ITEM_TYPE_EMPTY = 0xff;
export const ITEM_TYPE_KEY_ITEM = 0x2;
export const ITEM_TYPE_ARMOR = 0x4;
export const ITEM_TYPE_ACCESSORY = 0x5;
export const ITEM_TYPE_TRADING_TOKEN = 0x8;
export const ITEM_TYPE_QUEENS_BLOOD = 0xd;
export const ITEM_TYPE_TREASURE_TROVE = 0xe;
/** Catalogue index of gil inside the generic item table. */
export const GIL_ITEM_INDEX = 0x1;

export function itemSlotOffset(slot: number): number {
  return ITEM_TABLE_BASE + slot * ITEM_RECORD_LENGTH;
}

// ─── Weapon tables ───────────────────────────────────────────────────────────
// Detail rows mirror the generic item row layout; data rows are 0x60 bytes:
// [+0x0 uint32 id][+0x4 uint32 weapon index][+0xa uint16 learned ability]
// [+0x10 8 x uint32 chosen skill ids, EMPTY_SLOT when none].

export const WEAPON_DETAIL_BASE = 0x5fa68;
export const WEAPON_DETAIL_LENGTH = 0x20;
export const WEAPON_DATA_BASE = 0xb3a68;
export const WEAPON_DATA_LENGTH = 0x60;
export const WEAPON_DATA_ID_SHIFT = 0x0;
export const WEAPON_DATA_INDEX_SHIFT = 0x4;
export const WEAPON_DATA_SKILLS_SHIFT = 0x10;
export const WEAPON_SKILL_COUNT = 8;
export const WEAPON_SLOTS = 0x80;
export const ITEM_TYPE_WEAPON = 0x3;

export function weaponDetailOffset(slot: number): number {
  return WEAPON_DETAIL_BASE + slot * WEAPON_DETAIL_LENGTH;
}

export function weaponDataOffset(slot: number): number {
  return WEAPON_DATA_BASE + slot * WEAPON_DATA_LENGTH;
}

// ─── Materia tables ──────────────────────────────────────────────────────────
// Detail rows mirror the generic item row layout; data rows are 0x20 bytes:
// [+0x0 uint32 id][+0x4 uint32 materia index][+0x8 uint32 AP]
// [+0x10 uint8 level][+0x11 uint8 equipped-by character or MATERIA_UNEQUIPPED].

export const MATERIA_DETAIL_BASE = 0x60a68;
export const MATERIA_DETAIL_LENGTH = 0x20;
export const MATERIA_DATA_BASE = 0xbfa68;
export const MATERIA_DATA_LENGTH = 0x20;
export const MATERIA_DATA_ID_SHIFT = 0x0;
export const MATERIA_DATA_INDEX_SHIFT = 0x4;
export const MATERIA_DATA_AP_SHIFT = 0x8;
export const MATERIA_DATA_LEVEL_SHIFT = 0x10;
export const MATERIA_DATA_EQUIPPED_BY_SHIFT = 0x11;
export const MATERIA_SLOTS = 0x400;
export const ITEM_TYPE_MATERIA = 0x6;
/** Summon materia catalogue indexes are contiguous. */
export const SUMMON_MATERIA_INDEX_MIN = 0x36b1;
export const SUMMON_MATERIA_INDEX_MAX = 0x36c4;

export function materiaDetailOffset(slot: number): number {
  return MATERIA_DETAIL_BASE + slot * MATERIA_DETAIL_LENGTH;
}

export function materiaDataOffset(slot: number): number {
  return MATERIA_DATA_BASE + slot * MATERIA_DATA_LENGTH;
}

export function isSummonMateriaIndex(index: number): boolean {
  return index >= SUMMON_MATERIA_INDEX_MIN && index <= SUMMON_MATERIA_INDEX_MAX;
}

// ─── Progress records ────────────────────────────────────────────────────────
// Used by several features; saveLayout.test.ts compares them with the schema.

/** uint32 party level experience (the level itself is not stored). */
export const PARTY_EXPERIENCE_OFFSET = 0x4eec4;
/** One 0x10-byte record per enemy: entry and assessed bits, uint16 defeat count at +0x4. */
export const ENEMY_INTEL_BASE = 0x450d0;
export const ENEMY_INTEL_RECORD_LENGTH = 0x10;
/** Headline "completed" bits of the challenges. */
export const CHALLENGE_PROGRESS_BASE = 0x44f79;
/** One 0x40-byte record per challenge: difficulty bits, shown difficulty, five uint32 times from +0x4. */
export const CHALLENGE_RECORD_BASE = 0x4adf4;
export const CHALLENGE_RECORD_LENGTH = 0x40;
export const CHALLENGE_UNSET_TIME = 0x7fffffff;
/**
 * Challenges that belong to a quest have a second "completed" bit in the quest data, and that is the
 * one the Play Log counts: the five of Gus's Party and the UPA Challenge.
 */
export function challengeQuestFlag({ completionBit, completionIndex, recordIndex }: {
  completionBit: number;
  completionIndex: number;
  recordIndex: number;
}): { offset: number; bit: number } | undefined {
  const offset = CHALLENGE_PROGRESS_BASE + completionIndex;
  if ([0x3, 0x2c, 0x39, 0x30, 0x58].includes(recordIndex)) return { offset: offset - 0x285, bit: completionBit };
  if (recordIndex === 0x5e) return { offset: offset - 0x288, bit: 3 };
  return undefined;
}
/** One 0x10-byte record per piano piece; uint32 best score. */
export const PIANO_SCORE_BASE = 0xe12cc;
export const PIANO_RECORD_LENGTH = 0x10;
/** Six reward bits in a row, starting at bit 6 of this byte. */
export const PIANO_REWARD_BASE = 0x45067;
export const PIANO_REWARD_FIRST_BIT = 6;
export const PIANO_REWARD_COUNT = 6;
/** uint32 number of beaten Queen's Blood opponents. */
export const QUEENS_BLOOD_WINS_OFFSET = 0x32b18;

export function pianoRewardFlag(piece: number): { bit: number; offset: number } {
  const bit = PIANO_REWARD_FIRST_BIT + piece;

  return { bit: bit % 8, offset: PIANO_REWARD_BASE + Math.floor(bit / 8) };
}

// ─── Weapon ownership ────────────────────────────────────────────────────────
// Weapon catalogue indexes are grouped per character in blocks of seven starting
// at 0x3e9 (Cloud .. Cait Sith); Sephiroth's Masamune is 0x41a and Zack's Buster
// Sword is 0x41b (see template resourcesGroups.weapons).

const WEAPON_INDEX_FIRST = 0x3e9;
const WEAPONS_PER_CHARACTER = 7;
const MAIN_CAST_COUNT = 7;
const SEPHIROTH_WEAPON_INDEX = 0x41a;
const ZACK_WEAPON_INDEX = 0x41b;
const ZACK_CHARACTER_ID = 7;
const SEPHIROTH_CHARACTER_ID = 8;

/** Character id that can equip the weapon catalogue index, or undefined when unknown. */
export function weaponOwnerCharacter(weaponIndex: number): number | undefined {
  if (weaponIndex === ZACK_WEAPON_INDEX) {
    return ZACK_CHARACTER_ID;
  }

  if (weaponIndex === SEPHIROTH_WEAPON_INDEX) {
    return SEPHIROTH_CHARACTER_ID;
  }

  const relative = weaponIndex - WEAPON_INDEX_FIRST;

  if (relative < 0 || relative >= WEAPONS_PER_CHARACTER * MAIN_CAST_COUNT) {
    return undefined;
  }

  return Math.floor(relative / WEAPONS_PER_CHARACTER);
}
