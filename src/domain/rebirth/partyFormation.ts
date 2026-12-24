import { getActiveDataView, getInt, setInt } from "../../core/byteOps";
import { getOriginalDataView } from "../../core/editorContext";

// ─────────────────────────────────────────────────────────────────────────────
// Party formation model, verified 2026-06-12 against the controlled captures
// saves/ff7rebirth001-009.sav and the community Zack/Sephiroth saves.
//
// The authoritative structures are:
//
// 1. A global per-character status array at 0x10e21c (9 bytes, indexed by
//    character id): 0x00 = not in roster, 0x01 = active party, 0x03 =
//    story-locked, 0x05 = reserve. This is what the game trusts on load.
// 2. An active slot map at 0x122ef8 (char id -> active slot, 0xff unassigned)
//    providing the slot order of active members, and a reserve bench map at
//    0x122f08 (char id -> bench slot) providing reserve order.
// 3. The party leader id (uint32) at 0x450c0.
// 4. The active party-preset index (0-based uint8) at 0x10e58.
// 5. A "protagonist"/controlled-character byte at 0x10e21b. Vanilla saves keep
//    0 (Cloud) even when another member leads; the community Zack/Sephiroth
//    saves set it when Cloud is removed from the roster entirely.
// 6. Three preset blocks at 0xe0000 / 0xe05c0 / 0xe0b80 (presets 1/2/3), each
//    holding: +0x184 primary id, +0x186 its own 9-byte status array (this is
//    the authoritative preset content), +0x195 an active list in slot order,
//    +0x1a4 a reserve list in bench order. The lists can go stale (older
//    editor probes left residue there); the status arrays always matched the
//    in-game state across every reference save.
//
// While the story splits the group, the global status array holds temporary
// values (0x02 for characters who are elsewhere) and the presets keep the
// player's real line-up, so a write then leaves the presets alone.
//
// The previously-assumed "scene source rows" (0x8512c5/0x851885) do not track
// the party at all (constant within a playthrough) and are no longer written.
// ─────────────────────────────────────────────────────────────────────────────

export const PARTY_FORMATION_EMPTY_ID = 0x10;
export const PARTY_FORMATION_DEFAULT_LEADER_ID = 0x0;
export const PARTY_FORMATION_ACTIVE_SLOTS = 3;
export const PARTY_FORMATION_PLAYABLE_IDS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
export const PARTY_FORMATION_CHARACTER_COUNT = 9;

export const PARTY_CHAR_STATUS_ABSENT = 0x00;
export const PARTY_CHAR_STATUS_ACTIVE = 0x01;
export const PARTY_CHAR_STATUS_LOCKED = 0x03;
export const PARTY_CHAR_STATUS_RESERVE = 0x05;

const KNOWN_STATUS: readonly number[] = [
  PARTY_CHAR_STATUS_ABSENT,
  PARTY_CHAR_STATUS_ACTIVE,
  PARTY_CHAR_STATUS_LOCKED,
  PARTY_CHAR_STATUS_RESERVE,
];

export const PARTY_GLOBAL_STATUS_OFFSET = 0x10e21c;
export const PARTY_GLOBAL_PROTAGONIST_OFFSET = 0x10e21b;
export const PARTY_PRESET_INDEX_OFFSET = 0x10e58;
export const PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET = 0x450c0;
export const PARTY_FORMATION_SLOT_MAP_OFFSET = 0x122ef8;
export const PARTY_RESERVE_SLOT_MAP_OFFSET = 0x122f08;
export const PARTY_FORMATION_SLOT_MAP_LENGTH = 9;
export const PARTY_FORMATION_UNASSIGNED_SLOT = 0xff;

export const PARTY_FORMATION_PRIMARY_OFFSET = 0x184;
export const PARTY_FORMATION_STATUS_OFFSET = 0x186;
export const PARTY_FORMATION_ACTIVE_OFFSET = 0x195;
export const PARTY_FORMATION_ACTIVE_LIST_LENGTH = 15;
export const PARTY_FORMATION_RESERVE_OFFSET = 0x1a4;
export const PARTY_FORMATION_RESERVE_LIST_LENGTH = 12;

export const PARTY_FORMATION_CONTEXTS = [
  { base: 0xe0000, id: "context-0", label: "Preset 1" },
  { base: 0xe05c0, id: "context-1", label: "Preset 2" },
  { base: 0xe0b80, id: "context-2", label: "Preset 3" },
] as const;

export interface PartyPresetState {
  /** Members the status array marks as active, ordered by the active list. */
  active: number[];
  /** Raw active list at +0x195 (may contain stale ordering data). */
  activeList: number[];
  base: number;
  id: string;
  label: string;
  primary: number;
  /** Members the status array marks as reserve, ordered by the reserve list. */
  reserve: number[];
  reserveList: number[];
  /** Raw 9-byte per-character status array at +0x186. */
  status: number[];
}

export interface PartyFormationSnapshot {
  /** Active formation in slot order, padded to 3 with PARTY_FORMATION_EMPTY_ID. */
  active: number[];
  /** Character ids missing from the roster entirely (status 0x00). */
  absent: number[];
  leader: number;
  /** Character ids that are story-locked (status 0x03). */
  locked: number[];
  /** 0-based index of the active party preset. */
  presetIndex: number;
  presets: PartyPresetState[];
  protagonist: number;
  /** Reserve members in bench order. */
  reserve: number[];
  reserveSlotMap: number[];
  slotMap: number[];
  /** Raw global 9-byte status array. */
  status: number[];
  /** True while the status array holds story values this editor does not know. */
  storySplit: boolean;
}

export interface PartyFormationWriteResult {
  /** Number of bytes that actually changed. */
  changed: number;
  formation: number[];
  leaderWritten: boolean;
  /** Context id of the preset block that was synced, or undefined when the presets were left alone. */
  presetSynced?: string;
  protagonistWritten: boolean;
  reserve: number[];
  slotMapsWritten: boolean;
  statusWritten: boolean;
}

interface ByteAccess {
  byteLength: number;
  readByte: (offset: number) => number;
  writeByte?: (offset: number, value: number) => void;
}

export function readPartyFormation(dataView: DataView): PartyFormationSnapshot {
  return readPartyFormationFromAccess({
    byteLength: dataView.byteLength,
    readByte: (offset) => dataView.getUint8(offset),
  });
}

export function readActivePartyFormation(): PartyFormationSnapshot {
  const dataView = getActiveDataView();

  return readPartyFormationFromAccess({
    byteLength: dataView.byteLength,
    readByte: (offset) => getInt(offset, "uint8"),
  });
}

/**
 * `originalView` is the save as it was opened: a character who leaves the
 * party gets back the status they had there (absent guest, locked member).
 */
export function writePartyFormation(
  dataView: DataView,
  formation: readonly number[],
  originalView?: DataView,
): PartyFormationWriteResult {
  return writePartyFormationToAccess(
    {
      byteLength: dataView.byteLength,
      readByte: (offset) => dataView.getUint8(offset),
      writeByte: (offset, value) => dataView.setUint8(offset, value),
    },
    formation,
    originalView,
  );
}

export function writeActivePartyFormation(formation: readonly number[]): PartyFormationWriteResult {
  const dataView = getActiveDataView();

  return writePartyFormationToAccess(
    {
      byteLength: dataView.byteLength,
      readByte: (offset) => getInt(offset, "uint8"),
      writeByte: (offset, value) => setInt(offset, "uint8", value),
    },
    formation,
    getOriginalDataView(),
  );
}

export function normalizePartyFormation(formation: readonly number[]): number[] {
  const seen = new Set<number>();
  const active: number[] = [];

  for (const rawCharacter of formation.slice(0, PARTY_FORMATION_ACTIVE_SLOTS)) {
    const character = normalizePartyCharacterId(rawCharacter);

    if (character === PARTY_FORMATION_EMPTY_ID || seen.has(character)) {
      continue;
    }

    seen.add(character);
    active.push(character);
  }

  if (active.length === 0) {
    active.push(PARTY_FORMATION_DEFAULT_LEADER_ID);
  }

  while (active.length < PARTY_FORMATION_ACTIVE_SLOTS) {
    active.push(PARTY_FORMATION_EMPTY_ID);
  }

  return active;
}

// ─── Reading ──────────────────────────────────────────────────────────────────

function readPartyFormationFromAccess(access: ByteAccess): PartyFormationSnapshot {
  const status = readBytes(access, PARTY_GLOBAL_STATUS_OFFSET, PARTY_FORMATION_CHARACTER_COUNT);
  const slotMap = readBytes(access, PARTY_FORMATION_SLOT_MAP_OFFSET, PARTY_FORMATION_SLOT_MAP_LENGTH);
  const reserveSlotMap = readBytes(access, PARTY_RESERVE_SLOT_MAP_OFFSET, PARTY_FORMATION_SLOT_MAP_LENGTH);
  const activeMembers = charactersWithStatus(status, PARTY_CHAR_STATUS_ACTIVE);
  const reserveMembers = charactersWithStatus(status, PARTY_CHAR_STATUS_RESERVE);

  return {
    active: padFormation(orderBySlotMap(activeMembers, slotMap)),
    absent: charactersWithStatus(status, PARTY_CHAR_STATUS_ABSENT),
    leader: access.readByte(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET),
    locked: charactersWithStatus(status, PARTY_CHAR_STATUS_LOCKED),
    presetIndex: clampPresetIndex(access.readByte(PARTY_PRESET_INDEX_OFFSET)),
    presets: PARTY_FORMATION_CONTEXTS.map((context) => readPresetState(access, context)),
    protagonist: access.readByte(PARTY_GLOBAL_PROTAGONIST_OFFSET),
    reserve: orderBySlotMap(reserveMembers, reserveSlotMap),
    reserveSlotMap,
    slotMap,
    status,
    storySplit: isStorySplit(status),
  };
}

function readPresetState(access: ByteAccess, context: typeof PARTY_FORMATION_CONTEXTS[number]): PartyPresetState {
  const status = readBytes(access, context.base + PARTY_FORMATION_STATUS_OFFSET, PARTY_FORMATION_CHARACTER_COUNT);
  const activeList = readList(access, context.base + PARTY_FORMATION_ACTIVE_OFFSET, PARTY_FORMATION_ACTIVE_LIST_LENGTH);
  const reserveList = readList(access, context.base + PARTY_FORMATION_RESERVE_OFFSET, PARTY_FORMATION_RESERVE_LIST_LENGTH);

  return {
    active: orderByList(charactersWithStatus(status, PARTY_CHAR_STATUS_ACTIVE), activeList),
    activeList,
    base: context.base,
    id: context.id,
    label: context.label,
    primary: access.readByte(context.base + PARTY_FORMATION_PRIMARY_OFFSET),
    reserve: orderByList(charactersWithStatus(status, PARTY_CHAR_STATUS_RESERVE), reserveList),
    reserveList,
    status,
  };
}

// ─── Writing ──────────────────────────────────────────────────────────────────

function writePartyFormationToAccess(
  access: ByteAccess,
  requestedFormation: readonly number[],
  originalView?: DataView,
): PartyFormationWriteResult {
  if (!access.writeByte) {
    throw new Error("Party formation writer was not provided.");
  }

  let changed = 0;
  const write = (offset: number, value: number): boolean => {
    if (access.readByte(offset) === value) {
      return false;
    }

    access.writeByte!(offset, value);
    changed += 1;
    return true;
  };

  const formation = normalizePartyFormation(requestedFormation);
  const members = formation.filter((character) => character !== PARTY_FORMATION_EMPTY_ID);
  const memberSet = new Set(members);
  const current = readPartyFormationFromAccess(access);

  // A party mod can have more members than the formation has slots; they are a difference, too.
  if (current.active.every((character, slot) => character === (formation[slot] ?? PARTY_FORMATION_EMPTY_ID))) {
    return {
      changed: 0,
      formation,
      leaderWritten: false,
      protagonistWritten: false,
      reserve: current.reserve,
      slotMapsWritten: false,
      statusWritten: false,
    };
  }

  // 1. Global per-character status: requested members become active. Members
  //    leaving the active party get back the status they had when the save was
  //    opened, or reserve when they were active then. Everyone else stays
  //    untouched.
  const previousStatus = current.status;
  const original = originalView ? readPartyFormation(originalView) : undefined;
  const originalStatus = original?.status ?? previousStatus;
  const benchedStatus = (character: number): number => (
    originalStatus[character] === PARTY_CHAR_STATUS_ACTIVE ? PARTY_CHAR_STATUS_RESERVE : originalStatus[character]
  );
  const status = previousStatus.map((value, character) => {
    if (memberSet.has(character)) {
      return PARTY_CHAR_STATUS_ACTIVE;
    }

    return value === PARTY_CHAR_STATUS_ACTIVE ? benchedStatus(character) : value;
  });
  let statusWritten = false;
  status.forEach((value, character) => {
    statusWritten = write(PARTY_GLOBAL_STATUS_OFFSET + character, value) || statusWritten;
  });

  // 2. Active slot map (char -> slot).
  let slotMapsWritten = false;
  for (let character = 0; character < PARTY_FORMATION_SLOT_MAP_LENGTH; character += 1) {
    const slot = formation.indexOf(character);
    slotMapsWritten = write(
      PARTY_FORMATION_SLOT_MAP_OFFSET + character,
      slot === -1 ? PARTY_FORMATION_UNASSIGNED_SLOT : slot,
    ) || slotMapsWritten;
  }

  // 3. Reserve bench map: keep the existing bench order for members that stay
  //    on the bench, then append the newly benched.
  const previousBench = orderBySlotMap(
    charactersWithStatus(previousStatus, PARTY_CHAR_STATUS_RESERVE),
    readBytes(access, PARTY_RESERVE_SLOT_MAP_OFFSET, PARTY_FORMATION_SLOT_MAP_LENGTH),
  );
  const bench = [
    ...previousBench.filter((character) => status[character] === PARTY_CHAR_STATUS_RESERVE),
    ...charactersWithStatus(status, PARTY_CHAR_STATUS_RESERVE)
      .filter((character) => !previousBench.includes(character)),
  ];
  for (let character = 0; character < PARTY_FORMATION_SLOT_MAP_LENGTH; character += 1) {
    const slot = bench.indexOf(character);
    slotMapsWritten = write(
      PARTY_RESERVE_SLOT_MAP_OFFSET + character,
      slot === -1 ? PARTY_FORMATION_UNASSIGNED_SLOT : slot,
    ) || slotMapsWritten;
  }

  // 4. Leader (uint32 little-endian; trailing bytes are always zero in the
  //    reference saves).
  let leaderWritten = write(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET, formation[0]);
  for (let i = 1; i < 4; i += 1) {
    leaderWritten = write(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET + i, 0) || leaderWritten;
  }

  // 5. Protagonist byte: vanilla saves keep Cloud here even when someone else
  //    leads, so only update it when the current protagonist is no longer in
  //    the roster at all (the pattern the community Zack/Sephiroth saves use).
  const protagonist = access.readByte(PARTY_GLOBAL_PROTAGONIST_OFFSET);
  let protagonistWritten = false;
  if (protagonist < PARTY_FORMATION_CHARACTER_COUNT && status[protagonist] === PARTY_CHAR_STATUS_ABSENT) {
    protagonistWritten = write(PARTY_GLOBAL_PROTAGONIST_OFFSET, formation[0]);
  }

  // 6. Sync the active preset's context block so the in-game party menu agrees
  //    with the new formation, but only when it described the party before this
  //    edit. When it did not (a story split, or a party the story put together)
  //    it holds the player's own line-up and stays as it is. Within the block
  //    only characters whose status changed are written; the block has its own
  //    idea of who is locked or absent, so whoever leaves gets that one back.
  const preset = current.presets[current.presetIndex];
  //    The opened file decides: an edit can make the party look like the preset,
  //    or hide a story split, and the next one must still leave the preset alone.
  const presetFollowsParty = followsParty(current, current.presetIndex)
    && (!original || followsParty(original, current.presetIndex));

  if (presetFollowsParty) {
    const originalPresetStatus = original?.presets[current.presetIndex].status;
    const presetStatus = preset.status.map((value, character) => {
      if (status[character] === previousStatus[character]) return value;

      if (status[character] === PARTY_CHAR_STATUS_ACTIVE) return PARTY_CHAR_STATUS_ACTIVE;

      const before = originalPresetStatus?.[character] ?? status[character];
      return before === PARTY_CHAR_STATUS_ACTIVE ? PARTY_CHAR_STATUS_RESERVE : before;
    });
    const presetReserve = charactersWithStatus(presetStatus, PARTY_CHAR_STATUS_RESERVE);
    const presetBench = orderByList(presetReserve, [...bench, ...preset.reserveList]);

    write(preset.base + PARTY_FORMATION_PRIMARY_OFFSET, formation[0]);
    presetStatus.forEach((value, character) => {
      write(preset.base + PARTY_FORMATION_STATUS_OFFSET + character, value);
    });
    for (let slot = 0; slot < PARTY_FORMATION_ACTIVE_LIST_LENGTH; slot += 1) {
      write(preset.base + PARTY_FORMATION_ACTIVE_OFFSET + slot, members[slot] ?? PARTY_FORMATION_EMPTY_ID);
    }
    for (let slot = 0; slot < PARTY_FORMATION_RESERVE_LIST_LENGTH; slot += 1) {
      write(preset.base + PARTY_FORMATION_RESERVE_OFFSET + slot, presetBench[slot] ?? PARTY_FORMATION_EMPTY_ID);
    }
  }

  return {
    changed,
    formation,
    leaderWritten,
    presetSynced: presetFollowsParty ? preset.id : undefined,
    protagonistWritten,
    reserve: bench,
    slotMapsWritten,
    statusWritten,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isStorySplit(status: readonly number[]): boolean {
  return status.some((value) => !KNOWN_STATUS.includes(value));
}

/** Whether the preset describes the party the save is played with. */
function followsParty(snapshot: PartyFormationSnapshot, presetIndex: number): boolean {
  return !snapshot.storySplit && sameMembers(
    snapshot.presets[presetIndex].active,
    snapshot.active.filter((character) => character !== PARTY_FORMATION_EMPTY_ID),
  );
}

function sameMembers(left: readonly number[], right: readonly number[]): boolean {
  return left.length === right.length && left.every((character) => right.includes(character));
}

function charactersWithStatus(status: readonly number[], wanted: number): number[] {
  const characters: number[] = [];
  status.forEach((value, character) => {
    if (value === wanted) {
      characters.push(character);
    }
  });
  return characters;
}

function orderBySlotMap(members: readonly number[], slotMap: readonly number[]): number[] {
  const bySlot = [...members].sort((a, b) => slotValue(slotMap, a) - slotValue(slotMap, b));
  return bySlot;
}

function slotValue(slotMap: readonly number[], character: number): number {
  const slot = slotMap[character];
  return slot === undefined || slot === PARTY_FORMATION_UNASSIGNED_SLOT ? 0xfe : slot;
}

function orderByList(members: readonly number[], list: readonly number[]): number[] {
  const ordered = list.filter((character) => members.includes(character));
  const missing = members.filter((character) => !ordered.includes(character));
  return [...new Set([...ordered, ...missing])];
}

function padFormation(members: readonly number[]): number[] {
  const active = [...members];

  while (active.length < PARTY_FORMATION_ACTIVE_SLOTS) {
    active.push(PARTY_FORMATION_EMPTY_ID);
  }

  return active;
}

function clampPresetIndex(value: number): number {
  return value >= 0 && value < PARTY_FORMATION_CONTEXTS.length ? value : 0;
}

function normalizePartyCharacterId(character: number): number {
  const normalized = Number.isFinite(character) ? Math.trunc(character) : PARTY_FORMATION_EMPTY_ID;

  if (normalized === PARTY_FORMATION_EMPTY_ID || PARTY_FORMATION_PLAYABLE_IDS.includes(normalized as typeof PARTY_FORMATION_PLAYABLE_IDS[number])) {
    return normalized;
  }

  return PARTY_FORMATION_EMPTY_ID;
}

function readBytes(access: ByteAccess, offset: number, count: number): number[] {
  if (offset + count > access.byteLength) {
    return Array.from({ length: count }, () => 0);
  }

  return Array.from({ length: count }, (_, index) => access.readByte(offset + index));
}

function readList(access: ByteAccess, offset: number, count: number): number[] {
  return readBytes(access, offset, count).filter((value) => value !== PARTY_FORMATION_EMPTY_ID);
}
