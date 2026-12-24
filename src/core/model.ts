import type { Item } from "./types";

export interface SaveFile {
  filename: string;
  originalBytes: ArrayBuffer;
  dataView: DataView;
  dirty: boolean;
  validation: {
    /** Machine-readable reason when invalid (see SAVE_VALIDATION_MESSAGES). */
    code?: "empty" | "invalidFilename" | "invalidHeader" | "oversized" | "truncated";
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
  kind?: "active-party" | "command-center" | "dashboard" | "experimental" | "materia-loadouts" | "operations" | "schema";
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

export interface BulkAddCategoryDefinition {
  disabledReason?: string;
  id: BulkAddCategory;
  itemType?: number;
  kind: "generic" | "materia" | "weapons";
  label: string;
  risk?: "blocked" | "guarded" | "safe";
}

export interface InventorySafetyIssue {
  details?: string[];
  itemIndex?: number;
  message: string;
  /** Translation key and values for the message, when it has its own. */
  messageKey?: string;
  messageParams?: Record<string, number | string>;
  severity: "error" | "warning";
  slot?: number;
  type: "capacity" | "dangling-equipment" | "equipment" | "invalid-entry" | "qb-booster" | "treasure-trove" | "zero-quantity";
}

export interface InventorySafetyReport {
  errors: InventorySafetyIssue[];
  issues: InventorySafetyIssue[];
  safe: boolean;
  warnings: InventorySafetyIssue[];
}

export type LoadoutMateriaContainer = "armor" | "weapon";
export type LoadoutConflictResolution = "auto-create" | "best-match" | "replace" | "skip" | "swap";

export interface LoadoutFieldSelection {
  accessory?: boolean;
  armor?: boolean;
  armorMateria?: boolean;
  armorMateriaSlots?: boolean[];
  summon?: boolean;
  weapon?: boolean;
  weaponMateria?: boolean;
  weaponMateriaSlots?: boolean[];
}

export interface MateriaSlotRecipe {
  ap?: number;
  container: LoadoutMateriaContainer;
  level?: number;
  materiaId: number;
  materiaIndex?: number;
  name?: string;
  slot: number;
}

/**
 * Equipment is stored as both save-local instance IDs (`accessory`/`armor`/`summon`/`weapon`)
 * and stable catalogue type indices (`*Index`) so profiles survive cross-save apply:
 * apply prefers the exact instance, then falls back to an available inventory copy of the
 * same type (respecting item stack quantities and weapon character ownership).
 */
export interface CharacterLoadoutRecipe {
  accessory?: number;
  accessoryIndex?: number;
  armor?: number;
  armorIndex?: number;
  armorMateria: MateriaSlotRecipe[];
  characterId: number;
  include: LoadoutFieldSelection;
  summon?: number;
  summonIndex?: number;
  weapon?: number;
  weaponIndex?: number;
  weaponMateria: MateriaSlotRecipe[];
}

export interface MateriaLoadoutProfile {
  createdAt: string;
  id: string;
  name: string;
  recipe: CharacterLoadoutRecipe;
  updatedAt: string;
}

export interface LoadoutApplyConflict {
  characterId: number;
  container?: LoadoutMateriaContainer;
  currentOwner?: number;
  /** For "overflow-capacity": the gear, and the materia that does not fit on it. */
  gearName?: string;
  id: string;
  leftOut?: string[];
  /** Most slots the gear can have, for the two capacity types. */
  limit?: number;
  message: string;
  materia?: MateriaSlotRecipe;
  severity: "blocking" | "warning";
  slot?: number;
  type: "materia-in-use" | "missing-materia" | "overflow-capacity" | "summon-materia" | "unverified-capacity";
}

export type LoadoutGearField = "accessory" | "armor" | "summon" | "weapon";

/**
 * A weapon/armor/accessory/summon assignment that apply will skip:
 * - missing: neither the instance id nor a copy of its item type exists in this save
 * - wrong-kind: the id/type is not that kind of gear (e.g. a non-summon materia)
 * - wrong-character: the weapon belongs to another character
 * - in-use: a single other character already holds (or is planned for) the only available copy
 * - out-of-stock: every copy across the owned stack(s) is already equipped
 * - empty-weapon, empty-armor: the recipe would leave the character without one
 * - needs-recapture: a loadout from version 1.3.0 or older knows only the row number, not the item
 */
export interface LoadoutGearConflict {
  /** The current owner can take the target's item in return (resolution "swap"). */
  canSwap?: boolean;
  characterId: number;
  currentOwner?: number;
  field: LoadoutGearField;
  id: string;
  instanceId: number;
  /** Resolved item/weapon/summon name when its type index is known, for localized UI display. */
  itemName?: string;
  message: string;
  reason: "empty-armor" | "empty-weapon" | "in-use" | "missing" | "needs-recapture" | "out-of-stock" | "wrong-character" | "wrong-kind";
}

export interface LoadoutCharacterChange {
  characterId: number;
  gained: { level?: number; name: string }[];
  /** Names; undefined means nothing equipped. */
  gear: { field: LoadoutGearField; from?: string; to?: string }[];
  isTarget: boolean;
  lost: { level?: number; name: string }[];
}

export interface LoadoutApplyPlan {
  /** What applying with the chosen resolutions changes, for targets first and then for others. */
  changes: LoadoutCharacterChange[];
  conflicts: LoadoutApplyConflict[];
  /** Gear assignments that apply will skip; empty or absent when all gear is valid. */
  gearConflicts?: LoadoutGearConflict[];
  profileId: string;
  targets: number[];
  warnings: LoadoutApplyConflict[];
}

export interface LoadoutApplyResult {
  applied: number;
  /** Whether any byte of the save changed. */
  changed: boolean;
  created: number;
  /** Gear assignments that were skipped (also counted in `skipped`). */
  gearConflicts?: LoadoutGearConflict[];
  skipped: number;
  warnings: string[];
}

export interface MateriaInventoryRecord {
  ap: number;
  equippedBy: number;
  id: number;
  index: number;
  level: number;
  name: string;
  slot: number;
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
  /** Value in the save as it was opened. */
  originalValue: boolean | number;
}

export interface ExperimentalProgressRangeSummary {
  candidateCount: number;
  id: ExperimentalProgressCategory;
  /** The range holds more than the list shows. */
  isCutOff: boolean;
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

// ─── Phase 1: Completion Dashboard ────────────────────────────────────────────

export interface CompletionGroup {
  label: string;
  completed: number;
  total: number;
  sectionId: string;
}

export interface DashboardSummary {
  worldIntel: CompletionGroup[];
  chocoboStops: { discovered: CompletionGroup; repaired: CompletionGroup };
  queensBlood: { defeatedPlayers: number; flagged: number; total: number };
  piano: { played: number; total: number; rewardsClaimed: number; rewardsTotal: number };
  challenges: CompletionGroup[];
  enemyIntel: { entries: number; assessed: number; total: number };
}

// ─── Phase 3: Save Diff ────────────────────────────────────────────────────────

export interface FieldDiff {
  label: string;
  itemId?: string;
  oldValue: number | boolean;
  newValue: number | boolean;
}

export interface SectionDiff {
  sectionLabel: string;
  sectionId?: string;
  changes: FieldDiff[];
}

/** Changed bytes the editor has no name for. */
export interface UnnamedChanges {
  bytes: number;
  /** `[start, end)` offsets; changes less than 16 bytes apart share a range. */
  ranges: { end: number; start: number }[];
}

export type DiffResult = SectionDiff[];
