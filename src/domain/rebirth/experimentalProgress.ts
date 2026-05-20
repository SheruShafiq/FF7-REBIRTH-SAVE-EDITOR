import { dataTypeToLength } from "../../core/byteOps";
import type {
  ExperimentalProgressCandidate,
  ExperimentalProgressCategory,
  ExperimentalProgressConfidence,
  ExperimentalProgressReport,
} from "../../core/model";
import type { GameJson, Item, ItemBitflags, ItemInt } from "../../core/types";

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
  fields: KnownField[];
}

interface GilgameshPatch {
  label: string;
  mask: number;
  offset: number;
  value: number;
}

export interface GilgameshPatchChange {
  from: number;
  hexOffset: string;
  label: string;
  offset: number;
  to: number;
}

export interface GilgameshResetCandidatePatch {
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
  total: number;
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

const gilgameshRebattlePatches: GilgameshPatch[] = [
  {
    offset: 0x32b24,
    mask: 0xff,
    value: 0x05,
    label: "Restore final Gilgamesh ready/retry phase marker",
  },
  {
    offset: 0x449e4,
    mask: 0x20,
    value: 0x00,
    label: "Clear final Meridian Ocean completion bit: Fare Thee Well, Gilgamesh",
  },
  {
    offset: 0x449ee,
    mask: 0x04,
    value: 0x00,
    label: "Restore final Gilgamesh quest branch flag to retry state",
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
    offset: 0xe3a80,
    mask: 0x01,
    value: 0x00,
    label: "Restore final Gilgamesh aftermath phase to retry state",
  },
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
  ...exactBytePatches(0x10e2e8, [0x35, 0x00, 0xa0], "Restore Gilgamesh retry local actor transform"),
  ...exactBytePatches(
    0x10e2f4,
    [0x66, 0xa0, 0x7b, 0xc2, 0xab, 0xb9, 0xa7, 0x35],
    "Restore Gilgamesh retry local actor transform",
  ),
  ...exactBytePatches(
    0x10e300,
    [
      0x8d, 0x9d, 0x84, 0x42, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x5c, 0x72, 0xb9, 0x41,
      0x44, 0xd3, 0xbf, 0x35,
    ],
    "Restore Gilgamesh retry local actor transform",
  ),
  ...exactBytePatches(0x10e318, [0x09, 0x5f, 0x95, 0xc0], "Restore Gilgamesh retry local actor transform"),
  ...exactBytePatches(0x10e324, [0x97, 0xf5, 0x33, 0x43], "Restore Gilgamesh retry local actor transform"),
  ...exactBytePatches(0x627d53, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627d69, [0x33, 0x86], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627d93, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627da9, [0x33, 0x86], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627dd3, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627de9, [0x33, 0x86], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627e13, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627e29, [0x33, 0x86], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627e53, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627e69, [0x33, 0x86], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627e93, [0x00], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x627ea9, [0x33, 0x86], "Restore Gilgamesh island world object active state"),
  ...exactBytePatches(0x628d34, [0xcb, 0xff, 0x9f, 0x41, 0x10], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d40, [0x00, 0x92, 0x79], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d44, [0xa0, 0xfe], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d48, [0x00], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d4a, [0x83], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d58, [0x10], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x628d78, [0x10], "Restore Gilgamesh shrine actor state"),
  ...exactBytePatches(0x636863, [0x01, 0x2b, 0x0d, 0x61, 0x42], "Restore duplicated active Gilgamesh retry encounter trigger"),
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

export function scanExperimentalProgress(gameJson: GameJson, dataView: DataView): ExperimentalProgressReport {
  const known = collectKnownSaveMap(gameJson.items);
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

export function applyGilgameshResetCandidate(dataView: DataView): GilgameshResetCandidateResult {
  const changes: GilgameshPatchChange[] = [];
  let alreadyTarget = 0;

  for (const patch of gilgameshRebattlePatches) {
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
    total: gilgameshRebattlePatches.length,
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

function nearbyLabels(fields: KnownField[], offset: number): string[] {
  return fields
    .map((field) => ({
      distance: Math.abs(field.offset - offset),
      label: field.bit === undefined ? field.label : `${field.label} (${toHex(field.offset)}.${field.bit})`,
    }))
    .filter((field) => field.distance <= 0x30)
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
