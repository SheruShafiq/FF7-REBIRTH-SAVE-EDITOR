// scripts/buildPartyProbes2026.entry.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// src/domain/rebirth/partyFormation.ts
var PARTY_FORMATION_EMPTY_ID = 16;
var PARTY_FORMATION_DEFAULT_LEADER_ID = 0;
var PARTY_FORMATION_ACTIVE_SLOTS = 3;
var PARTY_FORMATION_PLAYABLE_IDS = [0, 1, 2, 3, 4, 5, 6, 7, 8];
var PARTY_FORMATION_CHARACTER_COUNT = 9;
var PARTY_CHAR_STATUS_ABSENT = 0;
var PARTY_CHAR_STATUS_ACTIVE = 1;
var PARTY_CHAR_STATUS_LOCKED = 3;
var PARTY_CHAR_STATUS_RESERVE = 5;
var PARTY_GLOBAL_STATUS_OFFSET = 1106460;
var PARTY_GLOBAL_PROTAGONIST_OFFSET = 1106459;
var PARTY_PRESET_INDEX_OFFSET = 69208;
var PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET = 282816;
var PARTY_FORMATION_SLOT_MAP_OFFSET = 1191672;
var PARTY_RESERVE_SLOT_MAP_OFFSET = 1191688;
var PARTY_FORMATION_SLOT_MAP_LENGTH = 9;
var PARTY_FORMATION_UNASSIGNED_SLOT = 255;
var PARTY_FORMATION_PRIMARY_OFFSET = 388;
var PARTY_FORMATION_STATUS_OFFSET = 390;
var PARTY_FORMATION_ACTIVE_OFFSET = 405;
var PARTY_FORMATION_ACTIVE_LIST_LENGTH = 15;
var PARTY_FORMATION_RESERVE_OFFSET = 420;
var PARTY_FORMATION_RESERVE_LIST_LENGTH = 12;
var PARTY_FORMATION_CONTEXTS = [
  { base: 917504, id: "context-0", label: "Preset 1" },
  { base: 918976, id: "context-1", label: "Preset 2" },
  { base: 920448, id: "context-2", label: "Preset 3" }
];
function readPartyFormation(dataView) {
  return readPartyFormationFromAccess({
    byteLength: dataView.byteLength,
    readByte: (offset) => dataView.getUint8(offset)
  });
}
function writePartyFormation(dataView, formation) {
  return writePartyFormationToAccess(
    {
      byteLength: dataView.byteLength,
      readByte: (offset) => dataView.getUint8(offset),
      writeByte: (offset, value) => dataView.setUint8(offset, value)
    },
    formation
  );
}
function normalizePartyFormation(formation) {
  const seen = /* @__PURE__ */ new Set();
  const active = [];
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
function readPartyFormationFromAccess(access) {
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
    status
  };
}
function readPresetState(access, context) {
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
    status
  };
}
function writePartyFormationToAccess(access, requestedFormation) {
  if (!access.writeByte) {
    throw new Error("Party formation writer was not provided.");
  }
  let changed = 0;
  const write = (offset, value) => {
    if (access.readByte(offset) === value) {
      return false;
    }
    access.writeByte(offset, value);
    changed += 1;
    return true;
  };
  const formation = normalizePartyFormation(requestedFormation);
  const members = formation.filter((character) => character !== PARTY_FORMATION_EMPTY_ID);
  const memberSet = new Set(members);
  const previousStatus = readBytes(access, PARTY_GLOBAL_STATUS_OFFSET, PARTY_FORMATION_CHARACTER_COUNT);
  const status = previousStatus.map((value, character) => {
    if (memberSet.has(character)) {
      return PARTY_CHAR_STATUS_ACTIVE;
    }
    return value === PARTY_CHAR_STATUS_ACTIVE ? PARTY_CHAR_STATUS_RESERVE : value;
  });
  let statusWritten = false;
  status.forEach((value, character) => {
    statusWritten = write(PARTY_GLOBAL_STATUS_OFFSET + character, value) || statusWritten;
  });
  let slotMapsWritten = false;
  for (let character = 0; character < PARTY_FORMATION_SLOT_MAP_LENGTH; character += 1) {
    const slot = formation.indexOf(character);
    slotMapsWritten = write(
      PARTY_FORMATION_SLOT_MAP_OFFSET + character,
      slot === -1 ? PARTY_FORMATION_UNASSIGNED_SLOT : slot
    ) || slotMapsWritten;
  }
  const previousBench = orderBySlotMap(
    charactersWithStatus(previousStatus, PARTY_CHAR_STATUS_RESERVE),
    readBytes(access, PARTY_RESERVE_SLOT_MAP_OFFSET, PARTY_FORMATION_SLOT_MAP_LENGTH)
  );
  const bench = [
    ...previousBench.filter((character) => status[character] === PARTY_CHAR_STATUS_RESERVE),
    ...charactersWithStatus(status, PARTY_CHAR_STATUS_RESERVE).filter((character) => !previousBench.includes(character))
  ];
  for (let character = 0; character < PARTY_FORMATION_SLOT_MAP_LENGTH; character += 1) {
    const slot = bench.indexOf(character);
    slotMapsWritten = write(
      PARTY_RESERVE_SLOT_MAP_OFFSET + character,
      slot === -1 ? PARTY_FORMATION_UNASSIGNED_SLOT : slot
    ) || slotMapsWritten;
  }
  let leaderWritten = write(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET, formation[0]);
  for (let i = 1; i < 4; i += 1) {
    leaderWritten = write(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET + i, 0) || leaderWritten;
  }
  const protagonist = access.readByte(PARTY_GLOBAL_PROTAGONIST_OFFSET);
  let protagonistWritten = false;
  if (protagonist < PARTY_FORMATION_CHARACTER_COUNT && status[protagonist] === PARTY_CHAR_STATUS_ABSENT) {
    protagonistWritten = write(PARTY_GLOBAL_PROTAGONIST_OFFSET, formation[0]);
  }
  const presetIndex = clampPresetIndex(access.readByte(PARTY_PRESET_INDEX_OFFSET));
  const context = PARTY_FORMATION_CONTEXTS[presetIndex];
  write(context.base + PARTY_FORMATION_PRIMARY_OFFSET, formation[0]);
  status.forEach((value, character) => {
    write(context.base + PARTY_FORMATION_STATUS_OFFSET + character, value);
  });
  for (let slot = 0; slot < PARTY_FORMATION_ACTIVE_LIST_LENGTH; slot += 1) {
    write(context.base + PARTY_FORMATION_ACTIVE_OFFSET + slot, members[slot] ?? PARTY_FORMATION_EMPTY_ID);
  }
  for (let slot = 0; slot < PARTY_FORMATION_RESERVE_LIST_LENGTH; slot += 1) {
    write(context.base + PARTY_FORMATION_RESERVE_OFFSET + slot, bench[slot] ?? PARTY_FORMATION_EMPTY_ID);
  }
  return {
    changed,
    formation,
    leaderWritten,
    presetSynced: context.id,
    protagonistWritten,
    reserve: bench,
    slotMapsWritten,
    statusWritten
  };
}
function charactersWithStatus(status, wanted) {
  const characters = [];
  status.forEach((value, character) => {
    if (value === wanted) {
      characters.push(character);
    }
  });
  return characters;
}
function orderBySlotMap(members, slotMap) {
  const bySlot = [...members].sort((a, b) => slotValue(slotMap, a) - slotValue(slotMap, b));
  return bySlot;
}
function slotValue(slotMap, character) {
  const slot = slotMap[character];
  return slot === void 0 || slot === PARTY_FORMATION_UNASSIGNED_SLOT ? 254 : slot;
}
function orderByList(members, list) {
  const ordered = list.filter((character) => members.includes(character));
  const missing = members.filter((character) => !ordered.includes(character));
  return [.../* @__PURE__ */ new Set([...ordered, ...missing])];
}
function padFormation(members) {
  const active = [...members];
  while (active.length < PARTY_FORMATION_ACTIVE_SLOTS) {
    active.push(PARTY_FORMATION_EMPTY_ID);
  }
  return active;
}
function clampPresetIndex(value) {
  return value >= 0 && value < PARTY_FORMATION_CONTEXTS.length ? value : 0;
}
function normalizePartyCharacterId(character) {
  const normalized = Number.isFinite(character) ? Math.trunc(character) : PARTY_FORMATION_EMPTY_ID;
  if (normalized === PARTY_FORMATION_EMPTY_ID || PARTY_FORMATION_PLAYABLE_IDS.includes(normalized)) {
    return normalized;
  }
  return PARTY_FORMATION_EMPTY_ID;
}
function readBytes(access, offset, count) {
  if (offset + count > access.byteLength) {
    return Array.from({ length: count }, () => 0);
  }
  return Array.from({ length: count }, (_, index) => access.readByte(offset + index));
}
function readList(access, offset, count) {
  return readBytes(access, offset, count).filter((value) => value !== PARTY_FORMATION_EMPTY_ID);
}

// scripts/buildPartyProbes2026.entry.ts
var ROOT = process.cwd();
var OUT = path.join(ROOT, "output", "party-probes");
var NAMES = ["Cloud", "Barret", "Tifa", "Aerith", "RedXIII", "Yuffie", "CaitSith", "Zack", "Sephiroth"];
var probes = [
  {
    dir: "probe-a-normal-cloud-red-barret",
    source: 3,
    formation: [0, 4, 1],
    note: "Normal mode. Expected in game: Cloud / Red XIII / Barret. This was the historical failing target."
  },
  {
    dir: "probe-b-normal-zack-sephiroth",
    source: 1,
    formation: [0, 7, 8],
    note: "Normal mode guests. Expected in game: Cloud / Zack / Sephiroth."
  },
  {
    dir: "probe-c-hard-tifa-yuffie-duo",
    source: 7,
    formation: [2, 5, 16],
    note: "Hard mode short party. Expected in game: Tifa / Yuffie, third slot empty."
  },
  {
    dir: "probe-d-hard-sephiroth-leader",
    source: 5,
    formation: [8, 7, 2],
    note: "Hard mode guest leader. Expected in game: Sephiroth / Zack / Tifa with Sephiroth leading."
  }
];
var readme = [
  "# Party editor probe saves (2026-06-12)",
  "",
  "Each folder contains a save patched with the verified party model. Copy the",
  ".sav into your save directory (it keeps its original slot number), load it,",
  "check the party in the field AND in the party menu, ideally win one battle,",
  "then save to a NEW slot and bring that game-resaved file back for diffing.",
  ""
];
for (const probe of probes) {
  const sourceName = `ff7rebirth${String(probe.source).padStart(3, "0")}.sav`;
  const buffer = readFileSync(path.join(ROOT, "saves", sourceName));
  const view = new DataView(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  const result = writePartyFormation(view, probe.formation);
  const snapshot = readPartyFormation(view);
  const dir = path.join(OUT, probe.dir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, sourceName), Buffer.from(view.buffer));
  const formationLabel = snapshot.active.map((ch) => NAMES[ch] ?? "Empty").join(" / ");
  console.log(`${probe.dir}: ${formationLabel} (${result.changed} bytes changed, preset synced: ${result.presetSynced})`);
  readme.push(`## ${probe.dir}`, "", `- Source: saves/${sourceName}`, `- Written formation: ${formationLabel}`, `- ${probe.note}`, "");
}
writeFileSync(path.join(OUT, "README.md"), readme.join("\n"));
console.log(`
Probes written to ${OUT}`);
