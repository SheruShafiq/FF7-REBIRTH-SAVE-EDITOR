import { assertInBounds, dataTypeToLength, getBitflag, getInt, setActiveDataView, setBitflag, setInt } from "../../core/byteOps";
import {
  activateEditorContext,
  getCurrentGameJson,
  getEditorContextHandle,
  getItem,
  initializeEditorContext,
  notifyAfterSet,
  resetEditorContext,
  runHook,
  setEditorDataView,
  setOriginalDataView,
  updateResources,
  utilsExists,
  type EditorContextHandle,
} from "../../core/editorContext";
import type {
  BulkAddOptions,
  BulkAddResult,
  CharacterLoadoutRecipe,
  DashboardSummary,
  DiffResult,
  ExperimentalProgressReport,
  FeatureSection,
  InventorySafetyReport,
  LoadoutApplyResult,
  LoadoutApplyPlan,
  LoadoutConflictResolution,
  MateriaInventoryRecord,
  MateriaLoadoutProfile,
  SaveFile,
  UnnamedChanges,
} from "../../core/model";
import type { GameJson, Item, ItemBitflag, ItemBitflagChecked, ItemBitflags, ItemInt, ItemSection } from "../../core/types";
import {
  addInventoryEntry,
  bulkAdd,
  bulkAddCategories,
  deleteInventoryEntry,
  getInventorySnapshot,
  type AddInventoryEntryOptions,
  type DeleteInventoryEntryOptions,
  type InventoryMutationResult,
} from "./bulkInventory";
import {
  QUEENS_BLOOD_DEFEATED_OFFSET,
  assertValidByteRanges,
  chocoboStopRegions,
  findTransferableSectionByRanges,
  getTransferableSectionMasks,
  queensBloodPlayerFlags,
  worldIntelRegions,
  type TransferableSection,
} from "./dashboardDefinitions";
import {
  scanGilgameshGauntletDiagnostics,
  refreshExperimentalProgress,
  scanExperimentalProgress,
  scanPartyFormationDiagnostics,
  type DiagnosticsReferenceSave,
  type GauntletDiagnosticsReport,
  type PartyFormationDiagnosticsReport,
  writeExperimentalCandidate,
} from "./experimentalProgress";
import {
  applyGilgameshPhaseRevert,
  detectGilgameshPhase,
  previewGilgameshPhaseRevert,
  type GilgameshPhaseDetection,
  type GilgameshPhaseRevertOptions,
  type GilgameshPhaseRevertPreview,
  type GilgameshPhaseRevertResult,
} from "./gilgameshPhases";
import { resolveEquipmentTypeIndex, scanEquipmentInventory, type EquipmentInventoryKind } from "./equipmentInventory";
import { repairEquipmentProblems, repairableEquipmentProblems, type EquipmentProblem } from "./equipmentChecks";
import * as hooks from "./hooks";
import { invalidateInventoryCaches } from "./hooks";
import { validateInventorySafety as validateRebirthInventorySafety } from "./inventorySafety";
import {
  applyLoadout,
  getCharacterEquipmentSlotInfo,
  getCharacterLoadout,
  getMateriaInventory,
  previewApplyLoadout,
} from "./materiaLoadouts";
import {
  readPartyFormation,
  writePartyFormation,
  type PartyFormationSnapshot,
  type PartyFormationWriteResult,
} from "./partyFormation";
import { syncQueensBloodCounter } from "./queensBlood";
import { challenges, enemies, outfits, pianoPieces } from "./resource";
import {
  CHALLENGE_PROGRESS_BASE,
  CHALLENGE_RECORD_BASE,
  CHALLENGE_RECORD_LENGTH,
  CHALLENGE_UNSET_TIME,
  ENEMY_INTEL_BASE,
  ENEMY_INTEL_RECORD_LENGTH,
  PIANO_RECORD_LENGTH,
  PIANO_REWARD_COUNT,
  PIANO_SCORE_BASE,
  REBIRTH_SAVE_HEADER,
  REBIRTH_SAVE_SIZE,
  pianoRewardFlag,
} from "./saveLayout";
import template from "./template";

/**
 * The slot name inside a file name. Browsers and this editor's own backups add to it:
 * "ff7rebirth001 (1).sav", "ff7rebirth001.original-backup-20261222-101500.sav".
 */
export function slotFileName(filename: string): string {
  const slot = /ff7rebirth(\d+)/i.exec(filename)?.[1] ?? "001";

  return `ff7rebirth${slot}.sav`;
}

/**
 * Exact validation messages returned by `validateRebirthSave`. They are stable
 * strings so the UI can map each one to an i18n key (also exposed as
 * `validation.code`).
 */
export const SAVE_VALIDATION_MESSAGES = {
  empty: "The save file is empty.",
  truncated: "The save file is smaller than an FF7 Rebirth save (23,381,104 bytes). It may be truncated or damaged.",
  oversized: "The save file is larger than an FF7 Rebirth save (23,381,104 bytes). It may be damaged or from another game.",
  invalidHeader: "The save file header does not match an FF7 Rebirth save.",
} as const;

export type SaveValidationCode = keyof typeof SAVE_VALIDATION_MESSAGES;

/** Thrown by importSection when the source save is not the same size as the open save. */
export const SECTION_IMPORT_SIZE_MISMATCH_MESSAGE =
  "The source save is not the same size as the open save, so no section was imported.";

const challengeDifficulties = [
  { key: "easy", label: "Easy", bit: 2, timeShift: 0x4 },
  { key: "normal", label: "Normal", bit: 3, timeShift: 0x8 },
  { key: "hard", label: "Hard", bit: 4, timeShift: 0xc },
  { key: "dynamic", label: "Dynamic", bit: 5, timeShift: 0x10 },
] as const;

type ChallengeDefinition = (typeof challenges)[number]["types"][number]["challenges"][number];
export type ChallengeDifficultyKey = (typeof challengeDifficulties)[number]["key"];

export type EnemyIntelState = "assessed" | "entry" | "missing";

export type EnemyIntelFlagKey =
  | "assessed"
  | "entry"
  | "limitBreakLanded"
  | "partCrippled"
  | "skillLearned"
  | "staggered";

export interface EnemyIntelRecord {
  assessed: boolean;
  defeated: number;
  entry: boolean;
  hasCombatNotes: boolean;
  id: number;
  index: number;
  label: string;
  limitBreakLanded: boolean;
  name: string;
  number: string;
  partCrippled: boolean;
  skillLearned: boolean;
  staggered: boolean;
  state: EnemyIntelState;
}

export interface ChallengeDifficultyRecord {
  completed: boolean;
  key: ChallengeDifficultyKey;
  label: string;
  rawTime: number;
  timeSeconds?: number;
}

export interface ChallengeRecord {
  bestTimeSeconds?: number;
  complete: boolean;
  completionBit: number;
  completionIndex: number;
  difficulties: ChallengeDifficultyRecord[];
  displayedCompletedDifficulty: number;
  headlineComplete: boolean;
  id: string;
  members: number;
  name: string;
  reachedBattle: number;
  recordComplete: boolean;
  recordIndex: number;
  recordProgressByte: number;
  simulator: string;
  type: string;
}

const enemyIntelFlags: Record<EnemyIntelFlagKey, { bit: number; offsetShift: number }> = {
  entry: { offsetShift: 0x0, bit: 0 },
  assessed: { offsetShift: 0x0, bit: 1 },
  staggered: { offsetShift: 0x0, bit: 5 },
  limitBreakLanded: { offsetShift: 0x2, bit: 4 },
  partCrippled: { offsetShift: 0x2, bit: 5 },
  skillLearned: { offsetShift: 0x2, bit: 6 },
};

export class RebirthSaveEditor {
  private saveFile?: SaveFile;
  private gameJson?: GameJson;
  private featureSections?: FeatureSection[];
  /** Candidates as found in the opened file; only their current values change with edits. */
  private experimentalBase?: ExperimentalProgressReport;
  private experimentalProgressReport?: ExperimentalProgressReport;
  /** This editor's module-level context (schema, hooks, data view, dirty callback). */
  private contextHandle?: EditorContextHandle;
  private transactionDepth = 0;

  async load(file: File): Promise<SaveFile> {
    return this.loadArrayBuffer(file.name, await file.arrayBuffer());
  }

  loadArrayBuffer(filename: string, buffer: ArrayBuffer): SaveFile {
    const validation = validateRebirthSave(filename, buffer);
    const workingBuffer = buffer.slice(0);
    const dataView = new DataView(workingBuffer);

    this.featureSections = undefined;
    this.experimentalBase = undefined;
    this.experimentalProgressReport = undefined;

    this.saveFile = {
      filename: slotFileName(filename),
      originalBytes: buffer.slice(0),
      dataView,
      dirty: false,
      validation,
    };

    if (validation.isValid) {
      this.gameJson = initializeEditorContext(template, hooks, dataView, () => {
        if (this.saveFile) {
          this.saveFile.dirty = true;
        }
      });
      setOriginalDataView(new DataView(this.saveFile.originalBytes));
    } else {
      resetEditorContext();
      setEditorDataView(dataView);
      this.gameJson = undefined;
    }

    this.contextHandle = getEditorContextHandle();

    return this.getSaveFile();
  }

  reset(): void {
    this.saveFile = undefined;
    this.gameJson = undefined;
    this.featureSections = undefined;
    this.experimentalBase = undefined;
    this.experimentalProgressReport = undefined;
    this.contextHandle = undefined;
    resetEditorContext();
  }

  /**
   * Runs `operation` as an all-or-nothing edit: the working bytes are
   * snapshotted first and restored (with the previous dirty flag) if the
   * operation throws, so callers never see a half-applied multi-step write.
   * Nested calls join the outermost transaction. Copying the 23 MB buffer is
   * reserved for multi-step operations; single-field writes validate first.
   */
  transaction<T>(operation: () => T): T {
    this.assertLoaded();

    if (this.transactionDepth > 0) {
      return operation();
    }

    const saveFile = this.saveFile!;
    const view = saveFile.dataView;
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    const backup = bytes.slice();
    const wasDirty = saveFile.dirty;

    this.transactionDepth += 1;

    try {
      return operation();
    } catch (error) {
      bytes.set(backup);
      saveFile.dirty = wasDirty;
      this.invalidateDerivedState();
      this.activate();
      // Resource lists (inventory names, etc.) may have been rebuilt from the
      // partial state; rebuild them from the restored bytes.
      updateResources();
      throw error;
    } finally {
      this.transactionDepth -= 1;
    }
  }

  /** Re-installs this editor's context as the active module-level context. */
  private activate(): void {
    if (this.contextHandle) {
      activateEditorContext(this.contextHandle);
    }
  }

  getSaveFile(): SaveFile {
    if (!this.saveFile) {
      throw new Error("No save file is loaded.");
    }

    return {
      ...this.saveFile,
    };
  }

  getGameJson(): GameJson {
    this.assertLoaded();
    return getCurrentGameJson();
  }

  getFeatureSections(): FeatureSection[] {
    if (this.featureSections) {
      return this.featureSections;
    }

    const gameJson = this.getGameJson();
    const rootTabs = gameJson.items.find((item) => item.type === "tabs") as Extract<Item, { type: "tabs" }> | undefined;
    const activePartyFormation = findSectionByName(gameJson.items, "Active Party Formation");

    const sections: FeatureSection[] = (rootTabs?.items || []).map((tab, index) => ({
      hidden: tab.hidden,
      id: tab.id || slugify(tab.name || `section-${index}`),
      kind: "schema",
      label: tab.name || `Section ${index + 1}`,
      items: tab.items,
    }));

    const generalIndex = sections.findIndex((section) => section.id === "general");
    const loadoutsSection: FeatureSection = {
      hidden: false,
      id: "materia-loadouts",
      kind: "materia-loadouts",
      label: "Materia Loadouts",
      items: [],
    };

    sections.splice(generalIndex === -1 ? 1 : generalIndex + 1, 0, loadoutsSection);

    if (activePartyFormation) {
      const partyIndex = sections.findIndex((section) => section.id === "party");
      const loadoutsIndex = sections.findIndex((section) => section.id === "materia-loadouts");
      const insertIndex = partyIndex === -1
        ? (loadoutsIndex === -1 ? sections.length : loadoutsIndex + 1)
        : partyIndex;

      activePartyFormation.hidden = true;
      sections.splice(insertIndex, 0, {
        hidden: false,
        id: "active-party",
        kind: "active-party",
        label: "Active Party",
        items: activePartyFormation.items,
      });
    }

    sections.unshift({
      hidden: false,
      id: "completion-dashboard",
      kind: "dashboard",
      label: "Completion Dashboard",
      items: [],
    });

    sections.push({
      hidden: true,
      id: "experimental-progress",
      kind: "experimental",
      label: "Experimental",
      items: [],
    });

    this.featureSections = sections;

    return this.featureSections;
  }

  getBulkAddCategories(): typeof bulkAddCategories {
    return bulkAddCategories;
  }

  getInventorySnapshot(): ReturnType<typeof getInventorySnapshot> {
    this.assertLoaded();

    return getInventorySnapshot();
  }

  bulkAdd(options: BulkAddOptions): BulkAddResult {
    this.assertLoaded();

    const result = this.transaction(() => bulkAdd(options));

    if (result.added > 0 || result.updated > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  addInventoryEntry(options: AddInventoryEntryOptions): InventoryMutationResult {
    this.assertLoaded();

    const result = this.transaction(() => addInventoryEntry(options));

    if (result.added > 0 || result.updated > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  /**
   * Deletes one inventory entry. Throws `EquippedGearDeleteError` (message
   * `EQUIPPED_GEAR_DELETE_MESSAGE`) when a weapon, armor, or accessory is
   * currently equipped by any character; nothing is changed in that case.
   */
  deleteInventoryEntry(options: DeleteInventoryEntryOptions): InventoryMutationResult {
    this.assertLoaded();

    const result = this.transaction(() => deleteInventoryEntry(options));

    if (result.deleted > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  validateInventorySafety(): InventorySafetyReport {
    this.assertLoaded();

    return validateRebirthInventorySafety(
      this.saveFile!.dataView,
      new DataView(this.saveFile!.originalBytes),
    );
  }

  /** Damage with one safe answer, e.g. the owner marks version 1.3.0 wiped. Changes nothing. */
  getRepairableEquipment(): EquipmentProblem[] {
    this.assertLoaded();

    return repairableEquipmentProblems(this.saveFile!.dataView);
  }

  repairEquipment(kind: "ownerMark" | "strandedMateria"): number {
    this.assertLoaded();

    const repaired = this.transaction(() => repairEquipmentProblems(this.saveFile!.dataView, kind));

    if (repaired > 0) {
      this.markMateriaChanged();
    }

    return repaired;
  }

  private markMateriaChanged(): void {
    this.saveFile!.dirty = true;
    this.invalidateDerivedState();
    updateResources("equippableMateriaNames");
    updateResources("inventoryMateriaNames");
    updateResources("summons");
  }

  getPartyFormation(): PartyFormationSnapshot {
    this.assertLoaded();

    return readPartyFormation(this.saveFile!.dataView);
  }

  applyPartyFormation(formation: readonly number[]): PartyFormationWriteResult {
    this.assertLoaded();

    const result = this.transaction(() => writePartyFormation(
      this.saveFile!.dataView,
      formation,
      new DataView(this.saveFile!.originalBytes),
    ));

    if (result.changed > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  getCharacterEquipmentSlotInfo(characterId: number, container: "weapon" | "armor"): import("./equipmentMateriaSlots").EquipmentMateriaSlotInfo | undefined {
    this.assertLoaded();

    return getCharacterEquipmentSlotInfo(this.saveFile!.dataView, characterId, container);
  }

  getCharacterLoadout(characterId: number): CharacterLoadoutRecipe {
    this.assertLoaded();

    return getCharacterLoadout(this.saveFile!.dataView, characterId);
  }

  /**
   * Equipment dropdowns are keyed by save-local instance ID; loadout recipes also store
   * the stable item type index so they survive being applied to a different save.
   */
  getEquipmentTypeIndex(instanceId: number, kind: EquipmentInventoryKind): number | undefined {
    this.assertLoaded();

    return resolveEquipmentTypeIndex(this.saveFile!.dataView, kind, instanceId);
  }

  /** Item type of every weapon (`weapon`) or item row, by the row's instance id. */
  getEquipmentTypeIndexes(kind: EquipmentInventoryKind): Map<number, number> {
    this.assertLoaded();

    return new Map(scanEquipmentInventory(this.saveFile!.dataView, kind).map((row) => [row.id, row.typeIndex]));
  }

  getMateriaInventory(): MateriaInventoryRecord[] {
    this.assertLoaded();

    return getMateriaInventory(this.saveFile!.dataView);
  }

  previewApplyLoadout(
    profile: MateriaLoadoutProfile,
    targets: number[],
    resolutions: Record<string, LoadoutConflictResolution> = {},
  ): LoadoutApplyPlan {
    this.assertLoaded();

    return previewApplyLoadout(this.saveFile!.dataView, profile, targets, resolutions);
  }

  applyLoadout(
    profile: MateriaLoadoutProfile,
    targets: number[],
    resolutions: Record<string, LoadoutConflictResolution> = {},
  ): LoadoutApplyResult {
    this.assertLoaded();

    const result = this.transaction(() => applyLoadout(this.saveFile!.dataView, profile, targets, resolutions));

    if (result.changed) {
      this.markMateriaChanged();
    }

    return result;
  }

  getExperimentalProgressReport(): ExperimentalProgressReport {
    this.assertLoaded();

    if (!this.experimentalProgressReport) {
      this.experimentalBase ??= scanExperimentalProgress(this.getGameJson(), new DataView(this.saveFile!.originalBytes));
      this.experimentalProgressReport = refreshExperimentalProgress(this.experimentalBase, this.saveFile!.dataView);
    }

    return this.experimentalProgressReport;
  }

  getPartyFormationDiagnostics(referenceSaves: DiagnosticsReferenceSave[] = []): PartyFormationDiagnosticsReport {
    this.assertLoaded();

    return scanPartyFormationDiagnostics([
      {
        dataView: this.saveFile!.dataView,
        id: this.saveFile!.filename,
        label: "Current save",
      },
      ...referenceSaves,
    ]);
  }

  getGilgameshGauntletDiagnostics(referenceSaves: DiagnosticsReferenceSave[] = []): GauntletDiagnosticsReport {
    this.assertLoaded();

    return scanGilgameshGauntletDiagnostics([
      {
        dataView: this.saveFile!.dataView,
        id: this.saveFile!.filename,
        label: "Current save",
      },
      ...referenceSaves,
    ]);
  }

  writeExperimentalCandidate(id: string, value: boolean | number): void {
    this.assertLoaded();

    const report = this.getExperimentalProgressReport();
    const candidate = report.candidates.find((entry) => entry.id === id);

    if (!candidate) {
      throw new Error(`Unknown experimental candidate: ${id}`);
    }

    writeExperimentalCandidate(candidate, value, this.saveFile!.dataView);
    this.saveFile!.dirty = true;
    this.invalidateDerivedState();
  }

  detectGilgameshPhase(): GilgameshPhaseDetection {
    this.assertLoaded();

    return detectGilgameshPhase(this.saveFile!.dataView);
  }

  previewGilgameshPhaseRevert(targetIndex: number): GilgameshPhaseRevertPreview {
    this.assertLoaded();

    return previewGilgameshPhaseRevert(this.saveFile!.dataView, targetIndex);
  }

  /**
   * Reverts Gilgamesh Island to a captured phase. Throws (changing nothing)
   * when the current phase is not detected confidently unless
   * `{ allowUnknownPhase: true }` is passed after an explicit user confirmation.
   */
  applyGilgameshPhaseRevert(targetIndex: number, options: GilgameshPhaseRevertOptions = {}): GilgameshPhaseRevertResult {
    this.assertLoaded();

    const result = this.transaction(() => applyGilgameshPhaseRevert(this.saveFile!.dataView, targetIndex, options));

    if (result.bytesChanged > 0 || result.countersAdjusted > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  read(path: string): unknown {
    this.activate();

    const item = getItem(path);

    if (!item) {
      return undefined;
    }

    if (item.type === "variable") {
      return this.readInt(item as ItemInt);
    }

    if (item.type === "bitflags") {
      return this.readBitflags(item as ItemBitflags);
    }

    return item;
  }

  write(path: string, value: number | string | boolean): void {
    this.activate();

    const item = getItem(path);

    if (!item) {
      throw new Error(`Unknown save field: ${path}`);
    }

    if (item.type === "variable") {
      this.writeInt(item as ItemInt, value);
    }
  }

  /** Returns the weapon game-index stored in inventory slot `slotIndex` (0–127).
   *  Returns 0xffffffff when the slot is empty. */
  getWeaponSlotIndex(slotIndex: number): number {
    this.assertLoaded();
    return Number(this.read(`weapon-${slotIndex}`) ?? 0xffffffff);
  }

  /** Returns the full weapons lookup: game-index → weapon name. */
  getWeaponsResourceMap(): Record<number, string> {
    const gameJson = this.getGameJson();
    return (gameJson.resources?.["weapons"] ?? {}) as Record<number, string>;
  }

  /** Returns per-character weapon groupings from the schema. */
  getWeaponsGroups(): Array<{ name: string; options: number[] }> {
    const gameJson = this.getGameJson();
    const groups = gameJson.resourcesGroups?.["weapons"];
    if (!Array.isArray(groups)) return [];
    return groups as Array<{ name: string; options: number[] }>;
  }

  /** Sets the weapon in inventory slot `slotIndex` to the given `weaponIndex`.
   *  Pass 0xffffffff to clear the slot. */
  setWeaponSlot(slotIndex: number, weaponIndex: number): void {
    this.assertLoaded();
    this.write(`weapon-${slotIndex}`, weaponIndex);
  }

  readInt(item: ItemInt): number {
    this.activate();

    const prepared = this.prepareItem(item);
    const overridden = runHook<[boolean, number | undefined]>("overrideGetInt", prepared);

    if (overridden?.[0]) {
      return Number(overridden[1] ?? 0);
    }

    return getInt(prepared.offset, prepared.dataType as Exclude<ItemInt["dataType"], "int64" | "uint64" | "string">, {
      bigEndian: prepared.bigEndian,
      binaryCodedDecimal: prepared.binaryCodedDecimal,
      binary: prepared.binary,
      bit: prepared.bit,
      operations: prepared.operations,
    });
  }

  writeInt(item: ItemInt, value: number | string | boolean): void {
    this.activate();

    const prepared = this.prepareItem(item);

    // Single-field write: validate the target before any hook or byte write.
    this.assertItemInBounds(prepared);

    const normalized = this.valueForField(prepared, value);
    let isOverriden = false;

    if (normalized === undefined) {
      return;
    }

    if (utilsExists("overrideSetInt")) {
      isOverriden = Boolean(runHook("overrideSetInt", prepared, `${normalized}`));
    }

    if (!isOverriden) {
      setInt(
        prepared.offset,
        prepared.dataType as Exclude<ItemInt["dataType"], "int64" | "uint64" | "string">,
        normalized,
        {
          bigEndian: prepared.bigEndian,
          binaryCodedDecimal: prepared.binaryCodedDecimal,
          binary: prepared.binary,
          bit: prepared.bit,
          operations: prepared.operations,
        },
        prepared.dataViewAltKey,
      );
    }

    notifyAfterSet(prepared);
    this.invalidateDerivedState();
  }

  /**
   * The value to store, within the field's own limits, or undefined when there is
   * nothing to write: the text is empty or no number, or the field already shows it.
   * A stored value beyond the limits is only moved toward them, never pushed there.
   */
  private valueForField(item: ItemInt, value: number | string | boolean): number | string | undefined {
    const number = typeof value === "string" && !value.trim() ? NaN : Number(value);

    if (!Number.isFinite(number)) {
      // An emptied party slot is a choice ("nobody"), not a typing mistake.
      return item.id?.startsWith("partySlot-") ? String(value) : undefined;
    }

    const current = this.readInt(item);

    if (number === current) {
      return undefined;
    }

    if (item.resource || item.dataType === "bit") {
      return number;
    }

    const isTimePart = item.operations?.some((operation) => "convert" in operation);
    const min = item.min ?? (isTimePart ? 0 : -Infinity);
    const max = item.max ?? Infinity;
    const limited = Math.min(Math.max(number, Math.min(min, current)), Math.max(max, current));

    return limited === current ? undefined : limited;
  }

  readBitflags(item: ItemBitflags): ItemBitflagChecked[] {
    this.activate();

    const prepared = this.prepareItem(item);
    const overridden = runHook<[boolean, ItemBitflagChecked[]]>("overrideGetInt", prepared);

    if (overridden?.[0]) {
      return overridden[1];
    }

    return prepared.flags.map((flag) => ({
      ...flag,
      checked: getBitflag(flag.offset, flag.bit, {
        reversed: prepared.reversed || flag.reversed,
      }),
    }));
  }

  writeBitflag(item: ItemBitflags, flag: ItemBitflag, checked: boolean): void {
    this.activate();

    const prepared = this.prepareItem(item);
    let isOverriden = false;

    this.assertFlagInBounds(flag);

    if (utilsExists("overrideSetInt")) {
      isOverriden = Boolean(runHook("overrideSetInt", prepared, checked, flag));
    }

    if (!isOverriden) {
      setBitflag(flag.offset, flag.bit, checked, {
        reversed: prepared.reversed || flag.reversed,
      });
    }

    notifyAfterSet(prepared, flag);
    this.invalidateDerivedState();
  }

  prepareItem<T extends Item>(item: T): T {
    this.activate();

    if (utilsExists("overrideItem")) {
      return runHook<T>("overrideItem", item) || item;
    }

    return item;
  }

  export(options: { markClean?: boolean } = {}): ArrayBuffer {
    this.assertLoaded();

    const saveFile = this.saveFile!;
    const view = saveFile.dataView;
    const bytes = new Uint8Array(view.byteLength);

    bytes.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));

    if (options.markClean !== false) {
      saveFile.dirty = false;
    }

    return bytes.buffer;
  }

  /**
   * Marks the save as written. With `savedBytes` (what was actually written),
   * an edit made while the file was being written keeps the save dirty.
   */
  markClean(filename?: string, savedBytes?: ArrayBuffer): SaveFile {
    this.assertLoaded();

    if (filename) {
      this.saveFile!.filename = filename;
    }

    this.saveFile!.dirty = savedBytes !== undefined && !sameBytes(savedBytes, this.saveFile!.dataView);

    return this.getSaveFile();
  }

  /**
   * Restores a previously captured working buffer alongside its original
   * baseline and dirty flag (used when rolling back a failed save swap).
   */
  restoreSnapshot(
    filename: string,
    workingBytes: ArrayBuffer,
    originalBytes: ArrayBuffer,
    dirty: boolean,
  ): SaveFile {
    const loaded = this.loadArrayBuffer(filename, workingBytes);

    if (this.saveFile && loaded.validation.isValid) {
      this.saveFile.originalBytes = originalBytes.slice(0);
      this.experimentalBase = undefined;
      setOriginalDataView(new DataView(this.saveFile.originalBytes));
      this.saveFile.dirty = dirty;
    }

    return this.getSaveFile();
  }

  /**
   * Returns an independent editor over a copy of the current bytes. The clone
   * has its own buffer and context; this editor stays the active one.
   */
  clone(): RebirthSaveEditor {
    this.assertLoaded();

    const editor = new RebirthSaveEditor();
    const save = this.getSaveFile();

    editor.loadArrayBuffer(save.filename, this.export({ markClean: false }));
    // Loading made the clone's context active; hand it back to this editor so
    // module-level reads keep targeting this save until the clone is used.
    this.activate();

    return editor;
  }

  // ─── Phase 4: Section Transfer ────────────────────────────────────────────

  /**
   * Copies one transferable section from `sourceBytes` into this save.
   *
   * `section` may be a `TransferableSection` (preferred) or its `byteRanges`
   * array (legacy callers). Bytes owned by a single section are copied whole;
   * bytes shared between sections (e.g. World Intel and Chocobo Stops at
   * 0x449bb) are copied only for this section's own flag bits. The source must
   * be a valid save of exactly the same size, and ranges must be well formed;
   * otherwise nothing is written.
   */
  importSection(
    sourceBytes: ArrayBuffer,
    section: TransferableSection | readonly { end: number; start: number }[],
  ): { changedBytes: number } {
    this.assertLoaded();

    const destView = this.saveFile!.dataView;

    if (sourceBytes.byteLength !== destView.byteLength) {
      throw new Error(SECTION_IMPORT_SIZE_MISMATCH_MESSAGE);
    }

    const sourceValidation = validateRebirthSaveBytes(sourceBytes);

    if (!sourceValidation.isValid) {
      throw new Error(sourceValidation.message);
    }

    const ranges = "byteRanges" in section ? section.byteRanges : section;

    assertValidByteRanges(ranges, destView.byteLength);

    const knownSection = "byteRanges" in section ? section : findTransferableSectionByRanges(ranges);
    const masks = knownSection ? getTransferableSectionMasks(knownSection) : fullByteMasks(ranges);
    const srcView = new DataView(sourceBytes);

    return this.transaction(() => {
      let changedBytes = 0;

      for (const [offset, mask] of masks) {
        if (mask === 0) continue;

        const current = destView.getUint8(offset);
        const next = (current & ~mask) | (srcView.getUint8(offset) & mask);

        if (next !== current) {
          destView.setUint8(offset, next);
          changedBytes += 1;
        }
      }

      if (knownSection?.id === "queens-blood-flags") {
        syncQueensBloodCounter();
      }

      if (changedBytes > 0) {
        this.saveFile!.dirty = true;
      }

      this.invalidateDerivedState();

      return { changedBytes };
    });
  }

  private assertLoaded(): void {
    if (!this.saveFile || !this.saveFile.validation.isValid || !this.gameJson) {
      throw new Error("No valid FF7 Rebirth save is loaded.");
    }

    this.activate();
  }

  private assertItemInBounds(item: ItemInt): void {
    const view = this.saveFile?.dataView;

    if (!view || item.offset === undefined || item.dataType === "int64" || item.dataType === "uint64") {
      return;
    }

    assertInBounds(view, item.offset, dataTypeToLength(item.dataType));
  }

  private assertFlagInBounds(flag: ItemBitflag): void {
    const view = this.saveFile?.dataView;

    if (view) {
      assertInBounds(view, flag.offset, 1);
    }
  }

  private invalidateDerivedState(): void {
    this.experimentalProgressReport = undefined;
    invalidateInventoryCaches();
  }

  // ─── Phase 1: Completion Dashboard ────────────────────────────────────────

  getDashboardSummary(): DashboardSummary {
    this.assertLoaded();

    // World Intel completed flags per region
    const worldIntel = worldIntelRegions.map((region) => ({
      label: region.label,
      sectionId: region.sectionId,
      completed: region.completedFlags.filter((f) => getBitflag(f.offset, f.bit)).length,
      total: region.completedFlags.length,
    }));

    // Chocobo Stops (aggregate all regions into a single group each)
    let totalDiscovered = 0;
    let totalDiscoveredCompleted = 0;
    let totalRepaired = 0;
    let totalRepairedCompleted = 0;

    for (const region of chocoboStopRegions) {
      totalDiscovered += region.discoveredFlags.length;
      totalDiscoveredCompleted += region.discoveredFlags.filter((f) => getBitflag(f.offset, f.bit)).length;
      totalRepaired += region.repairedFlags.length;
      totalRepairedCompleted += region.repairedFlags.filter((f) => getBitflag(f.offset, f.bit)).length;
    }

    const chocoboStops = {
      discovered: {
        label: "Discovered",
        sectionId: "world-explorer",
        completed: totalDiscoveredCompleted,
        total: totalDiscovered,
      },
      repaired: {
        label: "Repaired",
        sectionId: "world-explorer",
        completed: totalRepairedCompleted,
        total: totalRepaired,
      },
    };

    // Queen's Blood
    const defeatedPlayersCounter = getInt(QUEENS_BLOOD_DEFEATED_OFFSET, "uint32");
    const qbFlaggedCount = queensBloodPlayerFlags.filter((f) => getBitflag(f.offset, f.bit)).length;
    const queensBlood = {
      defeatedPlayers: defeatedPlayersCounter,
      flagged: qbFlaggedCount,
      total: queensBloodPlayerFlags.length,
    };

    // Piano – 8 pieces: rank > 0 means played; rewards only exist for pieces 0-5
    let pianoPlayed = 0;
    let pianoRewardsClaimed = 0;
    const pianoRewardsTotal = PIANO_REWARD_COUNT; // only pieces 0-5 have rewards

    for (let i = 0; i < pianoPieces.length; i++) {
      const rank = getInt(PIANO_SCORE_BASE + i * PIANO_RECORD_LENGTH, "uint32");
      if (rank > 0) pianoPlayed++;
      if (i < pianoRewardsTotal) {
        const reward = pianoRewardFlag(i);
        if (getBitflag(reward.offset, reward.bit)) pianoRewardsClaimed++;
      }
    }

    const piano = {
      played: pianoPlayed,
      total: pianoPieces.length,
      rewardsClaimed: pianoRewardsClaimed,
      rewardsTotal: pianoRewardsTotal,
    };

    // Challenges per simulator
    const challengeGroups = challenges.map((simulator) => {
      let total = 0;
      let completed = 0;
      for (const type of simulator.types) {
        for (const c of type.challenges) {
          total++;
          if (readChallengeCompletion(c).complete) completed++;
        }
      }
      return { label: simulator.name, sectionId: "challenges", completed, total };
    });

    // Enemy Intel – entry (bit 0) and assessed (bit 1) per enemy
    let enemyEntries = 0;
    let enemyAssessed = 0;
    for (const enemy of enemies) {
      const base = enemyIntelBase(enemy.index);
      if (getBitflag(base, 0)) enemyEntries++;
      if (getBitflag(base, 1)) enemyAssessed++;
    }

    return {
      worldIntel,
      chocoboStops,
      queensBlood,
      piano,
      challenges: challengeGroups,
      enemyIntel: { entries: enemyEntries, assessed: enemyAssessed, total: enemies.length },
    };
  }

  // ─── Phase 3: Save Diff ────────────────────────────────────────────────────

  getChallengeRecords(): ChallengeRecord[] {
    this.assertLoaded();

    return challenges.flatMap((simulator) =>
      simulator.types.flatMap((type) =>
        type.challenges.map((challenge) => {
          const record = readChallengeCompletion(challenge);

          return {
            ...record,
            id: `${simulator.name}/${type.name}/${challenge.recordIndex}`,
            completionBit: challenge.completionBit,
            completionIndex: challenge.completionIndex,
            members: challenge.members,
            name: challenge.name,
            recordIndex: challenge.recordIndex,
            simulator: simulator.name,
            type: type.name,
          };
        }),
      ),
    );
  }

  getEnemyIntelRecords(): EnemyIntelRecord[] {
    this.assertLoaded();

    return enemies.map((enemy, index) => {
      const entry = this.readEnemyIntelFlag(enemy.index, "entry");
      const assessed = this.readEnemyIntelFlag(enemy.index, "assessed");
      const staggered = this.readEnemyIntelFlag(enemy.index, "staggered");
      const limitBreakLanded = this.readEnemyIntelFlag(enemy.index, "limitBreakLanded");
      const partCrippled = this.readEnemyIntelFlag(enemy.index, "partCrippled");
      const skillLearned = this.readEnemyIntelFlag(enemy.index, "skillLearned");
      const { label, name, number } = splitEnemyIntelLabel(enemy.name, index);

      return {
        assessed,
        defeated: getInt(enemyIntelBase(enemy.index) + 0x4, "uint16"),
        entry,
        hasCombatNotes: staggered || limitBreakLanded || partCrippled || skillLearned,
        id: index,
        index: enemy.index,
        label,
        limitBreakLanded,
        name,
        number,
        partCrippled,
        skillLearned,
        staggered,
        state: assessed ? "assessed" : entry ? "entry" : "missing",
      };
    });
  }

  setEnemyIntelState(enemyIndex: number, state: EnemyIntelState): void {
    this.assertLoaded();
    this.transaction(() => this.writeEnemyIntelState(enemyIndex, state));
  }

  private writeEnemyIntelState(enemyIndex: number, state: EnemyIntelState): void {
    switch (state) {
      case "assessed":
        this.writeEnemyIntelFlag(enemyIndex, "entry", true);
        this.writeEnemyIntelFlag(enemyIndex, "assessed", true);
        break;
      case "entry":
        this.writeEnemyIntelFlag(enemyIndex, "entry", true);
        this.writeEnemyIntelFlag(enemyIndex, "assessed", false);
        break;
      case "missing":
        this.writeEnemyIntelFlag(enemyIndex, "assessed", false);
        this.writeEnemyIntelFlag(enemyIndex, "entry", false);
        break;
    }
  }

  setEnemyIntelFlag(enemyIndex: number, flagKey: EnemyIntelFlagKey, checked: boolean): void {
    this.assertLoaded();

    this.transaction(() => {
      if (flagKey === "assessed" && checked) {
        this.writeEnemyIntelFlag(enemyIndex, "entry", true);
      }

      if (flagKey === "entry" && !checked) {
        this.writeEnemyIntelFlag(enemyIndex, "assessed", false);
      }

      this.writeEnemyIntelFlag(enemyIndex, flagKey, checked);
    });
  }

  setEnemyDefeatedCount(enemyIndex: number, count: number): void {
    this.assertLoaded();

    this.writeInt(
      {
        offset: enemyIntelBase(enemyIndex) + 0x4,
        type: "variable",
        dataType: "uint16",
        min: 0,
        max: 9999,
      },
      clamp(count, 0, 9999),
    );
  }

  applyEnemyIntelBulk(enemyIndexes: readonly number[], action: "assessed" | "clear" | "entry"): number {
    this.assertLoaded();

    return this.transaction(() => this.writeEnemyIntelBulk(enemyIndexes, action));
  }

  private writeEnemyIntelBulk(enemyIndexes: readonly number[], action: "assessed" | "clear" | "entry"): number {
    let changed = 0;
    const uniqueIndexes = [...new Set(enemyIndexes)];

    for (const enemyIndex of uniqueIndexes) {
      const beforeEntry = this.readEnemyIntelFlag(enemyIndex, "entry");
      const beforeAssessed = this.readEnemyIntelFlag(enemyIndex, "assessed");

      if (action === "assessed") {
        this.writeEnemyIntelFlag(enemyIndex, "entry", true);
        this.writeEnemyIntelFlag(enemyIndex, "assessed", true);
      } else if (action === "entry") {
        this.writeEnemyIntelFlag(enemyIndex, "entry", true);
      } else {
        this.writeEnemyIntelFlag(enemyIndex, "assessed", false);
        this.writeEnemyIntelFlag(enemyIndex, "entry", false);
      }

      const afterEntry = this.readEnemyIntelFlag(enemyIndex, "entry");
      const afterAssessed = this.readEnemyIntelFlag(enemyIndex, "assessed");
      if (beforeEntry !== afterEntry || beforeAssessed !== afterAssessed) {
        changed += 1;
      }
    }

    return changed;
  }

  private readEnemyIntelFlag(enemyIndex: number, flagKey: EnemyIntelFlagKey): boolean {
    const flag = enemyIntelFlags[flagKey];

    return getBitflag(enemyIntelBase(enemyIndex) + flag.offsetShift, flag.bit);
  }

  private writeEnemyIntelFlag(enemyIndex: number, flagKey: EnemyIntelFlagKey, checked: boolean): void {
    const flag = enemyIntelFlags[flagKey];
    const item = {
      type: "bitflags" as const,
      flags: [{ offset: enemyIntelBase(enemyIndex) + flag.offsetShift, bit: flag.bit, label: flagKey }],
    };

    this.writeBitflag(item, item.flags[0], checked);
  }

  snapshot(): ArrayBuffer {
    this.assertLoaded();
    return this.export({ markClean: false });
  }

  /**
   * Changed bytes that no line of `diffAgainstBuffer` stands for, as ranges. Some
   * features (party, Gilgamesh replay, experimental values) write mostly there.
   */
  getUnnamedChanges(other: ArrayBuffer): UnnamedChanges {
    this.assertLoaded();

    const mine = this.saveFile!.dataView;
    const theirs = new DataView(other);
    const named = new Set<number>();

    try {
      for (const section of this.getFeatureSections()) {
        if (section.kind === "schema" || section.kind === "active-party") diffWalkItems(section.items ?? [], mine, theirs, named);
      }
    } finally {
      setActiveDataView(mine);
    }

    const length = Math.min(mine.byteLength, theirs.byteLength);
    const mineWords = new Uint32Array(mine.buffer, 0, length >> 2);
    const theirWords = new Uint32Array(other, 0, length >> 2);
    const ranges: UnnamedChanges["ranges"] = [];
    let bytes = 0;

    for (let word = 0; word < mineWords.length; word += 1) {
      if (mineWords[word] === theirWords[word]) continue;

      for (let offset = word * 4; offset < word * 4 + 4; offset += 1) {
        if (mine.getUint8(offset) === theirs.getUint8(offset) || named.has(offset)) continue;

        const last = ranges.at(-1);

        bytes += 1;
        if (last && offset - last.end < 0x10) last.end = offset + 1;
        else ranges.push({ end: offset + 1, start: offset });
      }
    }

    return { bytes, ranges };
  }

  diffAgainstBuffer(other: ArrayBuffer): DiffResult {
    this.assertLoaded();

    const myView = this.saveFile!.dataView;
    const otherView = new DataView(other);
    const result: DiffResult = [];
    const sections = this.getFeatureSections();

    try {
      for (const section of sections) {
        if (section.kind !== "schema" || !section.items?.length) continue;
        const changes = diffWalkItems(section.items, myView, otherView);
        if (changes.length > 0) {
          result.push({ sectionId: section.id, sectionLabel: section.label, changes });
        }
      }
    } finally {
      // Restore this editor's DataView as active after any hooked reads.
      setActiveDataView(myView);
    }

    return result;
  }
}

/** Any file name will do: size and header say more, and backups must open too. */
export function validateRebirthSave(_filename: string, buffer: ArrayBuffer): SaveFile["validation"] {
  return validateRebirthSaveBytes(buffer);
}

/** Validates save contents only (size and header), independent of the filename. */
export function validateRebirthSaveBytes(buffer: ArrayBuffer): SaveFile["validation"] {
  if (buffer.byteLength === 0) {
    return invalid("empty");
  }

  if (buffer.byteLength < REBIRTH_SAVE_SIZE) {
    return invalid("truncated");
  }

  if (buffer.byteLength > REBIRTH_SAVE_SIZE) {
    return invalid("oversized");
  }

  const header = new Uint8Array(buffer, 0, REBIRTH_SAVE_HEADER.length);

  if (REBIRTH_SAVE_HEADER.some((byte, index) => header[index] !== byte)) {
    return invalid("invalidHeader");
  }

  return { isValid: true };
}

function invalid(code: SaveValidationCode): SaveFile["validation"] {
  return { code, isValid: false, message: SAVE_VALIDATION_MESSAGES[code] };
}

function fullByteMasks(ranges: readonly { end: number; start: number }[]): Map<number, number> {
  const masks = new Map<number, number>();

  for (const range of ranges) {
    for (let offset = range.start; offset < range.end; offset += 1) {
      masks.set(offset, 0xff);
    }
  }

  return masks;
}

function sameBytes(buffer: ArrayBuffer, view: DataView): boolean {
  const left = new Uint8Array(buffer);
  const right = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);

  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function enemyIntelBase(enemyIndex: number): number {
  return ENEMY_INTEL_BASE + enemyIndex * ENEMY_INTEL_RECORD_LENGTH;
}

function challengeProgressionOffset(challenge: ChallengeDefinition): number {
  return CHALLENGE_PROGRESS_BASE + challenge.completionIndex;
}

function challengeRecordOffset(challenge: ChallengeDefinition): number {
  return CHALLENGE_RECORD_BASE + challenge.recordIndex * CHALLENGE_RECORD_LENGTH;
}

function readChallengeCompletion(challenge: ChallengeDefinition): Omit<
  ChallengeRecord,
  "completionBit" | "completionIndex" | "id" | "members" | "name" | "recordIndex" | "simulator" | "type"
> {
  const recordOffset = challengeRecordOffset(challenge);
  const recordProgressByte = getInt(recordOffset, "uint8");
  const headlineComplete = getBitflag(challengeProgressionOffset(challenge), challenge.completionBit);
  const difficulties = challengeDifficulties.map((difficulty) => {
    const rawTime = getInt(recordOffset + difficulty.timeShift, "uint32");
    const hasTime = rawTime > 0 && rawTime !== CHALLENGE_UNSET_TIME;

    return {
      completed: Boolean(recordProgressByte & (1 << difficulty.bit)) || hasTime,
      key: difficulty.key,
      label: difficulty.label,
      rawTime,
      timeSeconds: hasTime ? rawTime : undefined,
    };
  });
  const recordComplete = difficulties.some((difficulty) => difficulty.completed);
  const bestTimeSeconds = difficulties
    .map((difficulty) => difficulty.timeSeconds)
    .filter((time): time is number => typeof time === "number")
    .toSorted((a, b) => a - b)[0];
  const reachedBattleRaw = getInt(recordOffset + 0x2, "int8");

  return {
    bestTimeSeconds,
    complete: headlineComplete || recordComplete,
    difficulties,
    displayedCompletedDifficulty: getInt(recordOffset + 0x1, "uint8"),
    headlineComplete,
    reachedBattle: reachedBattleRaw >= 0 ? reachedBattleRaw + 1 : 0,
    recordComplete,
    recordProgressByte,
  };
}

function splitEnemyIntelLabel(label: string, fallbackIndex: number): { label: string; name: string; number: string } {
  const match = label.match(/^(\d+)\s+(.+)$/u);

  if (!match) {
    return {
      label,
      name: label,
      number: String(fallbackIndex + 1).padStart(3, "0"),
    };
  }

  return {
    label,
    name: match[2],
    number: match[1],
  };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, Math.round(value)));
}

function findSectionByName(items: readonly Item[], name: string): ItemSection | undefined {
  for (const item of items) {
    if (item.type === "section" && item.name === name) {
      return item as ItemSection;
    }

    if ("items" in item && Array.isArray((item as { items?: Item[] }).items)) {
      const nested = findSectionByName((item as { items: Item[] }).items, name);

      if (nested) {
        return nested;
      }
    }
  }

  return undefined;
}

function isNumericVariableItem(item: Item): item is ItemInt {
  return item.type === "variable" && item.dataType !== "boolean" && item.dataType !== "string";
}

/**
 * Reads a numeric schema item from `view`, honoring bit/nibble/bitfield
 * extraction, operations, and `overrideGetInt` hooks (e.g. `gil`, `outfit-*`).
 */
function readDiffInt(view: DataView, item: ItemInt): number {
  if (item.id && utilsExists("overrideGetInt")) {
    setActiveDataView(view);
    const overridden = runHook<[boolean, number | undefined]>("overrideGetInt", item);

    if (overridden?.[0]) {
      return Number(overridden[1] ?? 0);
    }
  }

  return getInt(
    item.offset,
    item.dataType as Exclude<ItemInt["dataType"], "int64" | "uint64" | "string">,
    {
      bigEndian: item.bigEndian,
      binary: item.binary,
      binaryCodedDecimal: item.binaryCodedDecimal,
      bit: item.bit,
      operations: item.operations,
    },
    view,
  );
}

/** Recursively walk schema items and collect diffs between two DataViews. */
function diffWalkItems(
  items: Item[],
  myView: DataView,
  otherView: DataView,
  /** Collects the bytes that the returned changes stand for. */
  named?: Set<number>,
): import("../../core/model").FieldDiff[] {
  const changes: import("../../core/model").FieldDiff[] = [];

  for (const item of items) {
    if (item.type === "bitflags") {
      const bf = item as ItemBitflags;
      for (const flag of bf.flags) {
        if (flag.disabled || flag.hidden) continue;
        const myBit = (myView.getUint8(flag.offset) >> flag.bit) & 1;
        const otherBit = (otherView.getUint8(flag.offset) >> flag.bit) & 1;
        if (myBit !== otherBit) {
          named?.add(flag.offset);
          changes.push({
            label: flag.label ?? `bit@0x${flag.offset.toString(16)}:${flag.bit}`,
            oldValue: otherBit === 1,
            newValue: myBit === 1,
          });
        }
      }
    } else if (isNumericVariableItem(item)) {
      const vi = item;
      if (vi.dataType === "int64" || vi.dataType === "uint64") {
        continue;
      }
      try {
        const myVal = readDiffInt(myView, vi);
        const otherVal = readDiffInt(otherView, vi);
        if (myVal !== otherVal) {
          if (named) nameBytes(vi, named);
          changes.push({
            label: (vi as unknown as { name?: string }).name ?? `int@0x${vi.offset.toString(16)}`,
            itemId: (vi as unknown as { id?: string }).id,
            oldValue: otherVal,
            newValue: myVal,
          });
        }
      } catch {
        // skip items that throw (e.g. out-of-bounds)
      }
    } else if ("items" in item && Array.isArray((item as unknown as { items: Item[] }).items)) {
      const nested = diffWalkItems((item as unknown as { items: Item[] }).items, myView, otherView, named);
      changes.push(...nested);
    }
  }

  return changes;
}

function nameBytes(item: ItemInt, named: Set<number>): void {
  // An outfit choice is stored as one bit per outfit, away from the field itself.
  if (item.id?.startsWith("outfit-")) {
    outfits[item.id.slice("outfit-".length)]?.forEach((outfit) => named.add(outfit.offset));
    return;
  }

  for (let shift = 0; shift < dataTypeToLength(item.dataType); shift += 1) {
    named.add(item.offset + shift);
  }
}

export const rebirthTemplate = template;
