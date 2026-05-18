import type { Item } from "./types";

export interface SaveFile {
  filename: string;
  originalBytes: ArrayBuffer;
  dataView: DataView;
  dirty: boolean;
  validation: {
    isValid: boolean;
    message?: string;
  };
}

export interface FieldDescriptor {
  id: string;
  label: string;
  item: Item;
  group: string;
  valueType: "bitflags" | "group" | "number" | "section" | "tabs";
}

export interface FeatureSection {
  hidden?: boolean;
  id: string;
  kind?: "experimental" | "schema";
  label: string;
  items: Item[];
}

export type BulkAddCategory =
  | "weapons"
  | "materia"
  | "items"
  | "materials"
  | "keyItems"
  | "armor"
  | "accessories"
  | "tradingTokens"
  | "outfits"
  | "transmuterChips"
  | "foliosManuscripts"
  | "chocoboGear"
  | "queensBloodCards"
  | "treasureTrove";

export interface BulkAddOptions {
  allowDuplicates: boolean;
  category: BulkAddCategory;
  copiesPerEntry: number;
  materiaLevelMode: "max" | "specific";
  materiaTargetLevel: number;
}

export interface BulkAddResult {
  added: number;
  messages: string[];
  skippedExisting: number;
  skippedInvalid: number;
  skippedNoSpace: number;
  updated: number;
}

export type ExperimentalProgressCategory =
  | "questStory"
  | "regionalEvents"
  | "unknownProgressBits"
  | "rawProgressValues";

export type ExperimentalProgressConfidence = "high" | "medium" | "low";

export interface ExperimentalProgressCandidate {
  bit?: number;
  category: ExperimentalProgressCategory;
  confidence: ExperimentalProgressConfidence;
  currentValue: boolean | number;
  dataType: "bit" | "uint8";
  editable: boolean;
  hexOffset: string;
  id: string;
  label: string;
  nearbyLabels: string[];
  offset: number;
}

export interface ExperimentalProgressRangeSummary {
  candidateCount: number;
  id: ExperimentalProgressCategory;
  label: string;
  nonZeroBytes: number;
  range: string;
}

export interface ExperimentalProgressReport {
  candidates: ExperimentalProgressCandidate[];
  knownBitKeys: string[];
  knownByteOffsets: number[];
  ranges: ExperimentalProgressRangeSummary[];
  summary: {
    editableCandidates: number;
    highConfidence: number;
    rawValues: number;
    totalCandidates: number;
  };
}
