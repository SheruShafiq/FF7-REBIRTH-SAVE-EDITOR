import { dataTypeToLength } from "../../core/byteOps";
import type {
  ExperimentalProgressCandidate,
  ExperimentalProgressCategory,
  ExperimentalProgressConfidence,
  ExperimentalProgressReport,
} from "../../core/model";
import type { GameJson, Item, ItemBitflags, ItemInt } from "../../core/types";
import {
  ITEM_INDEX_SHIFT,
  ITEM_TABLE_BASE,
  ITEM_TYPE_SHIFT,
  MATERIA_DATA_INDEX_SHIFT,
  itemSlotOffset,
  materiaDataOffset,
  materiaDetailOffset,
} from "./saveLayout";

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

/**
 * Inventory rows the Gilgamesh reset clears. The captured patches were taken
 * from one save where the island rewards landed in generic item row 688
 * (Transmuter Chip: Genji Armaments) and materia row 182 (Gilgamesh). In other
 * saves those rows hold unrelated items, so a guarded patch is only applied
 * when its row still holds the expected reward.
 */
export interface GilgameshRewardGuard {
  expectedIndex: number;
  kind: "item" | "materia";
  label: string;
  slot: number;
}

interface GilgameshPatch {
  guard?: GilgameshRewardGuard;
  label: string;
  mask: number;
  offset: number;
  value: number;
}

export const GILGAMESH_REWARD_ITEM_GUARD: GilgameshRewardGuard = {
  expectedIndex: 0x4e3f,
  kind: "item",
  label: "Transmuter Chip: Genji Armaments",
  slot: 688,
};

export const GILGAMESH_REWARD_MATERIA_GUARD: GilgameshRewardGuard = {
  expectedIndex: 0x36c1,
  kind: "materia",
  label: "Gilgamesh materia",
  slot: 182,
};

function guarded(guard: GilgameshRewardGuard, patches: GilgameshPatch[]): GilgameshPatch[] {
  return patches.map((patch) => ({ ...patch, guard }));
}

/** True when the guarded inventory row still holds the expected reward. */
function rewardGuardMatches(dataView: DataView, guard: GilgameshRewardGuard): boolean {
  if (guard.kind === "item") {
    const row = itemSlotOffset(guard.slot);

    return row + 0x20 <= dataView.byteLength
      && dataView.getUint32(row + ITEM_INDEX_SHIFT, true) === guard.expectedIndex
      && dataView.getUint8(row + ITEM_TYPE_SHIFT) !== 0xff;
  }

  const detail = materiaDetailOffset(guard.slot);
  const data = materiaDataOffset(guard.slot);

  return data + 0x20 <= dataView.byteLength
    && dataView.getUint32(data + MATERIA_DATA_INDEX_SHIFT, true) === guard.expectedIndex
    && dataView.getUint32(detail + ITEM_INDEX_SHIFT, true) === guard.expectedIndex;
}

export interface GilgameshPatchChange {
  from: number;
  hexOffset: string;
  label: string;
  offset: number;
  to: number;
}

export interface GilgameshResetCandidatePatch {
  /** Present on reward-row patches that only apply when the row holds the expected reward. */
  guard?: GilgameshRewardGuard;
  hexOffset: string;
  label: string;
  mask: number;
  offset: number;
  value: number;
}

export interface GilgameshResetCandidateResult {
  alreadyTarget: number;
  changed: number;
  changes: GilgameshPatchChange[];
  /** Reward rows left untouched because they no longer hold the expected reward. */
  skippedRewardSlots?: GilgameshRewardGuard[];
  /** Patches not applied because their reward guard did not match. */
  skippedPatches?: number;
  total: number;
}

export type GilgameshIslandState = "retry" | "gauntlet";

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

const MAX_CANDIDATES_PER_RANGE = 48;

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
    group: "fightAvailability",
    id: "island-progress-byte",
    label: "Island progress byte",
    offset: 0x4fe54,
    mask: 0xff,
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

const gilgameshRebattlePatches: GilgameshPatch[] = [
  {
    offset: 0x32b24,
    mask: 0xff,
    value: 0x05,
    label: "Restore final Gilgamesh ready/retry phase marker",
  },
  // 0x3da8: set to 0x01 in the retry/lost state (save20), 0x00 after Gilgamesh beaten
  {
    offset: 0x0003da8,
    mask: 0x01,
    value: 0x01,
    label: "Set retry-encounter-active flag to retry state",
  },
  {
    offset: 0x449e4,
    mask: 0x20,
    value: 0x00,
    label: "Clear final Meridian Ocean completion bit: Fare Thee Well, Gilgamesh",
  },
  {
    offset: 0x449ee,
    mask: 0x14,
    value: 0x00,
    label: "Restore final Gilgamesh quest branch flag to retry state (bit2=quest done, bit4=post-Chadley)",
  },
  // 0x449af bit5: cleared by Chadley cutscene; 0 means 'area needs re-init', which re-spawns Chadley
  {
    offset: 0x449af,
    mask: 0x20,
    value: 0x20,
    label: "Restore Gilgamesh island area-initialized flag to prevent Chadley re-spawn",
  },
  // 0x449f6 bits 5+6: set by the Chadley cutscene, absent in both save20 and save21
  {
    offset: 0x449f6,
    mask: 0x60,
    value: 0x00,
    label: "Clear post-Chadley quest bits set during the Chadley cutscene",
  },
  {
    offset: 0x44a29,
    mask: 0x01,
    value: 0x00,
    label: "Restore final Gilgamesh quest unlock flag to retry state",
  },
  {
    offset: 0x44d7d,
    mask: 0x01,
    value: 0x00,
    label: "Restore final Gilgamesh event flag to retry state",
  },
  {
    offset: 0x44a41,
    mask: 0xe0,
    value: 0x00,
    label: "Clear Genji rewards unlock bits set on Gilgamesh defeat",
  },
  {
    offset: 0x44f21,
    mask: 0x80,
    value: 0x80,
    label: "Set final Gilgamesh encounter retry cue",
  },
  {
    offset: 0x44f22,
    mask: 0x08,
    value: 0x00,
    label: "Restore Gilgamesh Gardens retry marker",
  },
  {
    offset: 0x44f24,
    mask: 0x08,
    value: 0x08,
    label: "Keep Gilgamesh Gardens discovered for the final encounter",
  },
  {
    offset: 0x44fc2,
    mask: 0xff,
    value: 0x20,
    label: "Set Gilgamesh island encounter state to the supplied retry save value",
  },
  {
    offset: 0x44fdb,
    mask: 0x40,
    value: 0x00,
    label: "Restore final summon gauntlet handoff flag to retry state",
  },
  {
    offset: 0x44fdd,
    mask: 0x3c,
    value: 0x00,
    label: "Restore final Gilgamesh post-battle flags to retry state",
  },
  {
    offset: 0x44fe4,
    mask: 0x20,
    value: 0x00,
    label: "Restore final Gilgamesh event flag to retry state",
  },
  {
    offset: 0x458c2,
    mask: 0x10,
    value: 0x00,
    label: "Restore Eccentric Swordsman encounter intel to retry state",
  },
  {
    offset: 0x458c4,
    mask: 0x01,
    value: 0x00,
    label: "Restore Eccentric Swordsman encounter record to retry state",
  },
  {
    offset: 0x459a0,
    mask: 0x01,
    value: 0x01,
    label: "Restore paired Gilgamesh encounter record to retry state",
  },
  {
    offset: 0x459a2,
    mask: 0x10,
    value: 0x00,
    label: "Restore paired Gilgamesh encounter flag to retry state",
  },
  {
    offset: 0x46772,
    mask: 0x10,
    value: 0x00,
    label: "Restore post-Gilgamesh hidden battle flag to retry state",
  },
  {
    offset: 0x46776,
    mask: 0x04,
    value: 0x00,
    label: "Restore post-Gilgamesh hidden battle record to retry state",
  },
  {
    offset: 0x4677e,
    mask: 0x01,
    value: 0x00,
    label: "Restore post-Gilgamesh hidden battle record to retry state",
  },
  {
    offset: 0x46b20,
    mask: 0x01,
    value: 0x00,
    label: "Restore post-Gilgamesh hidden battle flag to retry state",
  },
  {
    offset: 0x46b22,
    mask: 0x10,
    value: 0x00,
    label: "Restore post-Gilgamesh hidden battle flag to retry state",
  },
  {
    offset: 0x47912,
    mask: 0x10,
    value: 0x00,
    label: "Restore post-Gilgamesh hidden battle flag to retry state",
  },
  {
    offset: 0x484c2,
    mask: 0x10,
    value: 0x00,
    label: "Restore post-Gilgamesh hidden battle flag to retry state",
  },
  {
    offset: 0x48a12,
    mask: 0x10,
    value: 0x00,
    label: "Restore post-Gilgamesh hidden battle flag to retry state",
  },
  {
    offset: 0x49a3c,
    mask: 0x02,
    value: 0x00,
    label: "Restore final Gilgamesh aftermath flag to retry state",
  },
  {
    offset: 0x4eec4,
    mask: 0x0f,
    value: 0x00,
    label: "Restore Gilgamesh island encounter counter to retry state",
  },
  {
    offset: 0x4fe54,
    mask: 0xff,
    value: 0x1e,
    label: "Restore Gilgamesh island progress byte to retry state",
  },
  {
    offset: 0xe3a80,
    mask: 0x01,
    value: 0x00,
    label: "Restore final Gilgamesh aftermath phase to retry state",
  },
  {
    offset: 0xe3f71,
    mask: 0xff,
    value: 0x00,
    label: "Clear Chadley island spawn trigger (set by game after Gilgamesh defeated, cleared after Chadley cutscene)",
  },
  // Gilgamesh completion reward records — set to 0xFF (empty) to allow rewards on next victory
  // Slot A = generic item row 688 (+0x2 type, +0x8 index, +0xc quantity, +0x10 order);
  // slot B = materia detail row 182; slot C = materia data row 182 (id + index).
  ...guarded(GILGAMESH_REWARD_ITEM_GUARD, [
    ...exactBytePatches(0x5506a, [0xff], "Reset Gilgamesh island completion reward slot A"),
    ...exactBytePatches(0x55070, [0xff, 0xff, 0xff, 0xff], "Reset Gilgamesh island completion reward slot A data"),
    ...exactBytePatches(0x55074, [0x00], "Reset Gilgamesh island completion reward slot A active flag"),
    ...exactBytePatches(0x55078, [0x00, 0x00], "Reset Gilgamesh island completion reward slot A extra"),
  ]),
  ...guarded(GILGAMESH_REWARD_MATERIA_GUARD, [
    ...exactBytePatches(0x6212a, [0xff], "Reset Gilgamesh island completion reward slot B"),
    ...exactBytePatches(0x62130, [0xff, 0xff, 0xff, 0xff], "Reset Gilgamesh island completion reward slot B data"),
    ...exactBytePatches(0x62134, [0x00], "Reset Gilgamesh island completion reward slot B active flag"),
    ...exactBytePatches(0x62138, [0x00, 0x00], "Reset Gilgamesh island completion reward slot B extra"),
    ...exactBytePatches(0xc1128, [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], "Reset Gilgamesh island completion reward slot C"),
  ]),
  // Post-battle actor state bytes — zero throughout entire pre-victory journey, set only on Gilgamesh defeat
  ...exactBytePatches(0x10e308, [0x00, 0x00, 0x00, 0x00], "Reset Gilgamesh post-battle actor state"),
  {
    offset: 0x13c55c4,
    mask: 0x01,
    value: 0x00,
    label: "Restore Gilgamesh island local event bitfield to retry state",
  },
  {
    offset: 0x13c55c6,
    mask: 0x32,
    value: 0x00,
    label: "Restore Gilgamesh island local event bitfield to retry state",
  },
  {
    offset: 0x13c55c7,
    mask: 0x05,
    value: 0x00,
    label: "Restore Gilgamesh island local event bitfield to retry state",
  },
  {
    offset: 0x13c55c8,
    mask: 0xe0,
    value: 0x00,
    label: "Restore Gilgamesh island local event bitfield to retry state",
  },
  {
    offset: 0x13c55c9,
    mask: 0x08,
    value: 0x00,
    label: "Restore Gilgamesh island local event bitfield to retry state",
  },
  {
    offset: 0x13c55ca,
    mask: 0xa1,
    value: 0x00,
    label: "Restore Gilgamesh island local event bitfield to retry state",
  },
  {
    offset: 0x13c55cb,
    mask: 0x01,
    value: 0x00,
    label: "Restore Gilgamesh island local event bitfield to retry state",
  },
  {
    offset: 0x13c579c,
    mask: 0x42,
    value: 0x00,
    label: "Restore Gilgamesh island local aftermath bitfield to retry state",
  },
  ...exactBytePatches(0xe1f84, [0x2b, 0x0d, 0x61, 0x42, 0x01], "Restore active Gilgamesh retry encounter trigger"),
  ...exactBytePatches(0xe3e78, [0xdf, 0xf4], "Restore Gilgamesh retry island scene state id"),
  ...exactBytePatches(0xe3e88, [0xdd, 0xf4], "Restore Gilgamesh retry island scene state id"),
  ...exactBytePatches(0xe3ea0, [0xde, 0xf4], "Restore Gilgamesh retry island scene state id"),
  // World object active-state (0x00 = active/boss-present, 0x01 = disabled/post-victory) and scene-ID pairs
  // Each set: [active-state byte] → [scene-ID pair 0x33 0x86 = retry, 0x73 0xA5 = beaten]
  ...exactBytePatches(0x627d53, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627d69, [0x33, 0x86], "Restore Gilgamesh island world object scene id"),
  ...exactBytePatches(0x627d93, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627da9, [0x33, 0x86], "Restore Gilgamesh island world object scene id"),
  ...exactBytePatches(0x627dd3, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627de9, [0x33, 0x86], "Restore Gilgamesh island world object scene id"),
  ...exactBytePatches(0x627e13, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627e29, [0x33, 0x86], "Restore Gilgamesh island world object scene id"),
  ...exactBytePatches(0x627e53, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627e69, [0x33, 0x86], "Restore Gilgamesh island world object scene id"),
  ...exactBytePatches(0x627e93, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627ea9, [0x33, 0x86], "Restore Gilgamesh island world object scene id"),
  ...exactBytePatches(0x628d34, [0xcb, 0xff, 0x9f, 0x41, 0x10], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d40, [0x00, 0x92, 0x79], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d44, [0xa0, 0xfe], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d48, [0x00], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d4a, [0x83], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d58, [0x10], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d78, [0x10], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x636863, [0x01, 0x2b, 0x0d, 0x61, 0x42], "Restore duplicated active Gilgamesh retry encounter trigger"),
  // ── Island actor-data table (0x629xxx / 0x62axxx) ─────────────────────────
  // 4-byte records at 0x10-stride in the world actor table that changed when
  // Gilgamesh was beaten (save20→save21). Most are "consistent" — identical
  // across save14, save19, and save20 (the entire pre-beat arc) — confirming
  // they are island-specific state entries (including Chadley's spawn record)
  // rather than volatile player-position floats.  Target: save20 values.
  ...exactBytePatches(0x629dc4, [0x7f, 0x74, 0x8a, 0x19], "Restore island actor data block 0x629dc4"),
  ...exactBytePatches(0x629dd4, [0x12, 0x95, 0xda, 0x06], "Restore island actor data block 0x629dd4"),
  ...exactBytePatches(0x629de4, [0xef, 0xb8, 0x1a, 0x13], "Restore island actor data block 0x629de4"),
  ...exactBytePatches(0x629df4, [0x01, 0x20, 0xb7, 0x08], "Restore island actor data block 0x629df4"),
  ...exactBytePatches(0x629e04, [0xdd, 0x1c, 0xe3, 0x12], "Restore island actor data block 0x629e04"),
  ...exactBytePatches(0x629e14, [0x58, 0x74, 0x32, 0x1f], "Restore island actor data block 0x629e14"),
  ...exactBytePatches(0x629e44, [0x39, 0xc9], "Restore island actor data block 0x629e44"),
  { offset: 0x629e47, mask: 0xff, value: 0x11, label: "Restore island actor data block 0x629e47" },
  ...exactBytePatches(0x629eb4, [0x34, 0x53, 0x64, 0x28], "Restore island actor data block 0x629eb4"),
  ...exactBytePatches(0x629ec4, [0x4e, 0x20, 0xa2, 0x17], "Restore island actor data block 0x629ec4"),
  ...exactBytePatches(0x629ef4, [0x6a, 0x45, 0x33, 0x2c], "Restore island actor data block 0x629ef4"),
  ...exactBytePatches(0x629f04, [0xf6, 0x0e, 0x0f, 0x2d], "Restore island actor data block 0x629f04"),
  ...exactBytePatches(0x629f34, [0x7e, 0x27, 0x7e, 0x29], "Restore island actor data block 0x629f34"),
  ...exactBytePatches(0x629f44, [0x1d, 0xc7, 0xf3, 0x19], "Restore island actor data block 0x629f44"),
  ...exactBytePatches(0x629f74, [0x99, 0x82, 0x94, 0x39], "Restore island actor data block 0x629f74"),
  ...exactBytePatches(0x629f84, [0xf1, 0x8e, 0x63, 0x38], "Restore island actor data block 0x629f84"),
  ...exactBytePatches(0x629fb4, [0x73, 0x3b, 0xf9, 0x39], "Restore island actor data block 0x629fb4"),
  ...exactBytePatches(0x629fc4, [0x5e, 0x67, 0xbf, 0x31], "Restore island actor data block 0x629fc4"),
  ...exactBytePatches(0x629ff4, [0x1a, 0x56, 0x30, 0x16], "Restore island actor data block 0x629ff4"),
  ...exactBytePatches(0x62a004, [0x0f, 0xad, 0xac, 0x23], "Restore island actor data block 0x62a004"),
  ...exactBytePatches(0x62a064, [0x50, 0x8c, 0x06, 0x26], "Restore island actor data block 0x62a064"),
  ...exactBytePatches(0x62a084, [0xa5, 0xd6, 0xa1, 0x0f], "Restore island actor data block 0x62a084"),
  ...exactBytePatches(0x62a094, [0x9c, 0x23, 0x3b, 0x13], "Restore island actor data block 0x62a094"),
  ...exactBytePatches(0x62a0a4, [0x39, 0x34, 0x1e, 0x38], "Restore island actor data block 0x62a0a4"),
  ...exactBytePatches(0x62a0b4, [0xff, 0x1e, 0x46, 0x25], "Restore island actor data block 0x62a0b4"),
  ...exactBytePatches(0x62a0e4, [0x64, 0x23, 0x42, 0x2e], "Restore island actor data block 0x62a0e4"),
  ...exactBytePatches(0x62a134, [0x75, 0xad, 0x25, 0x34], "Restore island actor data block 0x62a134"),
  ...exactBytePatches(0x62a144, [0xb8, 0x34, 0x20, 0x3b], "Restore island actor data block 0x62a144"),
  ...exactBytePatches(0x62a154, [0xe0, 0x95, 0x0b, 0x39], "Restore island actor data block 0x62a154"),
  ...exactBytePatches(0x62a164, [0xa5, 0xeb, 0x6b, 0x18], "Restore island actor data block 0x62a164"),
  ...exactBytePatches(0x62a174, [0x9d, 0xd7, 0xd3, 0x0b], "Restore island actor data block 0x62a174"),
  ...exactBytePatches(0x62a184, [0xa3, 0xee, 0xc6, 0x00], "Restore island actor data block 0x62a184"),
  ...exactBytePatches(0x62a254, [0x8b, 0xb6, 0x09, 0x2a], "Restore island actor data block 0x62a254"),
];

function exactBytePatches(offset: number, values: readonly number[], label: string): GilgameshPatch[] {
  return values.map((value, index) => ({
    label,
    mask: 0xff,
    offset: offset + index,
    value,
  }));
}

export const gilgameshResetCandidatePatches: GilgameshResetCandidatePatch[] = gilgameshRebattlePatches.map((patch) => ({
  ...patch,
  hexOffset: toHex(patch.offset),
}));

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

export function scanExperimentalProgress(gameJson: GameJson, dataView: DataView): ExperimentalProgressReport {
  const known = getKnownSaveMap(gameJson.items);
  const candidates = [
    ...scanUnknownBits(dataView, known),
    ...scanRawValues(dataView, known),
  ];
  const ranges = [...BIT_RANGES, RAW_VALUE_RANGE].map((range) => ({
    candidateCount: candidates.filter((candidate) => candidate.category === range.id).length,
    id: range.id,
    label: range.label,
    nonZeroBytes: countNonZeroBytes(dataView, range.start, range.end),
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

// ─────────────────────────────────────────────────────────────────────────────
// Gauntlet-start patches (save14 state: island just appeared, no battles done)
// Derived from s14 vs s20 diff across all island-specific regions.
// Applied to s26 to bring the island back to its freshest possible state.
// ─────────────────────────────────────────────────────────────────────────────
const gilgameshGauntletPatches: GilgameshPatch[] = [
  // ── Core quest / phase flags (save14 values) ─────────────────────────────
  { offset: 0x32b24, mask: 0xff, value: 0x00, label: "Clear Gilgamesh phase marker (gauntlet: not started)" },
  { offset: 0x0003da8, mask: 0x01, value: 0x00, label: "Clear retry-encounter-active flag (gauntlet)" },
  { offset: 0x449e3, mask: 0x0f, value: 0x00, label: "Clear Gilgamesh island quest progress bits (gauntlet)" },
  { offset: 0x449e4, mask: 0x20, value: 0x00, label: "Clear final Meridian Ocean completion bit (gauntlet)" },
  { offset: 0x449ee, mask: 0x14, value: 0x00, label: "Restore final Gilgamesh quest branch flag (gauntlet)" },
  { offset: 0x449af, mask: 0x20, value: 0x20, label: "Restore Gilgamesh island area-initialized flag (gauntlet)" },
  { offset: 0x449f6, mask: 0x60, value: 0x00, label: "Clear post-Chadley quest bits (gauntlet)" },
  { offset: 0x44a29, mask: 0x01, value: 0x00, label: "Clear final Gilgamesh quest unlock flag (gauntlet)" },
  { offset: 0x44d7d, mask: 0x01, value: 0x00, label: "Clear final Gilgamesh event flag (gauntlet)" },
  { offset: 0x44a41, mask: 0xe0, value: 0x00, label: "Clear Genji rewards unlock bits (gauntlet)" },
  // Additional gauntlet-only flags (bits set during protorelic battles, absent in save14)
  { offset: 0x44abb, mask: 0x04, value: 0x00, label: "Clear Gilgamesh island activation bit (gauntlet)" },
  { offset: 0x44fa3, mask: 0x01, value: 0x00, label: "Clear Gilgamesh island trigger bit (gauntlet)" },
  { offset: 0x44fae, mask: 0x80, value: 0x00, label: "Clear Gilgamesh island state bit 7 (gauntlet)" },
  { offset: 0x44faf, mask: 0x03, value: 0x00, label: "Clear Gilgamesh island state bits 0-1 (gauntlet)" },
  // Encounter cues — all absent in save14
  { offset: 0x44f21, mask: 0x80, value: 0x00, label: "Clear final Gilgamesh encounter retry cue (gauntlet)" },
  { offset: 0x44f22, mask: 0x08, value: 0x00, label: "Clear Gilgamesh Gardens retry marker (gauntlet)" },
  { offset: 0x44f24, mask: 0x08, value: 0x00, label: "Clear Gilgamesh Gardens discovery flag (gauntlet)" },
  { offset: 0x44fc2, mask: 0xff, value: 0x04, label: "Set Gilgamesh island encounter state to initial (gauntlet)" },
  { offset: 0x44fda, mask: 0xc0, value: 0x00, label: "Clear Gilgamesh island post-battle flags hi bits (gauntlet)" },
  { offset: 0x44fdb, mask: 0xff, value: 0x00, label: "Clear summon gauntlet handoff flags (gauntlet)" },
  { offset: 0x44fdc, mask: 0x07, value: 0x00, label: "Clear Gilgamesh island progress bits 0-2 (gauntlet)" },
  { offset: 0x44fdd, mask: 0x3c, value: 0x00, label: "Clear final Gilgamesh post-battle flags (gauntlet)" },
  { offset: 0x44fe4, mask: 0x20, value: 0x00, label: "Clear final Gilgamesh event flag (gauntlet)" },
  // ── Combat encounter records (same as retry) ─────────────────────────────
  { offset: 0x458c2, mask: 0x10, value: 0x00, label: "Clear Eccentric Swordsman encounter intel (gauntlet)" },
  { offset: 0x458c4, mask: 0x01, value: 0x00, label: "Clear Eccentric Swordsman encounter record (gauntlet)" },
  { offset: 0x459a0, mask: 0x01, value: 0x01, label: "Restore paired Gilgamesh encounter record (gauntlet)" },
  { offset: 0x459a2, mask: 0x10, value: 0x00, label: "Clear paired Gilgamesh encounter flag (gauntlet)" },
  { offset: 0x46772, mask: 0x10, value: 0x00, label: "Clear post-Gilgamesh hidden battle flag (gauntlet)" },
  { offset: 0x46776, mask: 0x04, value: 0x00, label: "Clear post-Gilgamesh hidden battle record (gauntlet)" },
  { offset: 0x4677e, mask: 0x01, value: 0x00, label: "Clear post-Gilgamesh hidden battle record (gauntlet)" },
  { offset: 0x46b20, mask: 0x01, value: 0x00, label: "Clear post-Gilgamesh hidden battle flag (gauntlet)" },
  { offset: 0x46b22, mask: 0x10, value: 0x00, label: "Clear post-Gilgamesh hidden battle flag (gauntlet)" },
  { offset: 0x47912, mask: 0x10, value: 0x00, label: "Clear post-Gilgamesh hidden battle flag (gauntlet)" },
  { offset: 0x484c2, mask: 0x10, value: 0x00, label: "Clear post-Gilgamesh hidden battle flag (gauntlet)" },
  { offset: 0x48a12, mask: 0x10, value: 0x00, label: "Clear post-Gilgamesh hidden battle flag (gauntlet)" },
  { offset: 0x49a3c, mask: 0x02, value: 0x00, label: "Clear final Gilgamesh aftermath flag (gauntlet)" },
  { offset: 0x4eec4, mask: 0x0f, value: 0x01, label: "Restore Gilgamesh island encounter counter to initial value (gauntlet)" },
  { offset: 0x4fe54, mask: 0xff, value: 0x00, label: "Clear Gilgamesh island progress byte (gauntlet)" },
  { offset: 0xe3a80, mask: 0x01, value: 0x00, label: "Clear final Gilgamesh aftermath phase (gauntlet)" },
  { offset: 0xe3f71, mask: 0xff, value: 0x00, label: "Clear Chadley island spawn trigger (gauntlet)" },
  // ── Encounter trigger data (zeroed — no active encounter at gauntlet start) ─
  ...exactBytePatches(0xe1f84, [0x00, 0x00, 0x00, 0x00, 0x00], "Clear active encounter trigger (gauntlet)"),
  ...exactBytePatches(0xe3e78, [0xfe, 0xdc], "Restore island scene state id to pre-fight value (gauntlet)"),
  ...exactBytePatches(0xe3e88, [0xfd, 0xdc], "Restore island scene state id to pre-fight value (gauntlet)"),
  ...exactBytePatches(0xe3ea0, [0x1b, 0xd6], "Restore island scene state id to pre-fight value (gauntlet)"),
  // ── Completion reward slots (same as retry — reset to empty) ─────────────
  ...guarded(GILGAMESH_REWARD_ITEM_GUARD, [
    ...exactBytePatches(0x5506a, [0xff], "Reset Gilgamesh island completion reward slot A (gauntlet)"),
    ...exactBytePatches(0x55070, [0xff, 0xff, 0xff, 0xff], "Reset completion reward slot A data (gauntlet)"),
    ...exactBytePatches(0x55074, [0x00], "Reset completion reward slot A active flag (gauntlet)"),
    ...exactBytePatches(0x55078, [0x00, 0x00], "Reset completion reward slot A extra (gauntlet)"),
  ]),
  ...guarded(GILGAMESH_REWARD_MATERIA_GUARD, [
    ...exactBytePatches(0x6212a, [0xff], "Reset completion reward slot B (gauntlet)"),
    ...exactBytePatches(0x62130, [0xff, 0xff, 0xff, 0xff], "Reset completion reward slot B data (gauntlet)"),
    ...exactBytePatches(0x62134, [0x00], "Reset completion reward slot B active flag (gauntlet)"),
    ...exactBytePatches(0x62138, [0x00, 0x00], "Reset completion reward slot B extra (gauntlet)"),
    ...exactBytePatches(0xc1128, [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], "Reset completion reward slot C (gauntlet)"),
  ]),
  // ── Post-battle actor state ───────────────────────────────────────────────
  ...exactBytePatches(0x10e308, [0x00, 0x00, 0x00, 0x00], "Reset Gilgamesh post-battle actor state (gauntlet)"),
  // ── Local event bitfields (same as retry) ────────────────────────────────
  { offset: 0x13c55c4, mask: 0x01, value: 0x00, label: "Clear Gilgamesh island local event bitfield (gauntlet)" },
  { offset: 0x13c55c6, mask: 0x32, value: 0x00, label: "Clear Gilgamesh island local event bitfield (gauntlet)" },
  { offset: 0x13c55c7, mask: 0x05, value: 0x00, label: "Clear Gilgamesh island local event bitfield (gauntlet)" },
  { offset: 0x13c55c8, mask: 0xe0, value: 0x00, label: "Clear Gilgamesh island local event bitfield (gauntlet)" },
  { offset: 0x13c55c9, mask: 0x08, value: 0x00, label: "Clear Gilgamesh island local event bitfield (gauntlet)" },
  { offset: 0x13c55ca, mask: 0xa1, value: 0x00, label: "Clear Gilgamesh island local event bitfield (gauntlet)" },
  { offset: 0x13c55cb, mask: 0x01, value: 0x00, label: "Clear Gilgamesh island local event bitfield (gauntlet)" },
  { offset: 0x13c579c, mask: 0x42, value: 0x00, label: "Clear Gilgamesh island local aftermath bitfield (gauntlet)" },
  // ── Duplicate encounter trigger (zeroed for gauntlet) ────────────────────
  ...exactBytePatches(0x636863, [0x00, 0x00, 0x00, 0x00, 0x00], "Clear duplicated active encounter trigger (gauntlet)"),
  // ── World objects (inactive/undiscovered in save14) ──────────────────────
  ...exactBytePatches(0x627d53, [0x01], "Set world object to inactive/undiscovered state (gauntlet)"),
  ...exactBytePatches(0x627d69, [0x33, 0x86], "Restore world object scene id (gauntlet)"),
  ...exactBytePatches(0x627d93, [0x01], "Set world object to inactive state (gauntlet)"),
  ...exactBytePatches(0x627da9, [0x33, 0x86], "Restore world object scene id (gauntlet)"),
  ...exactBytePatches(0x627dd3, [0x01], "Set world object to inactive state (gauntlet)"),
  ...exactBytePatches(0x627de9, [0x33, 0x86], "Restore world object scene id (gauntlet)"),
  ...exactBytePatches(0x627e13, [0x01], "Set world object to inactive state (gauntlet)"),
  ...exactBytePatches(0x627e29, [0x33, 0x86], "Restore world object scene id (gauntlet)"),
  ...exactBytePatches(0x627e53, [0x01], "Set world object to inactive state (gauntlet)"),
  ...exactBytePatches(0x627e69, [0x33, 0x86], "Restore world object scene id (gauntlet)"),
  ...exactBytePatches(0x627e93, [0x01], "Set world object to inactive state (gauntlet)"),
  ...exactBytePatches(0x627ea9, [0x33, 0x86], "Restore world object scene id (gauntlet)"),
  // ── Shrine actor state (save14 values) ───────────────────────────────────
  ...exactBytePatches(0x628d34, [0xce, 0xff, 0x9f, 0x41, 0x10], "Restore shrine actor state byte 0 (gauntlet)"),
  ...exactBytePatches(0x628d40, [0x00, 0x92, 0x79], "Restore shrine actor state (gauntlet)"),
  ...exactBytePatches(0x628d44, [0xa0, 0xfe], "Restore shrine actor state (gauntlet)"),
  ...exactBytePatches(0x628d48, [0x00], "Restore shrine actor state (gauntlet)"),
  ...exactBytePatches(0x628d4a, [0x83], "Restore shrine actor state (gauntlet)"),
  ...exactBytePatches(0x628d50, [0x04], "Restore shrine activation counter to save14 state (gauntlet)"),
  ...exactBytePatches(0x628d54, [0x00], "Clear shrine actor state flag (gauntlet)"),
  ...exactBytePatches(0x628d56, [0x00, 0x00], "Clear shrine actor state flags (gauntlet)"),
  ...exactBytePatches(0x628d58, [0x17], "Restore shrine actor state byte to save14 value (gauntlet)"),
  ...exactBytePatches(0x628d60, [0x44, 0xb2, 0x71], "Restore shrine actor slot 1 data (gauntlet)"),
  ...exactBytePatches(0x628d64, [0x7c, 0x14], "Restore shrine actor slot 1 data (gauntlet)"),
  ...exactBytePatches(0x628d68, [0xe8, 0x4d, 0x80], "Restore shrine actor slot 2 data (gauntlet)"),
  ...exactBytePatches(0x628d70, [0x00], "Clear shrine actor slot 2 count (gauntlet)"),
  ...exactBytePatches(0x628d74, [0x00], "Clear shrine actor state flag (gauntlet)"),
  ...exactBytePatches(0x628d76, [0x00, 0x00], "Clear shrine actor state flags (gauntlet)"),
  ...exactBytePatches(0x628d78, [0x00], "Clear shrine actor state byte (gauntlet)"),
  ...exactBytePatches(0x628d80, [0x00, 0x00, 0x00], "Clear shrine actor slot 3 data (gauntlet)"),
  ...exactBytePatches(0x628d83, [0x00], "Clear shrine actor slot 3 data (gauntlet)"),
  ...exactBytePatches(0x628d84, [0x00, 0x00], "Clear shrine actor slot 3 data (gauntlet)"),
  ...exactBytePatches(0x628d86, [0x00, 0x00], "Clear shrine actor slot 4 data (gauntlet)"),
  ...exactBytePatches(0x628d88, [0x00, 0x00, 0x00, 0x00], "Clear shrine actor slot 4-5 data (gauntlet)"),
  // ── Island actor-data table (save14 values) ───────────────────────────────
  // Blocks marked (s14=s20) are unchanged from protorelic battles — using same values as retry.
  // Blocks marked (gauntlet) differ between save14 and save20 (changed during 3 protorelic fights).
  ...exactBytePatches(0x629dc4, [0x7d, 0x1c, 0x90, 0x19], "Restore island actor block 0x629dc4 (gauntlet)"),
  ...exactBytePatches(0x629dd4, [0x12, 0x95, 0xda, 0x06], "Restore island actor block 0x629dd4 (s14=s20)"),
  ...exactBytePatches(0x629de4, [0xef, 0xb8, 0x1a, 0x13], "Restore island actor block 0x629de4 (s14=s20)"),
  ...exactBytePatches(0x629df4, [0x01, 0x20, 0xb7, 0x08], "Restore island actor block 0x629df4 (s14=s20)"),
  ...exactBytePatches(0x629e04, [0xdd, 0x1c, 0xe3, 0x12], "Restore island actor block 0x629e04 (s14=s20)"),
  ...exactBytePatches(0x629e14, [0x58, 0x74, 0x32, 0x1f], "Restore island actor block 0x629e14 (s14=s20)"),
  ...exactBytePatches(0x629e24, [0x83, 0xa2, 0x1e, 0x0c], "Restore island actor block 0x629e24 (gauntlet only)"),
  ...exactBytePatches(0x629e44, [0xf8, 0xe5, 0x52, 0x17], "Restore island actor block 0x629e44 (gauntlet)"),
  ...exactBytePatches(0x629e84, [0x7c, 0xbb, 0xcf, 0x2c], "Restore island actor block 0x629e84 (gauntlet only)"),
  ...exactBytePatches(0x629e94, [0x3d, 0x56, 0x5a, 0x08], "Restore island actor block 0x629e94 (gauntlet only)"),
  ...exactBytePatches(0x629eb4, [0x85, 0x2e, 0x69, 0x3b], "Restore island actor block 0x629eb4 (gauntlet)"),
  ...exactBytePatches(0x629ec4, [0x4e, 0x20, 0xa2, 0x17], "Restore island actor block 0x629ec4 (s14=s20)"),
  ...exactBytePatches(0x629ed4, [0xe1, 0x41, 0x8b, 0x15], "Restore island actor block 0x629ed4 (gauntlet only)"),
  ...exactBytePatches(0x629ef4, [0x41, 0xe5, 0xd6, 0x01], "Restore island actor block 0x629ef4 (gauntlet)"),
  ...exactBytePatches(0x629f04, [0xf6, 0x0e, 0x0f, 0x2d], "Restore island actor block 0x629f04 (s14=s20)"),
  ...exactBytePatches(0x629f14, [0xd4, 0xfa, 0xc0, 0x2b], "Restore island actor block 0x629f14 (gauntlet only)"),
  ...exactBytePatches(0x629f34, [0x88, 0x6e, 0x8f, 0x07], "Restore island actor block 0x629f34 (gauntlet)"),
  ...exactBytePatches(0x629f44, [0x1d, 0xc7, 0xf3, 0x19], "Restore island actor block 0x629f44 (s14=s20)"),
  ...exactBytePatches(0x629f54, [0xf5, 0x63, 0x57, 0x1a], "Restore island actor block 0x629f54 (gauntlet only)"),
  ...exactBytePatches(0x629f74, [0xd8, 0x4e, 0x50, 0x32], "Restore island actor block 0x629f74 (gauntlet)"),
  ...exactBytePatches(0x629f84, [0xf1, 0x8e, 0x63, 0x38], "Restore island actor block 0x629f84 (s14=s20)"),
  ...exactBytePatches(0x629f94, [0xd1, 0x89, 0x87, 0x2c], "Restore island actor block 0x629f94 (gauntlet only)"),
  ...exactBytePatches(0x629fb4, [0x25, 0x66, 0x65, 0x38], "Restore island actor block 0x629fb4 (gauntlet)"),
  ...exactBytePatches(0x629fc4, [0x5e, 0x67, 0xbf, 0x31], "Restore island actor block 0x629fc4 (s14=s20)"),
  ...exactBytePatches(0x629fd4, [0xa9, 0x31, 0x9b, 0x38], "Restore island actor block 0x629fd4 (gauntlet only)"),
  ...exactBytePatches(0x629ff4, [0x1d, 0x12, 0xf7, 0x15], "Restore island actor block 0x629ff4 (gauntlet)"),
  ...exactBytePatches(0x62a004, [0x0f, 0xad, 0xac, 0x23], "Restore island actor block 0x62a004 (s14=s20)"),
  ...exactBytePatches(0x62a014, [0xf7, 0xbf, 0xde, 0x12], "Restore island actor block 0x62a014 (gauntlet only)"),
  ...exactBytePatches(0x62a044, [0x0d, 0x2f, 0xe8, 0x3a], "Restore island actor block 0x62a044 (gauntlet only)"),
  ...exactBytePatches(0x62a064, [0x80, 0x2f, 0x6a, 0x08], "Restore island actor block 0x62a064 (gauntlet)"),
  ...exactBytePatches(0x62a074, [0x30, 0xe6, 0x5d, 0x29], "Restore island actor block 0x62a074 (gauntlet only)"),
  ...exactBytePatches(0x62a084, [0xe3, 0x6e, 0xac, 0x15], "Restore island actor block 0x62a084 (gauntlet)"),
  ...exactBytePatches(0x62a094, [0x9c, 0x23, 0x3b, 0x13], "Restore island actor block 0x62a094 (s14=s20)"),
  ...exactBytePatches(0x62a0a4, [0x39, 0x34, 0x1e, 0x38], "Restore island actor block 0x62a0a4 (s14=s20)"),
  ...exactBytePatches(0x62a0b4, [0xff, 0x1e, 0x46, 0x25], "Restore island actor block 0x62a0b4 (s14=s20)"),
  { offset: 0x62a0c4, mask: 0xff, value: 0xf3, label: "Restore island actor block 0x62a0c4 byte 0 (gauntlet)" },
  { offset: 0x62a0c6, mask: 0xff, value: 0x5e, label: "Restore island actor block 0x62a0c4 byte 2 (gauntlet)" },
  { offset: 0x62a0c7, mask: 0xff, value: 0x2a, label: "Restore island actor block 0x62a0c4 byte 3 (gauntlet)" },
  ...exactBytePatches(0x62a0d4, [0x24, 0xd7, 0x13, 0x1a], "Restore island actor block 0x62a0d4 (gauntlet only)"),
  ...exactBytePatches(0x62a0e4, [0x64, 0x23, 0x42, 0x2e], "Restore island actor block 0x62a0e4 (s14=s20)"),
  ...exactBytePatches(0x62a124, [0x38, 0x61, 0xca, 0x17], "Restore island actor block 0x62a124 (gauntlet only)"),
  ...exactBytePatches(0x62a134, [0x3c, 0xb3, 0xe2, 0x20], "Restore island actor block 0x62a134 (gauntlet; s14=s26)"),
  ...exactBytePatches(0x62a144, [0xb8, 0x34, 0x20, 0x3b], "Restore island actor block 0x62a144 (s14=s20)"),
  ...exactBytePatches(0x62a154, [0x9d, 0xb1, 0xb6, 0x2a], "Restore island actor block 0x62a154 (gauntlet; s14=s26)"),
  ...exactBytePatches(0x62a164, [0xa5, 0xeb, 0x6b, 0x18], "Restore island actor block 0x62a164 (s14=s20)"),
  ...exactBytePatches(0x62a174, [0xb1, 0x37, 0xae, 0x19], "Restore island actor block 0x62a174 (gauntlet)"),
  ...exactBytePatches(0x62a184, [0x28, 0xe4, 0xed, 0x0c], "Restore island actor block 0x62a184 (gauntlet)"),
  ...exactBytePatches(0x62a254, [0xa0, 0xf2, 0x5e, 0x35], "Restore island actor block 0x62a254 (gauntlet)"),
];

export function applyGilgameshResetCandidate(dataView: DataView, state: GilgameshIslandState = "retry"): GilgameshResetCandidateResult {
  const patches = state === "gauntlet" ? gilgameshGauntletPatches : gilgameshRebattlePatches;
  const changes: GilgameshPatchChange[] = [];
  let alreadyTarget = 0;
  let skippedPatches = 0;

  // Validate the whole surface and evaluate every reward guard before the
  // first write, so guards see the original rows and a refusal changes nothing.
  const outOfRange = patches.find((patch) => patch.offset < 0 || patch.offset >= dataView.byteLength);

  if (outOfRange) {
    throw new RangeError(`Gilgamesh reset patch ${toHex(outOfRange.offset)} is outside the loaded save, so nothing was changed.`);
  }

  const guards = [...new Set(patches.map((patch) => patch.guard).filter((guard): guard is GilgameshRewardGuard => Boolean(guard)))];
  const failedGuards = new Set(guards.filter((guard) => !rewardGuardMatches(dataView, guard)));

  for (const patch of patches) {
    if (patch.guard && failedGuards.has(patch.guard)) {
      skippedPatches += 1;
      continue;
    }

    const current = dataView.getUint8(patch.offset);
    const next = (current & ~patch.mask) | (patch.value & patch.mask);

    if (current === next) {
      alreadyTarget += 1;
      continue;
    }

    dataView.setUint8(patch.offset, next);
    changes.push({
      from: current,
      hexOffset: toHex(patch.offset),
      label: patch.label,
      offset: patch.offset,
      to: next,
    });
  }

  return {
    alreadyTarget,
    changed: changes.length,
    changes,
    skippedPatches,
    skippedRewardSlots: [...failedGuards],
    total: patches.length,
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

function scanUnknownBits(dataView: DataView, known: KnownSaveMap): ExperimentalProgressCandidate[] {
  return BIT_RANGES.flatMap((range) => {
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
  });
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
      dataType: "uint8",
      editable: true,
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
