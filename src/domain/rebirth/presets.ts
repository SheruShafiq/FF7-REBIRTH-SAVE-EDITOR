/**
 * Preset definitions for common completion goals.
 * Every apply() function writes through the editor's public API so that the
 * hook / dirty-flag chain stays intact.
 */

import { getBitflag, getInt } from "../../core/byteOps";
import type { ItemBitflags } from "../../core/types";
import type { RebirthSaveEditor } from "./RebirthSaveEditor";
import {
  EXCAVATION_CHIP_DROPS,
  EXCAVATION_CHIP_ITEM_TYPE,
  QUEENS_BLOOD_DEFEATED_OFFSET,
  RESETTABLE_WORLD_INTEL_CATEGORIES,
  chocoboStopRegions,
  queensBloodPlayerFlags,
  separateEntryFlags,
  worldIntelCategory,
  worldIntelRegions,
  type FlagRef,
  type WorldIntelRegion,
} from "./dashboardDefinitions";
import { syncQueensBloodCounter } from "./queensBlood";
import { challenges, itemList, pianoPieces } from "./resource";
import { CHALLENGE_PROGRESS_BASE, challengeQuestFlag, PIANO_REWARD_COUNT, pianoRewardFlag } from "./saveLayout";

export type PresetCategory = "complete" | "reset";

export interface PresetPreviewChange {
  label: string;
  /** Optional translation key the UI can use instead of the raw label. */
  i18nKey?: string;
  before: number | boolean;
  after: number | boolean;
}

export interface PresetPreview {
  changes: PresetPreviewChange[];
  /** Flags already in the target state that the preset will not touch. */
  alreadyApplied: number;
}

export interface Preset {
  id: string;
  label: string;
  description: string;
  risk: "safe" | "guarded";
  /** "reset" presets clear progress and are listed separately. Defaults to "complete". */
  category?: PresetCategory;
  /** Returns the exact flag/counter changes this preset would make right now. */
  preview?: (editor: RebirthSaveEditor) => PresetPreview;
  /** Applies the preset atomically: if any write fails, the save is restored. */
  apply: (editor: RebirthSaveEditor) => void;
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/** Write all flags in an array through the editor's public writeBitflag (keeps hooks and dirty tracking). */
function setAllFlags(
  editor: RebirthSaveEditor,
  flags: { offset: number; bit: number }[],
  checked: boolean,
): void {
  // Group flags by byte so each write sees a minimal ItemBitflags for its byte.
  const groups = new Map<number, { offset: number; bit: number }[]>();
  for (const flag of flags) {
    if (!groups.has(flag.offset)) groups.set(flag.offset, []);
    groups.get(flag.offset)!.push(flag);
  }

  for (const flagGroup of groups.values()) {
    const item: ItemBitflags = {
      type: "bitflags",
      flags: flagGroup.map((f) => ({ offset: f.offset, bit: f.bit, label: "" })),
    };
    for (const flag of item.flags) {
      editor.writeBitflag(item, flag, checked);
    }
  }
}

/** Collect all flags from all chocobo stop regions. */
function allChocoboFlags(type: "discovered" | "repaired") {
  return chocoboStopRegions.flatMap((r) => (type === "discovered" ? r.discoveredFlags : r.repairedFlags));
}

/** Collect all challenge completion flags, with the second one of the challenges that belong to a quest. */
function allChallengeFlags(): FlagRef[] {
  return challenges.flatMap((sim) =>
    sim.types.flatMap((t) =>
      t.challenges.flatMap((c) => {
        const label = `${sim.name} › ${c.name}`;
        const questFlag = challengeQuestFlag(c);
        return [
          { offset: CHALLENGE_PROGRESS_BASE + c.completionIndex, bit: c.completionBit, label },
          ...(questFlag ? [{ ...questFlag, label: `${label} (Play Log)` }] : []),
        ];
      }),
    ),
  );
}

/** Build a preview of which flags actually change when forced to `target`. */
function previewFlagChanges(
  flags: { offset: number; bit: number; label: string }[],
  target: boolean,
): PresetPreview {
  const changes: PresetPreviewChange[] = [];
  let alreadyApplied = 0;

  for (const flag of flags) {
    const current = getBitflag(flag.offset, flag.bit);
    if (current === target) {
      alreadyApplied += 1;
    } else {
      changes.push({ label: flag.label, before: current, after: target });
    }
  }

  return { changes, alreadyApplied };
}

function setQueensBloodWins(editor: RebirthSaveEditor, defeated: boolean): void {
  setAllFlags(editor, queensBloodPlayerFlags, defeated);
  syncQueensBloodCounter();
}

/** Ranks in the save: 0 not played, 1 C, 2 B, 3 A, 4 ★. */
const PIANO_TOP_RANK = 4;

function piecesBelowTopRank(editor: RebirthSaveEditor): number[] {
  return pianoPieces.map((_, index) => index).filter((index) => Number(editor.read(`pianoRank-${index}`)) < PIANO_TOP_RANK);
}

function worldIntelRegionSlug(label: string): string {
  return label.toLowerCase().replace(/\s+/g, "-");
}

/** Completed flags in a region that a preset may set or clear: the scenes in the world follow them. */
function flagOnlyRegionFlags(region: WorldIntelRegion): FlagRef[] {
  return region.completedFlags.filter((flag) => {
    const category = worldIntelCategory(flag.label);
    return category !== undefined && RESETTABLE_WORLD_INTEL_CATEGORIES.includes(category);
  });
}

/**
 * What the completion presets may set right now. A Classified hunt appears only after its entry is
 * unlocked; completing it before that is not counted and could cost its reward.
 */
function completableRegionFlags(region: WorldIntelRegion): FlagRef[] {
  return flagOnlyRegionFlags(region).filter((flag) => {
    if (worldIntelCategory(flag.label) !== "classified") return true;
    const entry = separateEntryFlags[region.label]?.find((candidate) => candidate.label === flag.label);
    return entry !== undefined && getBitflag(entry.offset, entry.bit);
  });
}

interface ExcavationSite {
  flag: FlagRef;
  chipIndices: number[];
}

/** Excavation Intel sites in a region, each paired with the chips it buries. */
function regionExcavationSites(region: WorldIntelRegion): ExcavationSite[] {
  return region.completedFlags
    .filter((flag) => worldIntelCategory(flag.label) === "excavation")
    .map((flag) => ({ flag, chipIndices: EXCAVATION_CHIP_DROPS[flag.label] ?? [] }));
}

function chipName(index: number): string {
  return itemList.find((entry) => entry.index === index)?.name ?? `Item 0x${index.toString(16)}`;
}

/** Inventory slots currently holding the given Transmuter Chips. */
function ownedChipSlots(editor: RebirthSaveEditor, chipIndices: number[]): { index: number; quantity: number; slot: number }[] {
  const { items } = editor.getInventorySnapshot();
  const owned: { index: number; quantity: number; slot: number }[] = [];

  for (const index of chipIndices) {
    const entry = items.find((slot) => slot.index === index && slot.type === EXCAVATION_CHIP_ITEM_TYPE);
    if (entry && entry.quantity > 0) {
      owned.push({ index: entry.index, quantity: entry.quantity, slot: entry.slot });
    }
  }

  return owned;
}

function previewExcavationReset(editor: RebirthSaveEditor, sites: ExcavationSite[]): PresetPreview {
  const preview = previewFlagChanges(sites.map((site) => site.flag), false);

  for (const site of sites) {
    const owned = new Map(ownedChipSlots(editor, site.chipIndices).map((entry) => [entry.index, entry]));

    for (const chipIndex of site.chipIndices) {
      const entry = owned.get(chipIndex);
      if (entry) {
        preview.changes.push({ label: `Remove — ${chipName(chipIndex)}`, before: entry.quantity, after: 0 });
      } else {
        preview.alreadyApplied += 1;
      }
    }
  }

  return preview;
}

function applyExcavationReset(editor: RebirthSaveEditor, sites: ExcavationSite[]): void {
  setAllFlags(editor, sites.map((site) => site.flag), false);

  const chipIndices = sites.flatMap((site) => site.chipIndices);
  // Snapshot once; slots are fixed positions, so deleting one never renumbers another.
  for (const { slot } of ownedChipSlots(editor, chipIndices)) {
    editor.deleteInventoryEntry({ kind: "generic", slot });
  }
}

// ─── Preset catalogue ────────────────────────────────────────────────────────

const presetDefinitions: Preset[] = [
  // ── Chocobo Stops ──────────────────────────────────────────────────────────
  {
    id: "chocobo-stops-all-discovered",
    label: "All Chocobo Stops: Discovered",
    description: "Marks every Chocobo Stop in all regions as discovered.",
    risk: "safe",
    apply: (editor) => setAllFlags(editor, allChocoboFlags("discovered"), true),
  },
  {
    id: "chocobo-stops-all-repaired",
    label: "All Chocobo Stops: Repaired",
    description: "Marks every Chocobo Stop in all regions as repaired.",
    risk: "safe",
    apply: (editor) => setAllFlags(editor, allChocoboFlags("repaired"), true),
  },
  {
    id: "chocobo-stops-all-complete",
    label: "All Chocobo Stops: Discovered + Repaired",
    description: "Sets both discovered and repaired flags for every stop in all regions.",
    risk: "safe",
    apply: (editor) => {
      setAllFlags(editor, allChocoboFlags("discovered"), true);
      setAllFlags(editor, allChocoboFlags("repaired"), true);
    },
  },

  // ── World Intel ─────────────────────────────────────────────────────────────
  // Expedition, Chocobo, Excavation and Phenomenon (Protorelic) stay out: their
  // scenes, chocobos and chips do not follow the flag, and players got stuck when
  // only the flag was changed.
  ...worldIntelRegions
    .map((region) => ({ region, flags: flagOnlyRegionFlags(region) }))
    .filter(({ flags }) => flags.length > 0)
    .map(({ region }): Preset => ({
      id: `world-intel-completed-${worldIntelRegionSlug(region.label)}`,
      label: `World Intel Completed Flags: ${region.label}`,
      description: `Marks Activation, Moogle, Divine, Fiend, and Classified intel in the ${region.label} region as completed. Classified hunts the save has not unlocked yet are left out, so that their reward is not lost. Expedition, Chocobo, Excavation, and Phenomenon (Protorelic) intel are left out, because marking them alone can block quests or cost you their rewards.`,
      risk: "guarded",
      preview: () => previewFlagChanges(completableRegionFlags(region), true),
      apply: (editor) => setAllFlags(editor, completableRegionFlags(region), true),
    })),
  {
    id: "world-intel-all-completed",
    label: "All World Intel: Completed Flags",
    description:
      "Marks Activation, Moogle, Divine, Fiend, and Classified intel in every region as completed. Classified hunts the save has not unlocked yet are left out, so that their reward is not lost. Expedition, Chocobo, Excavation, and Phenomenon (Protorelic) intel are left out, because marking them alone can block quests or cost you their rewards.",
    risk: "guarded",
    preview: () => previewFlagChanges(worldIntelRegions.flatMap(completableRegionFlags), true),
    apply: (editor) => setAllFlags(editor, worldIntelRegions.flatMap(completableRegionFlags), true),
  },

  // ── Queen's Blood ──────────────────────────────────────────────────────────
  {
    id: "qb-all-player-flags",
    label: "Queen's Blood: All Players Defeated",
    description:
      "Marks all 30 named Queen's Blood opponents as defeated and sets the win counter to match.",
    risk: "safe",
    apply: (editor) => setQueensBloodWins(editor, true),
  },

  // ── Piano ──────────────────────────────────────────────────────────────────
  {
    id: "piano-all-rewards",
    label: "Piano: All Rewards Claimed",
    description: "Claims the reward flag for all 6 piano pieces that have rewards.",
    risk: "safe",
    apply: (editor) => {
      setAllFlags(editor, Array.from({ length: PIANO_REWARD_COUNT }, (_, piece) => pianoRewardFlag(piece)), true);
    },
  },
  {
    id: "piano-all-s-rank",
    label: "Piano: All Pieces Top Rank (★)",
    description:
      "Gives all 8 piano pieces the top rank (★) with the lowest score for it. Pieces that already have it keep their score.",
    risk: "guarded",
    preview: (editor) => {
      const pieces = piecesBelowTopRank(editor);

      return {
        alreadyApplied: pianoPieces.length - pieces.length,
        changes: pieces.map((index) => ({
          label: pianoPieces[index].name,
          before: editor.read(`pianoRank-${index}`) === 0 ? 0 : Number(editor.read(`pianoScore-${index}`)),
          after: pianoPieces[index].scores[PIANO_TOP_RANK - 1],
        })),
      };
    },
    apply: (editor) => piecesBelowTopRank(editor).forEach((index) => editor.write(`pianoRank-${index}`, PIANO_TOP_RANK)),
  },

  // ── Challenges ─────────────────────────────────────────────────────────────
  {
    id: "challenges-all-completed",
    label: "All Challenges: Completed",
    description:
      "Marks every mapped challenge as completed, as the Play Log counts them. Guarded - completion times, difficulty records, rewards, and unlock requirements are not modified.",
    risk: "guarded",
    preview: () => previewFlagChanges(allChallengeFlags(), true),
    apply: (editor) => setAllFlags(editor, allChallengeFlags(), true),
  },

  // ── Reset operations ─────────────────────────────────────────────────────────
  // Resets clear progress flags so permanent overworld content can be replayed.
  // They write the same mapped surfaces as the completion presets above, but the
  // in-game result has not been verified yet, so every reset stays guarded and
  // region-scoped – no global "reset everything" operation.
  {
    id: "qb-reset-all",
    label: "Queen's Blood: Reset All Opponents",
    description:
      "Clears the defeated flag for all 30 named Queen's Blood opponents and sets the defeated-players counter to 0. Cards, decks, and rewards are not modified.",
    risk: "guarded",
    category: "reset",
    preview: () => {
      const preview = previewFlagChanges(queensBloodPlayerFlags, false);
      const counter = getInt(QUEENS_BLOOD_DEFEATED_OFFSET, "uint32");

      if (counter !== 0) {
        preview.changes.push({
          label: "Defeated players counter",
          i18nKey: "presets.preview.qbCounter",
          before: counter,
          after: 0,
        });
      } else {
        preview.alreadyApplied += 1;
      }

      return preview;
    },
    apply: (editor) => setQueensBloodWins(editor, false),
  },
  // Blanket per-region reset. Deliberately scoped to categories that are safe to
  // clear with flags alone. Expedition, Chocobo, and Phenomenon (Protorelic) are
  // excluded because replaying them needs scene-actor edits, not flag toggles –
  // clearing their flags softlocks the game on replay. Excavation has its own
  // reset (below) that also frees the dug Transmuter Chips. Regions with nothing
  // resettable (Meridian Ocean is Protorelic-only) get no reset preset.
  ...worldIntelRegions
    .map((region) => ({ region, flags: flagOnlyRegionFlags(region) }))
    .filter(({ flags }) => flags.length > 0)
    .map(({ region, flags }): Preset => ({
      id: `world-intel-reset-${worldIntelRegionSlug(region.label)}`,
      label: `World Intel Completed Flags Reset: ${region.label}`,
      description:
        `Clears the mapped Activation, Moogle, Divine, Fiend, and Classified completed flags in the ${region.label} region. Expedition, Chocobo, and Phenomenon (Protorelic) intel are excluded – a flag-only reset desyncs their scene actors and softlocks the game. Excavation intel has its own reset that also frees the dug Transmuter Chips. Discovery/entry flags, Chadley development state, quests, and rewards are not modified.`,
      risk: "guarded",
      category: "reset",
      preview: () => previewFlagChanges(flags, false),
      apply: (editor) => setAllFlags(editor, flags, false),
    })),
  // Excavation Intel reset: clears the excavation completed flag(s) AND removes
  // the Transmuter Chips buried at those sites, so the dig icons respawn in game.
  ...worldIntelRegions
    .map((region) => ({ region, sites: regionExcavationSites(region) }))
    .filter(({ sites }) => sites.length > 0)
    .map(({ region, sites }): Preset => ({
      id: `world-intel-excavation-reset-${worldIntelRegionSlug(region.label)}`,
      label: `Excavation Intel Reset: ${region.label}`,
      description:
        `Clears the mapped Excavation Intel completed flags in the ${region.label} region and removes the Transmuter Chips dug up there. The game hides an excavation site's dig icons while you still own its chips, so removing them is required for the site to reappear and be re-dug.`,
      risk: "guarded",
      category: "reset",
      preview: (editor) => previewExcavationReset(editor, sites),
      apply: (editor) => applyExcavationReset(editor, sites),
    })),
];

/**
 * Every preset applies inside an editor transaction: presets write many flags
 * (and may delete inventory rows), so a failure part-way restores the save
 * instead of leaving it half-applied.
 */
export const presets: Preset[] = presetDefinitions.map((preset) => ({
  ...preset,
  apply: (editor: RebirthSaveEditor) => editor.transaction(() => preset.apply(editor)),
}));
