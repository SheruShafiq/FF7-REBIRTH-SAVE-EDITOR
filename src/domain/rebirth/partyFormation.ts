import { getActiveDataView, getInt, setInt } from "../../core/byteOps";

export const PARTY_FORMATION_EMPTY_ID = 0x10;
export const PARTY_FORMATION_DEFAULT_LEADER_ID = 0x0;
export const PARTY_FORMATION_ACTIVE_SLOTS = 3;
export const PARTY_FORMATION_RESERVE_SLOTS = 6;
export const PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET = 0x450c0;
export const PARTY_FORMATION_PRIMARY_OFFSET = 0x184;
export const PARTY_FORMATION_ACTIVE_OFFSET = 0x195;
export const PARTY_FORMATION_RESERVE_OFFSET = 0x1a4;

export const PARTY_FORMATION_CONTEXTS = [
  { base: 0xe0000, id: "context-0", label: "Party context 0" },
  { base: 0xe05c0, id: "context-1", label: "Party context 1", preferred: true },
  { base: 0xe0b80, id: "context-2", label: "Party context 2" },
] as const;

export const PARTY_FORMATION_PLAYABLE_IDS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

export interface PartyFormationContextState {
  active: number[];
  base: number;
  id: string;
  label: string;
  primary: number;
  reserve: number[];
}

export interface PartyFormationSnapshot {
  active: number[];
  contexts: PartyFormationContextState[];
  primary: number;
}

export interface PartyFormationWriteResult {
  contextsSkipped: string[];
  contextsWritten: string[];
  formation: number[];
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

export function writePartyFormation(dataView: DataView, formation: readonly number[]): PartyFormationWriteResult {
  return writePartyFormationToAccess(
    {
      byteLength: dataView.byteLength,
      readByte: (offset) => dataView.getUint8(offset),
      writeByte: (offset, value) => dataView.setUint8(offset, value),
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
      id: context.id,
      label: context.label,
      primary: access.readByte(context.base + PARTY_FORMATION_PRIMARY_OFFSET),
      reserve: readBytes(access, context.base + PARTY_FORMATION_RESERVE_OFFSET, PARTY_FORMATION_RESERVE_SLOTS),
    }];
  });
  const primary = isByteInBounds(access, PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET)
    ? access.readByte(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET)
    : PARTY_FORMATION_DEFAULT_LEADER_ID;
  const selectedContext = selectPartyFormationContext(contexts, primary);

  return {
    active: normalizePartyFormation(selectedContext?.active ?? []),
    contexts,
    primary,
  };
}

function writePartyFormationToAccess(access: ByteAccess, requestedFormation: readonly number[]): PartyFormationWriteResult {
  const writeByte = access.writeByte;

  if (!writeByte) {
    throw new Error("Party formation writer was not provided.");
  }

  const formation = normalizePartyFormation(requestedFormation);
  const contextsSkipped: string[] = [];
  const contextsWritten: string[] = [];

  if (isByteInBounds(access, PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET)) {
    writeByte(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET, formation[0]);
  }

  for (const context of PARTY_FORMATION_CONTEXTS) {
    if (!isContextInBounds(access, context.base)) {
      contextsSkipped.push(context.id);
      continue;
    }

    const currentReserve = readBytes(access, context.base + PARTY_FORMATION_RESERVE_OFFSET, PARTY_FORMATION_RESERVE_SLOTS);
    const reserve = buildReserveRoster(currentReserve, formation);

    writeByte(context.base + PARTY_FORMATION_PRIMARY_OFFSET, formation[0]);

    formation.forEach((character, slot) => {
      writeByte(context.base + PARTY_FORMATION_ACTIVE_OFFSET + slot, character);
    });

    reserve.forEach((character, slot) => {
      writeByte(context.base + PARTY_FORMATION_RESERVE_OFFSET + slot, character);
    });

    contextsWritten.push(context.id);
  }

  return {
    contextsSkipped,
    contextsWritten,
    formation,
  };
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

function isByteInBounds(access: ByteAccess, offset: number): boolean {
  return offset >= 0 && offset < access.byteLength;
}
