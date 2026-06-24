import "../../core/prototype";

import { getBitflag, getInt, setActiveDataView, setBitflag, setInt } from "../../core/byteOps";
import {
  getCurrentGameJson,
  getItem,
  initializeEditorContext,
  notifyAfterSet,
  resetEditorContext,
  runHook,
  setEditorDataView,
  updateResources,
  utilsExists,
} from "../../core/editorContext";
import { clone } from "../../core/format";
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
} from "../../core/model";
import type { GameJson, Item, ItemBitflag, ItemBitflagChecked, ItemBitflags, ItemInt, ItemSection } from "../../core/types";
import {
  addInventoryEntry,
  bulkAdd,
  bulkAddCategories,
  deleteInventoryEntry,
  getInventorySnapshot,
  prioritizeCategory,
  type AddInventoryEntryOptions,
  type DeleteInventoryEntryOptions,
  type InventoryMutationResult,
} from "./bulkInventory";
import {
  QUEENS_BLOOD_DEFEATED_OFFSET,
  chocoboStopRegions,
  queensBloodPlayerFlags,
  worldIntelRegions,
} from "./dashboardDefinitions";
import {
  applyGilgameshResetCandidate,
  scanGilgameshGauntletDiagnostics,
  scanExperimentalProgress,
  scanPartyFormationDiagnostics,
  type DiagnosticsReferenceSave,
  type GauntletDiagnosticsReport,
  type GilgameshIslandState,
  type GilgameshResetCandidateResult,
  type PartyFormationDiagnosticsReport,
  writeExperimentalCandidate,
} from "./experimentalProgress";
import {
  applyGilgameshPhaseRevert,
  detectGilgameshPhase,
  previewGilgameshPhaseRevert,
  type GilgameshPhaseDetection,
  type GilgameshPhaseRevertPreview,
  type GilgameshPhaseRevertResult,
} from "./gilgameshPhases";
import * as hooks from "./hooks";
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
import { challenges, enemies, pianoPieces } from "./resource";
import template from "./template";

const VALID_FILE_NAME = /^ff7rebirth([0-9]+)\.sav$/i;
const ENEMY_INTEL_BASE_OFFSET = 0x450d0;
const ENEMY_INTEL_RECORD_SIZE = 0x10;
const CHALLENGE_PROGRESS_BASE_OFFSET = 0x44f79;
const CHALLENGE_RECORD_BASE_OFFSET = 0x4adf4;
const CHALLENGE_RECORD_SIZE = 0x40;
const CHALLENGE_UNSET_TIME = 0x7fffffff;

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
  private experimentalProgressReport?: ExperimentalProgressReport;

  async load(file: File): Promise<SaveFile> {
    return this.loadArrayBuffer(file.name, await file.arrayBuffer());
  }

  loadArrayBuffer(filename: string, buffer: ArrayBuffer): SaveFile {
    const validation = validateRebirthSave(filename, buffer);
    const workingBuffer = buffer.slice(0);
    const dataView = new DataView(workingBuffer);

    this.featureSections = undefined;
    this.experimentalProgressReport = undefined;

    this.saveFile = {
      filename,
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
    } else {
      resetEditorContext();
      setEditorDataView(dataView);
      this.gameJson = undefined;
    }

    return this.getSaveFile();
  }

  reset(): void {
    this.saveFile = undefined;
    this.gameJson = undefined;
    this.featureSections = undefined;
    this.experimentalProgressReport = undefined;
    resetEditorContext();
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

    const result = bulkAdd(options);

    if (result.added > 0 || result.updated > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  addInventoryEntry(options: AddInventoryEntryOptions): InventoryMutationResult {
    this.assertLoaded();

    const result = addInventoryEntry(options);

    if (result.added > 0 || result.updated > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  deleteInventoryEntry(options: DeleteInventoryEntryOptions): InventoryMutationResult {
    this.assertLoaded();

    const result = deleteInventoryEntry(options);

    if (result.deleted > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  prioritizeCategory(category: BulkAddOptions["category"]): { count: number } {
    this.assertLoaded();

    return prioritizeCategory(category);
  }

  validateInventorySafety(): InventorySafetyReport {
    this.assertLoaded();

    return validateRebirthInventorySafety(
      this.saveFile!.dataView,
      new DataView(this.saveFile!.originalBytes),
    );
  }

  getPartyFormation(): PartyFormationSnapshot {
    this.assertLoaded();

    return readPartyFormation(this.saveFile!.dataView);
  }

  applyPartyFormation(formation: readonly number[]): PartyFormationWriteResult {
    this.assertLoaded();

    const result = writePartyFormation(this.saveFile!.dataView, formation);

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

  getMateriaInventory(): MateriaInventoryRecord[] {
    this.assertLoaded();

    return getMateriaInventory(this.saveFile!.dataView);
  }

  previewApplyLoadout(profile: MateriaLoadoutProfile, targets: number[]): LoadoutApplyPlan {
    this.assertLoaded();

    return previewApplyLoadout(this.saveFile!.dataView, profile, targets);
  }

  applyLoadout(
    profile: MateriaLoadoutProfile,
    targets: number[],
    resolutions: Record<string, LoadoutConflictResolution> = {},
  ): LoadoutApplyResult {
    this.assertLoaded();

    const result = applyLoadout(this.saveFile!.dataView, profile, targets, resolutions);

    if (result.applied > 0 || result.created > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
      updateResources("equippableMateriaNames");
      updateResources("inventoryMateriaNames");
      updateResources("summons");
    }

    return result;
  }

  getExperimentalProgressReport(): ExperimentalProgressReport {
    this.assertLoaded();

    if (!this.experimentalProgressReport) {
      this.experimentalProgressReport = scanExperimentalProgress(this.getGameJson(), this.saveFile!.dataView);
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

  applyGilgameshPhaseRevert(targetIndex: number): GilgameshPhaseRevertResult {
    this.assertLoaded();

    const result = applyGilgameshPhaseRevert(this.saveFile!.dataView, targetIndex);

    if (result.bytesChanged > 0 || result.countersAdjusted > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  applyGilgameshResetCandidate(state: GilgameshIslandState = "retry"): GilgameshResetCandidateResult {
    this.assertLoaded();

    if (state === "gauntlet") {
      throw new Error("Full gauntlet reset is disabled pending diagnostics.");
    }

    const result = applyGilgameshResetCandidate(this.saveFile!.dataView, state);

    if (result.changed > 0) {
      this.saveFile!.dirty = true;
      this.invalidateDerivedState();
    }

    return result;
  }

  read(path: string): unknown {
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
    const prepared = this.prepareItem(item);
    const normalized = typeof value === "boolean" ? (value ? 1 : 0) : value;
    let isOverriden = false;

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

  readBitflags(item: ItemBitflags): ItemBitflagChecked[] {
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
    const prepared = this.prepareItem(item);
    let isOverriden = false;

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

  markClean(filename?: string): SaveFile {
    this.assertLoaded();

    if (filename) {
      this.saveFile!.filename = filename;
    }

    this.saveFile!.dirty = false;

    return this.getSaveFile();
  }

  clone(): RebirthSaveEditor {
    this.assertLoaded();

    const editor = new RebirthSaveEditor();
    const save = this.getSaveFile();

    editor.loadArrayBuffer(save.filename, clone(save.dataView.buffer) as ArrayBuffer);

    return editor;
  }

  // ─── Phase 4: Section Transfer ────────────────────────────────────────────

  /**
   * Copy byte ranges from `sourceBytes` into this editor's working buffer.
   * Only the specific byte ranges described by the `TransferableSection` are
   * written; the rest of the save is untouched.
   */
  importSection(sourceBytes: ArrayBuffer, byteRanges: { start: number; end: number }[]): void {
    this.assertLoaded();

    const srcView = new DataView(sourceBytes);
    const destView = this.saveFile!.dataView;

    for (const range of byteRanges) {
      const end = Math.min(range.end, srcView.byteLength, destView.byteLength);
      for (let offset = range.start; offset < end; offset++) {
        destView.setUint8(offset, srcView.getUint8(offset));
      }
    }

    this.saveFile!.dirty = true;
    this.invalidateDerivedState();
  }

  private assertLoaded(): void {
    if (!this.saveFile || !this.saveFile.validation.isValid || !this.gameJson) {
      throw new Error("No valid FF7 Rebirth save is loaded.");
    }
  }

  private invalidateDerivedState(): void {
    this.experimentalProgressReport = undefined;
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
    const pianoRewardsTotal = 6; // only pieces 0-5 have rewards

    for (let i = 0; i < pianoPieces.length; i++) {
      const rank = getInt(0xe12cc + i * 0x10, "uint32");
      if (rank > 0) pianoPlayed++;
      if (i < pianoRewardsTotal) {
        const rewardBitIndex = 6 + i;
        const rewardOffset = 0x45067 + Math.floor(rewardBitIndex / 8);
        const rewardBit = rewardBitIndex % 8;
        if (getBitflag(rewardOffset, rewardBit)) pianoRewardsClaimed++;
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

    if (flagKey === "assessed" && checked) {
      this.writeEnemyIntelFlag(enemyIndex, "entry", true);
    }

    if (flagKey === "entry" && !checked) {
      this.writeEnemyIntelFlag(enemyIndex, "assessed", false);
    }

    this.writeEnemyIntelFlag(enemyIndex, flagKey, checked);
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

  diffAgainstBuffer(other: ArrayBuffer): DiffResult {
    this.assertLoaded();

    const myView = this.saveFile!.dataView;
    const otherView = new DataView(other.slice(0));

    const result: DiffResult = [];
    const sections = this.getFeatureSections();

    for (const section of sections) {
      if (section.kind !== "schema" || !section.items?.length) continue;
      const changes = diffWalkItems(section.items, myView, otherView);
      if (changes.length > 0) {
        result.push({ sectionId: section.id, sectionLabel: section.label, changes });
      }
    }

    // Restore this editor's DataView as active after any reads
    setActiveDataView(myView);

    return result;
  }
}

export function validateRebirthSave(filename: string, buffer: ArrayBuffer): SaveFile["validation"] {
  if (!VALID_FILE_NAME.test(filename)) {
    return {
      isValid: false,
      message: 'Works with "ff7rebirth{xxx}.sav" files.',
    };
  }

  if (buffer.byteLength === 0) {
    return {
      isValid: false,
      message: "The save file is empty.",
    };
  }

  return { isValid: true };
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function enemyIntelBase(enemyIndex: number): number {
  return ENEMY_INTEL_BASE_OFFSET + enemyIndex * ENEMY_INTEL_RECORD_SIZE;
}

function challengeProgressionOffset(challenge: ChallengeDefinition): number {
  return CHALLENGE_PROGRESS_BASE_OFFSET + challenge.completionIndex;
}

function challengeRecordOffset(challenge: ChallengeDefinition): number {
  return CHALLENGE_RECORD_BASE_OFFSET + challenge.recordIndex * CHALLENGE_RECORD_SIZE;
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

/** Read a raw integer from a DataView without going through the hook chain. */
function readRawInt(view: DataView, item: ItemInt): number {
  const { offset, dataType, bigEndian } = item;
  const le = !bigEndian;
  switch (dataType) {
    case "bit":
    case "uint8":
    case "lower4":
    case "upper4":
      return view.getUint8(offset);
    case "int8":
      return view.getInt8(offset);
    case "uint16":
      return view.getUint16(offset, le);
    case "int16":
      return view.getInt16(offset, le);
    case "uint32":
      return view.getUint32(offset, le);
    case "int32":
      return view.getInt32(offset, le);
    case "float32":
      return view.getFloat32(offset, le);
    default:
      return 0;
  }
}

/** Recursively walk schema items and collect diffs between two DataViews. */
function diffWalkItems(
  items: Item[],
  myView: DataView,
  otherView: DataView,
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
        const myVal = readRawInt(myView, vi);
        const otherVal = readRawInt(otherView, vi);
        if (myVal !== otherVal) {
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
      const nested = diffWalkItems((item as unknown as { items: Item[] }).items, myView, otherView);
      changes.push(...nested);
    }
  }

  return changes;
}

export const rebirthTemplate = template;
