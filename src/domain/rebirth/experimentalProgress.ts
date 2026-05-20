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

interface GilgameshFlag {
  bit: number;
  label: string;
  offset: number;
}

export interface GilgameshResetCandidateResult {
  alreadyClear: number;
  cleared: number;
  rawCleared: number;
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

export const gilgameshResetCandidateFlags: GilgameshFlag[] = [
  { offset: 0x44a2a, bit: 2, label: "Intel Entry: Gilgamesh Gardens" },
  { offset: 0x449e3, bit: 0, label: "Intel Entry: Shrine of the Hazy Moon" },
  { offset: 0x449e3, bit: 2, label: "Intel Entry: Shrine of the Moonbow" },
  { offset: 0x449e3, bit: 3, label: "Intel Entry: Shrine of the Full Moon" },
  { offset: 0x44f24, bit: 0, label: "Discovered: Shrine of the Hazy Moon" },
  { offset: 0x44f24, bit: 1, label: "Discovered: Shrine of the Moonbow" },
  { offset: 0x44f24, bit: 2, label: "Discovered: Shrine of the Full Moon" },
  { offset: 0x44f24, bit: 3, label: "Discovered: Gilgamesh Gardens" },
  { offset: 0x449e4, bit: 2, label: "Completed: The Bladesman of Legend" },
  { offset: 0x449e4, bit: 3, label: "Completed: The Genji Armaments" },
  { offset: 0x449e4, bit: 4, label: "Completed: Isle Out of Space-time" },
  { offset: 0x449e4, bit: 5, label: "Completed: Fare Thee Well, Gilgamesh" },
];

const GILGAMESH_RESET_RAW_OFFSETS = [0x449e5, 0x449e6, 0x449e7];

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
  let cleared = 0;
  let alreadyClear = 0;
  let rawCleared = 0;

  for (const flag of gilgameshResetCandidateFlags) {
    const current = dataView.getUint8(flag.offset);
    const mask = 1 << flag.bit;

    if ((current & mask) === 0) {
      alreadyClear += 1;
      continue;
    }

    dataView.setUint8(flag.offset, current & ~mask);
    cleared += 1;
  }

  for (const offset of GILGAMESH_RESET_RAW_OFFSETS) {
    if (dataView.getUint8(offset) === 0) {
      continue;
    }

    dataView.setUint8(offset, 0);
    rawCleared += 1;
  }

  return {
    alreadyClear,
    cleared,
    rawCleared,
    total: gilgameshResetCandidateFlags.length,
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
