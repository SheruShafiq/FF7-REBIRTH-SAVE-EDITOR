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
  id: string;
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
