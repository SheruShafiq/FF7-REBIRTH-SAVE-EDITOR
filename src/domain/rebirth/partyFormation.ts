import { getActiveDataView, getInt, setInt } from "../../core/byteOps";

export const PARTY_FORMATION_EMPTY_ID = 0x10;
export const PARTY_FORMATION_DEFAULT_LEADER_ID = 0x0;
export const PARTY_FORMATION_ACTIVE_SLOTS = 3;
export const PARTY_FORMATION_RESERVE_SLOTS = 6;
export const PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET = 0x450c0;
export const PARTY_FORMATION_SLOT_MAP_OFFSET = 0x122ef8;
export const PARTY_FORMATION_SLOT_MAP_LENGTH = 9;
export const PARTY_FORMATION_UNASSIGNED_SLOT = 0xff;
export const PARTY_FORMATION_PRIMARY_OFFSET = 0x184;
export const PARTY_FORMATION_CURRENT_OFFSET = 0x18c;
export const PARTY_FORMATION_ACTIVE_OFFSET = 0x195;
export const PARTY_FORMATION_RESERVE_OFFSET = 0x1a4;
export const PARTY_FORMATION_SCENE_SOURCE_ROW_LENGTH = 4;
export const PARTY_FORMATION_SCENE_SOURCE_OFFSETS = [0x8512c5, 0x851885] as const;

export const PARTY_FORMATION_CONTEXTS = [
  { base: 0xe0000, id: "context-0", label: "Preset 1" },
  { base: 0xe05c0, id: "context-1", label: "Preset 2", preferred: true },
  { base: 0xe0b80, id: "context-2", label: "Preset 3" },
] as const;

export const PARTY_FORMATION_PLAYABLE_IDS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

export interface PartyFormationContextState {
  active: number[];
  base: number;
  current: number;
  id: string;
  label: string;
  primary: number;
  reserve: number[];
}

export interface PartyFormationSnapshot {
  active: number[];
  contexts: PartyFormationContextState[];
  primary: number;
  slotMap: number[];
  source: "slot-map" | "context";
}

export interface PartyFormationWriteResult {
  contextsSkipped: string[];
  contextsWritten: string[];
  formation: number[];
  sceneSourceRowsWritten: number[];
  slotMapWritten: boolean;
}

interface ByteAccess {
  byteLength: number;
  readByte: (offset: number) => number;
  writeByte?: (offset: number, value: number) => void;
  rawArray?: Uint8Array;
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

export function writePartyFormation(dataView: DataView, formation: readonly number[]): PartyFormationWriteResult {
  return writePartyFormationToAccess(
    {
      byteLength: dataView.byteLength,
      readByte: (offset) => dataView.getUint8(offset),
      writeByte: (offset, value) => dataView.setUint8(offset, value),
      rawArray: new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength),
    },
    formation,
  );
}

export function writeActivePartyFormation(formation: readonly number[]): PartyFormationWriteResult {
  const dataView = getActiveDataView();

  return writePartyFormationToAccess(
    {
      byteLength: dataView.byteLength,
      readByte: (offset) => getInt(offset, "uint8"),
      writeByte: (offset, value) => setInt(offset, "uint8", value),
      rawArray: new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength),
    },
    formation,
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

function readPartyFormationFromAccess(access: ByteAccess): PartyFormationSnapshot {
  const contexts = PARTY_FORMATION_CONTEXTS.flatMap((context) => {
    if (!isContextInBounds(access, context.base)) {
      return [];
    }

    return [{
      active: readBytes(access, context.base + PARTY_FORMATION_ACTIVE_OFFSET, PARTY_FORMATION_ACTIVE_SLOTS),
      base: context.base,
      current: access.readByte(context.base + PARTY_FORMATION_CURRENT_OFFSET),
      id: context.id,
      label: context.label,
      primary: access.readByte(context.base + PARTY_FORMATION_PRIMARY_OFFSET),
      reserve: readBytes(access, context.base + PARTY_FORMATION_RESERVE_OFFSET, PARTY_FORMATION_RESERVE_SLOTS),
    }];
  });
  const primary = isByteInBounds(access, PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET)
    ? access.readByte(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET)
    : PARTY_FORMATION_DEFAULT_LEADER_ID;
  const slotMap = readPartySlotMap(access);
  const authoritativeActive = readActiveFormationFromSlotMap(slotMap);
  const selectedContext = selectPartyFormationContext(contexts, primary);

  return {
    active: authoritativeActive ?? normalizePartyFormation(selectedContext?.active ?? []),
    contexts,
    primary,
    slotMap,
    source: authoritativeActive ? "slot-map" : "context",
  };
}

function writePartyFormationToAccess(access: ByteAccess, requestedFormation: readonly number[]): PartyFormationWriteResult {
  const writeByte = access.writeByte;

  if (!writeByte) {
    throw new Error("Party formation writer was not provided.");
  }

  const formation = normalizePartyFormation(requestedFormation);
  const previousSnapshot = readPartyFormationFromAccess(access);
  const previousFormation = previousSnapshot.active;
  const selectedContext = selectPartyFormationContext(previousSnapshot.contexts, previousSnapshot.primary);
  const matchingContextIds = new Set(
    previousSnapshot.contexts
      .filter((context) => rowsContainSameActiveMembers(context.active, previousFormation))
      .map((context) => context.id),
  );
  const contextsSkipped: string[] = [];
  const contextsWritten: string[] = [];
  const slotMapWritten = writePartySlotMap(access, formation);

  if (isByteInBounds(access, PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET)) {
    writeByte(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET, formation[0]);
  }

  for (const context of PARTY_FORMATION_CONTEXTS) {
    if (!isContextInBounds(access, context.base)) {
      contextsSkipped.push(context.id);
      continue;
    }

    if (previousSnapshot.source === "slot-map" && matchingContextIds.size > 0 && !matchingContextIds.has(context.id)) {
      continue;
    }

    if (previousSnapshot.source === "slot-map" && matchingContextIds.size === 0 && context.id !== selectedContext?.id) {
      continue;
    }

    if (previousSnapshot.source === "context" && context.id !== selectedContext?.id) {
      continue;
    }

    const currentReserve = readBytes(access, context.base + PARTY_FORMATION_RESERVE_OFFSET, PARTY_FORMATION_RESERVE_SLOTS);
    const reserve = buildReserveRoster(currentReserve, formation);

    writeByte(context.base + PARTY_FORMATION_PRIMARY_OFFSET, formation[0]);
    writeByte(context.base + PARTY_FORMATION_CURRENT_OFFSET, formation[0]);

    formation.forEach((character, slot) => {
      writeByte(context.base + PARTY_FORMATION_ACTIVE_OFFSET + slot, character);
    });

    reserve.forEach((character, slot) => {
      writeByte(context.base + PARTY_FORMATION_RESERVE_OFFSET + slot, character);
    });

    contextsWritten.push(context.id);
  }

  const sceneSourceRowsWritten = replaceDynamicPartyRows(access, previousFormation, formation);

  return {
    contextsSkipped,
    contextsWritten,
    formation,
    sceneSourceRowsWritten,
    slotMapWritten,
  };
}

function readPartySlotMap(access: ByteAccess): number[] {
  if (!isPartySlotMapInBounds(access)) {
    return [];
  }

  return readBytes(access, PARTY_FORMATION_SLOT_MAP_OFFSET, PARTY_FORMATION_SLOT_MAP_LENGTH);
}

function readActiveFormationFromSlotMap(slotMap: readonly number[]): number[] | undefined {
  if (slotMap.length < PARTY_FORMATION_SLOT_MAP_LENGTH) {
    return undefined;
  }

  const active = Array.from({ length: PARTY_FORMATION_ACTIVE_SLOTS }, () => PARTY_FORMATION_EMPTY_ID);

  PARTY_FORMATION_PLAYABLE_IDS.forEach((character) => {
    const slot = slotMap[character];

    if (slot >= 0 && slot < PARTY_FORMATION_ACTIVE_SLOTS && active[slot] === PARTY_FORMATION_EMPTY_ID) {
      active[slot] = character;
    }
  });

  return active.some((character) => character !== PARTY_FORMATION_EMPTY_ID)
    ? normalizePartyFormation(active)
    : undefined;
}

function writePartySlotMap(access: ByteAccess, formation: readonly number[]): boolean {
  const writeByte = access.writeByte;

  if (!writeByte || !isPartySlotMapInBounds(access)) {
    return false;
  }

  for (let index = 0; index < PARTY_FORMATION_SLOT_MAP_LENGTH; index += 1) {
    writeByte(PARTY_FORMATION_SLOT_MAP_OFFSET + index, PARTY_FORMATION_UNASSIGNED_SLOT);
  }

  formation.forEach((character, slot) => {
    if (character === PARTY_FORMATION_EMPTY_ID) {
      return;
    }

    writeByte(PARTY_FORMATION_SLOT_MAP_OFFSET + character, slot);
  });

  return true;
}

function replaceDynamicPartyRows(
  access: ByteAccess,
  previousFormation: readonly number[],
  formation: readonly number[],
): number[] {
  const writeByte = access.writeByte;

  if (!writeByte) {
    return [];
  }

  const prevActive = previousFormation
    .slice(0, PARTY_FORMATION_ACTIVE_SLOTS)
    .filter((character) => character !== PARTY_FORMATION_EMPTY_ID)
    .toSorted((a, b) => a - b);

  const nextRow = formation.slice(0, PARTY_FORMATION_ACTIVE_SLOTS);
  const written: number[] = [];
  const limit = access.byteLength - 10;
  
  const read = access.rawArray 
    ? (offset: number) => access.rawArray![offset] 
    : access.readByte;

  for (let i = 0; i < limit; i += 1) {
    const b0 = read(i);
    const b1 = read(i + 1);
    const b2 = read(i + 2);

    if (
      (b0 !== PARTY_FORMATION_EMPTY_ID && (b0 < 0 || b0 > 8)) ||
      (b1 !== PARTY_FORMATION_EMPTY_ID && (b1 < 0 || b1 > 8)) ||
      (b2 !== PARTY_FORMATION_EMPTY_ID && (b2 < 0 || b2 > 8))
    ) {
      continue;
    }

    let a = b0 !== PARTY_FORMATION_EMPTY_ID ? b0 : -1;
    let b = b1 !== PARTY_FORMATION_EMPTY_ID ? b1 : -1;
    let c = b2 !== PARTY_FORMATION_EMPTY_ID ? b2 : -1;

    if (a > b) { const temp = a; a = b; b = temp; }
    if (b > c) { const temp = b; b = c; c = temp; }
    if (a > b) { const temp = a; a = b; b = temp; }

    const curActive = [];
    if (a !== -1) curActive.push(a);
    if (b !== -1) curActive.push(b);
    if (c !== -1) curActive.push(c);

    if (curActive.length !== prevActive.length) {
      continue;
    }

    let matches = true;
    for (let k = 0; k < curActive.length; k++) {
      if (curActive[k] !== prevActive[k]) {
        matches = false;
        break;
      }
    }

    if (!matches) {
      continue;
    }

    let isZero = true;
    let isTen = true;

    for (let j = 3; j < 8; j += 1) {
      const p = read(i + j);
      if (p !== 0x00) {
        isZero = false;
      }
      if (p !== 0x10) {
        isTen = false;
      }
    }

    if (isZero || isTen) {
      writeByte(i, nextRow[0]);
      writeByte(i + 1, nextRow[1]);
      writeByte(i + 2, nextRow[2]);
      written.push(i);
      i += 8; // Skip trailing zeroes to prevent overlapping matches
    }
  }

  return written;
}

function rowsContainSameActiveMembers(row: readonly number[], formation: readonly number[]): boolean {
  const rowCharacters = row
    .slice(0, PARTY_FORMATION_ACTIVE_SLOTS)
    .filter((character) => character !== PARTY_FORMATION_EMPTY_ID)
    .toSorted((a, b) => a - b);
  const formationCharacters = formation
    .slice(0, PARTY_FORMATION_ACTIVE_SLOTS)
    .filter((character) => character !== PARTY_FORMATION_EMPTY_ID)
    .toSorted((a, b) => a - b);

  return (
    rowCharacters.length === formationCharacters.length &&
    rowCharacters.every((character, index) => character === formationCharacters[index])
  );
}

function selectPartyFormationContext(contexts: PartyFormationContextState[], primary: number): PartyFormationContextState | undefined {
  const preferredContext = contexts.find((context) => context.id === "context-1");

  if (preferredContext) {
    return preferredContext;
  }

  return contexts.find((context) => (
    context.primary === primary &&
    context.active[0] === primary &&
    context.active.some((character) => character !== PARTY_FORMATION_EMPTY_ID)
  )) ?? contexts.find((context) => context.active.some((character) => character !== PARTY_FORMATION_EMPTY_ID)) ?? contexts[0];
}

function buildReserveRoster(currentReserve: readonly number[], activeFormation: readonly number[]): number[] {
  const active = new Set(activeFormation.filter((character) => character !== PARTY_FORMATION_EMPTY_ID));
  const reserve: number[] = [];
  const seen = new Set<number>();

  [...currentReserve, ...PARTY_FORMATION_PLAYABLE_IDS].forEach((rawCharacter) => {
    const character = normalizePartyCharacterId(rawCharacter);

    if (
      character === PARTY_FORMATION_EMPTY_ID ||
      active.has(character) ||
      seen.has(character) ||
      reserve.length >= PARTY_FORMATION_RESERVE_SLOTS
    ) {
      return;
    }

    seen.add(character);
    reserve.push(character);
  });

  while (reserve.length < PARTY_FORMATION_RESERVE_SLOTS) {
    reserve.push(PARTY_FORMATION_EMPTY_ID);
  }

  return reserve;
}

function normalizePartyCharacterId(character: number): number {
  const normalized = Number.isFinite(character) ? Math.trunc(character) : PARTY_FORMATION_EMPTY_ID;

  if (normalized === PARTY_FORMATION_EMPTY_ID || PARTY_FORMATION_PLAYABLE_IDS.includes(normalized as typeof PARTY_FORMATION_PLAYABLE_IDS[number])) {
    return normalized;
  }

  return PARTY_FORMATION_EMPTY_ID;
}

function readBytes(access: ByteAccess, offset: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) => access.readByte(offset + index));
}

function isContextInBounds(access: ByteAccess, base: number): boolean {
  return base + PARTY_FORMATION_RESERVE_OFFSET + PARTY_FORMATION_RESERVE_SLOTS <= access.byteLength;
}

function isPartySlotMapInBounds(access: ByteAccess): boolean {
  return PARTY_FORMATION_SLOT_MAP_OFFSET + PARTY_FORMATION_SLOT_MAP_LENGTH <= access.byteLength;
}

function isByteInBounds(access: ByteAccess, offset: number): boolean {
  return offset >= 0 && offset < access.byteLength;
}
