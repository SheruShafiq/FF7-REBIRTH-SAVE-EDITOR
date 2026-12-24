import { dataTypeToLength } from "../../core/byteOps";
import type {
  ExperimentalProgressCandidate,
  ExperimentalProgressCategory,
  ExperimentalProgressConfidence,
  ExperimentalProgressReport,
} from "../../core/model";
import type { GameJson, Item, ItemBitflags, ItemInt } from "../../core/types";
import { ITEM_TABLE_BASE } from "./saveLayout";

/** Upper bound of the inventory/materia storage heuristic used by party diagnostics. */
const INVENTORY_STORAGE_END = 0xc7a68;

interface CandidateRange {
  confidence: ExperimentalProgressConfidence;
  id: ExperimentalProgressCategory;
  label: string;
  start: number;
  end: number;
}

interface KnownField {
  bit?: number;
  label: string;
  offset: number;
}

interface KnownSaveMap {
  bitBytes: Set<number>;
  bitKeys: Set<string>;
  byteOffsets: Set<number>;
  /** Sorted by offset so nearby-label lookups can binary search. */
  fields: KnownField[];
}

export interface DiagnosticsReferenceSave {
  dataView: DataView;
  id: string;
  label?: string;
}

export interface PartyFormationCandidateValue {
  characters: number[];
  names: string[];
  raw: string;
  saveId: string;
  saveLabel: string;
}

export interface PartyFormationCandidate {
  confidence: ExperimentalProgressConfidence;
  encoding: "known-uint32-triplet" | "uint8-triplet" | "uint32-triplet";
  hexOffset: string;
  id: string;
  offset: number;
  reasons: string[];
  score: number;
  status: "candidate" | "rejected";
  values: PartyFormationCandidateValue[];
}

export interface PartyFormationDiagnosticsReport {
  candidates: PartyFormationCandidate[];
  notes: string[];
  saveCount: number;
  scannedRanges: Array<{ end: string; id: string; label: string; start: string }>;
  summary: {
    candidateCount: number;
    highConfidence: number;
    rejectedCount: number;
    zackOrSephirothCandidates: number;
  };
}

export interface GauntletInvariantResult {
  current: number;
  expectedGauntlet: number;
  group: "arrivalCutscene" | "dojoDoor" | "fightAvailability" | "finalGilgamesh";
  hexOffset: string;
  id: string;
  label: string;
  mask: number;
  matchesGauntlet: boolean;
  offset: number;
  referenceValues: Array<{ saveId: string; saveLabel: string; value: number }>;
  verification: "confirmed" | "unverified";
}

export interface GauntletStateSnapshot {
  label: string;
  saveId: string;
  values: Record<string, number>;
}

export interface GauntletDiagnosticsReport {
  checks: GauntletInvariantResult[];
  notes: string[];
  saveCount: number;
  snapshots: GauntletStateSnapshot[];
  summary: {
    checked: number;
    matchingGauntlet: number;
    suspectGroups: string[];
    unverifiedChecks: number;
  };
}

const BIT_RANGES: CandidateRange[] = [
  { id: "questStory", label: "Quest / Story Candidates", start: 0x448c0, end: 0x44980, confidence: "high" },
  { id: "regionalEvents", label: "Regional Event Flags", start: 0x44980, end: 0x45080, confidence: "medium" },
  { id: "unknownProgressBits", label: "Unknown Progress Bits", start: 0x45080, end: 0x46000, confidence: "low" },
];

const RAW_VALUE_RANGE: CandidateRange = {
  id: "rawProgressValues",
  label: "Raw Progress Values",
  start: 0x448c0,
  end: 0x46000,
  confidence: "medium",
};

const MAX_CANDIDATES_PER_RANGE = 400;

const VALID_PARTY_IDS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 0x10]);
const GUEST_PARTY_IDS = new Set([7, 8]);
const PARTY_CANDIDATE_LIMIT = 80;
const PARTY_SCAN_RANGES = [
  { id: "player-state", label: "Player / Progress State", start: 0x3c00, end: 0x50000 },
  { id: "scene-state", label: "Scene Actor State", start: 0xe0000, end: 0xe5000 },
  { id: "battle-actor-state", label: "Battle / Actor State", start: 0x10e000, end: 0x10f000 },
  { id: "late-world-state", label: "Late World State", start: 0x157c000, end: 0x157c900 },
];

const PARTY_CHARACTER_NAMES: Record<number, string> = {
  0: "Cloud Strife",
  1: "Barret Wallace",
  2: "Tifa Lockhart",
  3: "Aerith Gainsborough",
  4: "Red XIII",
  5: "Yuffie Kisaragi",
  6: "Cait Sith",
  7: "Zack Fair",
  8: "Sephiroth",
  0x10: "-",
};

const GAUNTLET_DIAGNOSTIC_CHECKS = [
  {
    group: "arrivalCutscene",
    id: "phase-marker",
    label: "Gilgamesh island phase marker",
    offset: 0x32b24,
    mask: 0xff,
    expectedGauntlet: 0x00,
    verification: "confirmed",
  },
  {
    group: "arrivalCutscene",
    id: "island-encounter-state",
    label: "Island encounter state",
    offset: 0x44fc2,
    mask: 0xff,
    expectedGauntlet: 0x04,
    verification: "confirmed",
  },
  {
    group: "fightAvailability",
    id: "quest-progress-bits",
    label: "Island quest progress bits",
    offset: 0x449e3,
    mask: 0x0f,
    expectedGauntlet: 0x00,
    verification: "unverified",
  },
  {
    group: "fightAvailability",
    id: "summon-handoff",
    label: "Summon gauntlet handoff flags",
    offset: 0x44fdb,
    mask: 0xff,
    expectedGauntlet: 0x00,
    verification: "unverified",
  },
  {
    group: "fightAvailability",
    id: "island-progress-bits",
    label: "Island progress bits",
    offset: 0x44fdc,
    mask: 0x07,
    expectedGauntlet: 0x00,
    verification: "unverified",
  },
  {
    group: "dojoDoor",
    id: "world-object-a",
    label: "Island world object active state A",
    offset: 0x627d53,
    mask: 0xff,
    expectedGauntlet: 0x01,
    verification: "unverified",
  },
  {
    group: "dojoDoor",
    id: "shrine-counter",
    label: "Shrine actor activation counter",
    offset: 0x628d50,
    mask: 0xff,
    expectedGauntlet: 0x04,
    verification: "unverified",
  },
  {
    group: "dojoDoor",
    id: "shrine-actor-byte",
    label: "Shrine actor state byte",
    offset: 0x628d58,
    mask: 0xff,
    expectedGauntlet: 0x17,
    verification: "unverified",
  },
  {
    group: "finalGilgamesh",
    id: "final-retry-cue",
    label: "Final Gilgamesh retry cue",
    offset: 0x44f21,
    mask: 0x80,
    expectedGauntlet: 0x00,
    verification: "confirmed",
  },
  {
    group: "finalGilgamesh",
    id: "gardens-discovery",
    label: "Gilgamesh Gardens discovery flag",
    offset: 0x44f24,
    mask: 0x08,
    expectedGauntlet: 0x00,
    verification: "confirmed",
  },
] satisfies Array<{
  expectedGauntlet: number;
  group: GauntletInvariantResult["group"];
  id: string;
  label: string;
  mask: number;
  offset: number;
  verification: GauntletInvariantResult["verification"];
}>;

// The known-field map only depends on the parsed schema, which is rebuilt per
// load; caching it per items array makes rescans after edits cheap.
const knownSaveMapCache = new WeakMap<Item[], KnownSaveMap>();

function getKnownSaveMap(items: Item[]): KnownSaveMap {
  let known = knownSaveMapCache.get(items);

  if (!known) {
    known = collectKnownSaveMap(items);
    knownSaveMapCache.set(items, known);
  }

  return known;
}

/**
 * Lists what was set in the save as it was opened (`originalView`), so that a flag
 * stays in the list, and can be switched on again, after it is switched off.
 */
export function scanExperimentalProgress(gameJson: GameJson, originalView: DataView): ExperimentalProgressReport {
  const known = getKnownSaveMap(gameJson.items);
  const lists = [
    ...BIT_RANGES.map((range) => scanUnknownBits(originalView, known, range)),
    scanRawValues(originalView, known),
  ];
  const candidates = lists.flat();
  const ranges = [...BIT_RANGES, RAW_VALUE_RANGE].map((range, index) => ({
    candidateCount: lists[index].length,
    id: range.id,
    isCutOff: lists[index].length >= MAX_CANDIDATES_PER_RANGE,
    label: range.label,
    nonZeroBytes: countNonZeroBytes(originalView, range.start, range.end),
    range: `${toHex(range.start)}-${toHex(range.end - 1)}`,
  }));
  const highConfidence = candidates.filter((candidate) => candidate.confidence === "high").length;
  const rawValues = candidates.filter((candidate) => candidate.category === "rawProgressValues").length;
  const editableCandidates = candidates.filter((candidate) => candidate.editable).length;

  return {
    candidates,
    knownBitKeys: [...known.bitKeys].sort(),
    knownByteOffsets: [...known.byteOffsets].sort((a, b) => a - b),
    ranges,
    summary: {
      editableCandidates,
      highConfidence,
      rawValues,
      totalCandidates: candidates.length,
    },
  };
}

/** The same list with the values the save holds now. */
export function refreshExperimentalProgress(report: ExperimentalProgressReport, dataView: DataView): ExperimentalProgressReport {
  return {
    ...report,
    candidates: report.candidates.map((candidate) => {
      const byte = dataView.getUint8(candidate.offset);
      const currentValue = candidate.dataType === "bit" ? (byte & (1 << (candidate.bit ?? 0))) !== 0 : byte;

      return currentValue === candidate.currentValue ? candidate : { ...candidate, currentValue };
    }),
  };
}

export function writeExperimentalCandidate(
  candidate: ExperimentalProgressCandidate,
  value: boolean | number,
  dataView: DataView,
): void {
  if (!candidate.editable) {
    throw new Error("Experimental candidate is locked.");
  }

  if (candidate.dataType === "bit") {
    const bit = candidate.bit ?? 0;
    const current = dataView.getUint8(candidate.offset);
    const next = value ? current | (1 << bit) : current & ~(1 << bit);
    dataView.setUint8(candidate.offset, next);
    return;
  }

  dataView.setUint8(candidate.offset, clamp(Number(value), 0, 0xff));
}

export function scanPartyFormationDiagnostics(referenceSaves: readonly DiagnosticsReferenceSave[]): PartyFormationDiagnosticsReport {
  const saves: Array<DiagnosticsReferenceSave & { label: string }> = referenceSaves.map((save, index) => ({
    ...save,
    id: save.id || `save-${index + 1}`,
    label: save.label || save.id || `Save ${index + 1}`,
  }));
  const candidates: PartyFormationCandidate[] = [];
  const notes = [
    "Legacy party editor offsets 0x44700/0x44704/0x44708 are marked as a rejected candidate because user testing found no in-game effect.",
  ];

  if (saves.length > 0) {
    candidates.push(createKnownPartyEditorRejection(saves));
  }

  if (saves.length < 2) {
    notes.push("Add at least one reference save to compare party structures; single-save diagnostics only report known false leads.");
  } else {
    for (const range of PARTY_SCAN_RANGES) {
      scanPartyRange(saves, range, "uint8-triplet", candidates);
      scanPartyRange(saves, range, "uint32-triplet", candidates);
    }
  }

  const orderedCandidates = candidates
    .toSorted((a, b) => (
      statusWeight(a.status) - statusWeight(b.status)
      || b.score - a.score
      || a.offset - b.offset
      || a.encoding.localeCompare(b.encoding)
    ))
    .slice(0, PARTY_CANDIDATE_LIMIT);
  const activeCandidates = orderedCandidates.filter((candidate) => candidate.status === "candidate");
  const rejectedCandidates = orderedCandidates.filter((candidate) => candidate.status === "rejected");

  return {
    candidates: orderedCandidates,
    notes,
    saveCount: saves.length,
    scannedRanges: PARTY_SCAN_RANGES.map((range) => ({
      end: toHex(range.end - 1),
      id: range.id,
      label: range.label,
      start: toHex(range.start),
    })),
    summary: {
      candidateCount: activeCandidates.length,
      highConfidence: activeCandidates.filter((candidate) => candidate.confidence === "high").length,
      rejectedCount: rejectedCandidates.length,
      zackOrSephirothCandidates: activeCandidates.filter((candidate) => candidate.values.some((value) => value.characters.some((character) => GUEST_PARTY_IDS.has(character)))).length,
    },
  };
}

export function scanGilgameshGauntletDiagnostics(referenceSaves: readonly DiagnosticsReferenceSave[]): GauntletDiagnosticsReport {
  const saves: Array<DiagnosticsReferenceSave & { label: string }> = referenceSaves.map((save, index) => ({
    ...save,
    id: save.id || `save-${index + 1}`,
    label: save.label || save.id || `Save ${index + 1}`,
  }));
  const currentSave = saves[0];
  const checks = GAUNTLET_DIAGNOSTIC_CHECKS.map((check) => {
    const current = currentSave ? readMaskedByte(currentSave.dataView, check.offset, check.mask) : 0;

    return {
      current,
      expectedGauntlet: check.expectedGauntlet,
      group: check.group,
      hexOffset: toHex(check.offset),
      id: check.id,
      label: check.label,
      mask: check.mask,
      matchesGauntlet: current === (check.expectedGauntlet & check.mask),
      offset: check.offset,
      referenceValues: saves.slice(1).map((save) => ({
        saveId: save.id,
        saveLabel: save.label,
        value: readMaskedByte(save.dataView, check.offset, check.mask),
      })),
      verification: check.verification,
    };
  });
  const snapshots = saves.map((save) => ({
    label: save.label,
    saveId: save.id,
    values: Object.fromEntries(
      GAUNTLET_DIAGNOSTIC_CHECKS.map((check) => [check.id, readMaskedByte(save.dataView, check.offset, check.mask)]),
    ),
  }));
  const suspectGroups = [...new Set(
    checks
      .filter((check) => !check.matchesGauntlet || check.verification === "unverified")
      .map((check) => check.group),
  )].sort();
  const notes = [
    "Full gauntlet reset is diagnostics-only because user testing reached the arrival cutscene but left fights completed and the dojo door closed.",
    "Unverified fight and dojo checks need comparison against a known open-door, pre-fight save before any v2 write patch is promoted.",
  ];

  if (saves.length < 2) {
    notes.push("Add failed-patched and known-good island saves as references to identify the missing fight availability and door flags.");
  }

  return {
    checks,
    notes,
    saveCount: saves.length,
    snapshots,
    summary: {
      checked: checks.length,
      matchingGauntlet: checks.filter((check) => check.matchesGauntlet).length,
      suspectGroups,
      unverifiedChecks: checks.filter((check) => check.verification === "unverified").length,
    },
  };
}

function createKnownPartyEditorRejection(saves: Array<DiagnosticsReferenceSave & { label: string }>): PartyFormationCandidate {
  const offset = 0x44700;
  const values = saves.map((save) => {
    const characters = readUint32PartyTriplet(save.dataView, offset);

    return createPartyCandidateValue(save, characters);
  });

  return {
    confidence: "low",
    encoding: "known-uint32-triplet",
    hexOffset: toHex(offset),
    id: "party-known-rejected-44700",
    offset,
    reasons: [
      "Legacy stable editor wrote this uint32 triplet.",
      "User testing confirmed changing it has no visible in-game party effect.",
      "Kept in diagnostics so future scans do not re-promote the same false lead.",
    ],
    score: -100,
    status: "rejected",
    values,
  };
}

function scanPartyRange(
  saves: Array<DiagnosticsReferenceSave & { label: string }>,
  range: { end: number; id: string; label: string; start: number },
  encoding: PartyFormationCandidate["encoding"],
  candidates: PartyFormationCandidate[],
): void {
  if (encoding === "known-uint32-triplet") {
    return;
  }

  const minLength = Math.min(...saves.map((save) => save.dataView.byteLength));
  const end = Math.min(range.end, minLength - (encoding === "uint32-triplet" ? 12 : 3));
  const step = encoding === "uint32-triplet" ? 4 : 1;

  for (let offset = range.start; offset <= end; offset += step) {
    const rows = saves.map((save) => {
      const characters = encoding === "uint32-triplet"
        ? readUint32PartyTriplet(save.dataView, offset)
        : readUint8PartyTriplet(save.dataView, offset);

      return createPartyCandidateValue(save, characters);
    });

    if (!rows.every((row) => row.characters.every((character) => VALID_PARTY_IDS.has(character)))) {
      continue;
    }

    if (!partyRowsVary(rows) && !partyRowsContainGuest(rows)) {
      continue;
    }

    const candidate = scorePartyCandidate(offset, encoding, rows);

    if (candidate.score <= 0) {
      continue;
    }

    candidates.push(candidate);
  }
}

function scorePartyCandidate(
  offset: number,
  encoding: Exclude<PartyFormationCandidate["encoding"], "known-uint32-triplet">,
  values: PartyFormationCandidateValue[],
): PartyFormationCandidate {
  let score = 0;
  const reasons: string[] = [];

  if (partyRowsVary(values)) {
    score += 30;
    reasons.push("Values differ across reference saves.");
  }

  if (partyRowsContainGuest(values)) {
    score += 35;
    reasons.push("At least one reference save contains Zack or Sephiroth.");
  }

  if (values.every((value) => hasUniqueNonEmptyCharacters(value.characters))) {
    score += 15;
    reasons.push("Each row has unique non-empty character IDs.");
  }

  // Inventory tables run from the generic item table to just past the materia data table.
  if (offset >= ITEM_TABLE_BASE && offset < INVENTORY_STORAGE_END) {
    score -= 45;
    reasons.push("Offset is inside inventory/materia storage, a common false-positive region.");
  }

  if (offset >= 0x44700 && offset <= 0x44708) {
    score -= 80;
    reasons.push("Offset overlaps the rejected party editor false lead.");
  }

  return {
    confidence: score >= 70 ? "high" : score >= 40 ? "medium" : "low",
    encoding,
    hexOffset: toHex(offset),
    id: `party-${encoding}-${offset.toString(16)}`,
    offset,
    reasons,
    score,
    status: "candidate",
    values,
  };
}

function createPartyCandidateValue(
  save: DiagnosticsReferenceSave & { label: string },
  characters: number[],
): PartyFormationCandidateValue {
  return {
    characters,
    names: characters.map((character) => PARTY_CHARACTER_NAMES[character] || `0x${character.toString(16)}`),
    raw: characters.map((character) => `0x${character.toString(16).padStart(2, "0")}`).join(" "),
    saveId: save.id,
    saveLabel: save.label,
  };
}

function readUint8PartyTriplet(dataView: DataView, offset: number): number[] {
  if (offset + 2 >= dataView.byteLength) {
    return [-1, -1, -1];
  }

  return [
    dataView.getUint8(offset),
    dataView.getUint8(offset + 1),
    dataView.getUint8(offset + 2),
  ];
}

function readUint32PartyTriplet(dataView: DataView, offset: number): number[] {
  if (offset + 11 >= dataView.byteLength) {
    return [-1, -1, -1];
  }

  return [
    dataView.getUint32(offset, true),
    dataView.getUint32(offset + 4, true),
    dataView.getUint32(offset + 8, true),
  ];
}

function partyRowsVary(values: PartyFormationCandidateValue[]): boolean {
  return new Set(values.map((value) => value.characters.join(","))).size > 1;
}

function partyRowsContainGuest(values: PartyFormationCandidateValue[]): boolean {
  return values.some((value) => value.characters.some((character) => GUEST_PARTY_IDS.has(character)));
}

function hasUniqueNonEmptyCharacters(characters: number[]): boolean {
  const nonEmpty = characters.filter((character) => character !== 0x10);

  return new Set(nonEmpty).size === nonEmpty.length;
}

function statusWeight(status: PartyFormationCandidate["status"]): number {
  return status === "candidate" ? 0 : 1;
}

function readMaskedByte(dataView: DataView, offset: number, mask: number): number {
  if (offset >= dataView.byteLength) {
    return 0;
  }

  return dataView.getUint8(offset) & mask;
}

function scanUnknownBits(dataView: DataView, known: KnownSaveMap, range: CandidateRange): ExperimentalProgressCandidate[] {
  const candidates: ExperimentalProgressCandidate[] = [];

  for (let offset = range.start; offset < Math.min(range.end, dataView.byteLength); offset += 1) {
    const byte = dataView.getUint8(offset);

    if (byte === 0) {
      continue;
    }

    for (let bit = 0; bit < 8; bit += 1) {
      if ((byte & (1 << bit)) === 0 || known.bitKeys.has(bitKey(offset, bit))) {
        continue;
      }

      candidates.push({
        bit,
        category: range.id,
        confidence: range.confidence,
        currentValue: true,
        originalValue: true,
        dataType: "bit",
        editable: range.confidence === "high",
        hexOffset: toHex(offset),
        id: candidateId(range.id, offset, bit),
        label: `${range.label.replace(/s$/, "")} ${toHex(offset)}.${bit}`,
        nearbyLabels: nearbyLabels(known.fields, offset),
        offset,
      });

      if (candidates.length >= MAX_CANDIDATES_PER_RANGE) {
        return candidates;
      }
    }
  }

  return candidates;
}

function scanRawValues(dataView: DataView, known: KnownSaveMap): ExperimentalProgressCandidate[] {
  const candidates: ExperimentalProgressCandidate[] = [];
  const range = RAW_VALUE_RANGE;

  for (let offset = range.start; offset < Math.min(range.end, dataView.byteLength); offset += 1) {
    const value = dataView.getUint8(offset);

    if (value === 0 || known.byteOffsets.has(offset) || known.bitBytes.has(offset)) {
      continue;
    }

    candidates.push({
      category: range.id,
      confidence: range.confidence,
      currentValue: value,
      originalValue: value,
      dataType: "uint8",
      // Where single bits are locked, writing the whole byte would get around that.
      editable: BIT_RANGES.some((bits) => bits.confidence === "high" && offset >= bits.start && offset < bits.end),
      hexOffset: toHex(offset),
      id: candidateId(range.id, offset),
      label: `Raw Progress Value ${toHex(offset)}`,
      nearbyLabels: nearbyLabels(known.fields, offset),
      offset,
    });

    if (candidates.length >= MAX_CANDIDATES_PER_RANGE) {
      return candidates;
    }
  }

  return candidates;
}

function collectKnownSaveMap(items: Item[]): KnownSaveMap {
  const known: KnownSaveMap = {
    bitBytes: new Set(),
    bitKeys: new Set(),
    byteOffsets: new Set(),
    fields: [],
  };

  walkItems(items, (item) => {
    if (item.type === "bitflags") {
      const itemBitflags = item as ItemBitflags;
      itemBitflags.flags.forEach((flag) => {
        known.bitBytes.add(flag.offset);
        known.bitKeys.add(bitKey(flag.offset, flag.bit));
        known.fields.push({
          bit: flag.bit,
          label: flag.label,
          offset: flag.offset,
        });
      });
      return;
    }

    if (item.type !== "variable") {
      return;
    }

    const itemInt = item as ItemInt;

    if (itemInt.dataType === "bit") {
      known.bitBytes.add(itemInt.offset);
      known.bitKeys.add(bitKey(itemInt.offset, itemInt.bit ?? 0));
      known.fields.push({
        bit: itemInt.bit ?? 0,
        label: itemInt.name || itemInt.id || "Known bit",
        offset: itemInt.offset,
      });
      return;
    }

    const length = dataTypeToLength(itemInt.dataType);

    for (let offset = itemInt.offset; offset < itemInt.offset + length; offset += 1) {
      known.byteOffsets.add(offset);
    }

    known.fields.push({
      label: itemInt.name || itemInt.id || "Known value",
      offset: itemInt.offset,
    });
  });

  known.fields.sort((a, b) => a.offset - b.offset);

  return known;
}

function walkItems(items: Item[], callback: (item: Item) => void): void {
  items.forEach((item) => {
    if ("type" in item) {
      callback(item);
    }

    if ("items" in item && Array.isArray(item.items)) {
      walkItems(item.items as Item[], callback);
    }
  });
}

const NEARBY_LABEL_DISTANCE = 0x30;

/** First index in the offset-sorted `fields` whose offset is >= `offset`. */
function lowerBound(fields: KnownField[], offset: number): number {
  let low = 0;
  let high = fields.length;

  while (low < high) {
    const mid = (low + high) >>> 1;

    if (fields[mid].offset < offset) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  return low;
}

function nearbyLabels(fields: KnownField[], offset: number): string[] {
  // Only the window within NEARBY_LABEL_DISTANCE matters; fields are sorted.
  const start = lowerBound(fields, offset - NEARBY_LABEL_DISTANCE);
  const end = lowerBound(fields, offset + NEARBY_LABEL_DISTANCE + 1);

  return fields
    .slice(start, end)
    .map((field) => ({
      distance: Math.abs(field.offset - offset),
      label: field.bit === undefined ? field.label : `${field.label} (${toHex(field.offset)}.${field.bit})`,
    }))
    .filter((field) => field.distance <= NEARBY_LABEL_DISTANCE)
    .sort((a, b) => a.distance - b.distance || a.label.localeCompare(b.label))
    .map((field) => field.label)
    .filter((label, index, labels) => labels.indexOf(label) === index)
    .slice(0, 4);
}

function countNonZeroBytes(dataView: DataView, start: number, end: number): number {
  let count = 0;

  for (let offset = start; offset < Math.min(end, dataView.byteLength); offset += 1) {
    if (dataView.getUint8(offset) !== 0) {
      count += 1;
    }
  }

  return count;
}

function candidateId(category: ExperimentalProgressCategory, offset: number, bit?: number): string {
  return `experimental-${category}-${offset.toString(16)}${bit === undefined ? "" : `-${bit}`}`;
}

function bitKey(offset: number, bit: number): string {
  return `${offset}:${bit}`;
}

function toHex(value: number): string {
  return `0x${value.toString(16).padStart(6, "0")}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.floor(value || 0)));
}
