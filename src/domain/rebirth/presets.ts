/**
 * Preset definitions for common completion goals.
 * Every apply() function writes through the editor's public API so that the
 * hook / dirty-flag chain stays intact.
 */

import { getBitflag, getInt } from "../../core/byteOps";
import type { RebirthSaveEditor } from "./RebirthSaveEditor";
import {
  QUEENS_BLOOD_DEFEATED_OFFSET,
  chocoboStopRegions,
  queensBloodPlayerFlags,
  worldIntelRegions,
} from "./dashboardDefinitions";
import { challenges, pianoPieces } from "./resource";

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
  apply: (editor: RebirthSaveEditor) => void;
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/** Write all flags in an array using the editor's public writeBitflag. */
function setAllFlags(
  editor: RebirthSaveEditor,
  flags: { offset: number; bit: number }[],
  checked: boolean,
): void {
  // We write raw using the underlying byteOps-aware approach via writeInt proxy.
  // Use the editor's internal write by constructing minimal ItemBitflags objects.
  const groups = new Map<string, { offset: number; bit: number }[]>();
  for (const flag of flags) {
    const key = `${flag.offset}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(flag);
  }

  for (const [, flagGroup] of groups) {
    const fakeItem = {
      type: "bitflags" as const,
      flags: flagGroup.map((f) => ({ offset: f.offset, bit: f.bit, label: "" })),
    };
    for (const flag of flagGroup) {
      const fakeFlag = { offset: flag.offset, bit: flag.bit, label: "" };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (editor as any).writeBitflag(fakeItem, fakeFlag, checked);
    }
  }
}

/** Collect all flags from all chocobo stop regions. */
function allChocoboFlags(type: "discovered" | "repaired") {
  return chocoboStopRegions.flatMap((r) => (type === "discovered" ? r.discoveredFlags : r.repairedFlags));
}

/** Collect all World Intel completed flags across all regions. */
function allWorldIntelFlags() {
  return worldIntelRegions.flatMap((r) => r.completedFlags);
}

/** Collect all challenge completion flags. */
function allChallengeFlags() {
  return challenges.flatMap((sim) =>
    sim.types.flatMap((t) =>
      t.challenges.map((c) => ({ offset: 0x44f79 + c.completionIndex, bit: c.completionBit })),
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

function writeQueensBloodDefeatedCounter(editor: RebirthSaveEditor, value: number): void {
  editor.writeInt(
    { offset: QUEENS_BLOOD_DEFEATED_OFFSET, type: "variable", dataType: "uint32", min: 0 },
    value,
  );
}

function worldIntelRegionSlug(label: string): string {
  return label.toLowerCase().replace(/\s+/g, "-");
}

// ─── Preset catalogue ────────────────────────────────────────────────────────

export const presets: Preset[] = [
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
  ...worldIntelRegions.map((region) => ({
    id: `world-intel-completed-${worldIntelRegionSlug(region.label)}`,
    label: `World Intel Completed Flags: ${region.label}`,
    description: `Sets the mapped World Intel completed flags in the ${region.label} region. Does not write Chadley Materia Development, combat simulator prerequisites, quests, discovery flags, or rewards.`,
    risk: "safe" as const,
    apply: (editor: RebirthSaveEditor) => setAllFlags(editor, region.completedFlags, true),
  })),
  {
    id: "world-intel-all-completed",
    label: "All World Intel: Completed Flags",
    description:
      "Sets every mapped World Intel completed flag across all regions. Does not write Chadley Materia Development, combat simulator prerequisites, quests, discovery flags, or rewards.",
    risk: "safe",
    apply: (editor) => setAllFlags(editor, allWorldIntelFlags(), true),
  },

  // ── Queen's Blood ──────────────────────────────────────────────────────────
  {
    id: "qb-all-player-flags",
    label: "Queen's Blood: All Players Defeated (flags only)",
    description:
      "Sets the per-player defeated flag for all 30 named Queen's Blood opponents. Does not modify the running total counter.",
    risk: "safe",
    apply: (editor) => setAllFlags(editor, queensBloodPlayerFlags, true),
  },

  // ── Piano ──────────────────────────────────────────────────────────────────
  {
    id: "piano-all-rewards",
    label: "Piano: All Rewards Claimed",
    description: "Claims the reward flag for all 6 piano pieces that have rewards.",
    risk: "safe",
    apply: (editor) => {
      for (let i = 0; i < 6; i++) {
        const bitIndex = 6 + i;
        const offset = 0x45067 + Math.floor(bitIndex / 8);
        const bit = bitIndex % 8;
        const fakeItem = { type: "bitflags" as const, flags: [{ offset, bit, label: "" }] };
        const fakeFlag = { offset, bit, label: "" };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (editor as any).writeBitflag(fakeItem, fakeFlag, true);
      }
    },
  },
  {
    id: "piano-all-s-rank",
    label: "Piano: All Pieces S Rank",
    description:
      "Sets the rank for all 8 piano pieces to S rank (value 3). This is a guarded operation – the game may re-evaluate rank based on score history.",
    risk: "guarded",
    apply: (editor) => {
      for (let i = 0; i < pianoPieces.length; i++) {
        editor.write(`pianoRank-${i}`, 3);
      }
    },
  },

  // ── Challenges ─────────────────────────────────────────────────────────────
  {
    id: "challenges-all-completed",
    label: "All Challenges: Headline Flags",
    description:
      "Sets the headline progression flag for every mapped challenge. Guarded - completion times, difficulty records, rewards, and unlock requirements are not modified.",
    risk: "guarded",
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
    apply: (editor) => {
      setAllFlags(editor, queensBloodPlayerFlags, false);
      writeQueensBloodDefeatedCounter(editor, 0);
    },
  },
  ...worldIntelRegions.map((region): Preset => ({
    id: `world-intel-reset-${worldIntelRegionSlug(region.label)}`,
    label: `World Intel Completed Flags Reset: ${region.label}`,
    description:
      `Clears every mapped World Intel completed flag in the ${region.label} region. Discovery/entry flags, Chadley development state, quests, and rewards are not modified.`,
    risk: "guarded",
    category: "reset",
    preview: () => previewFlagChanges(region.completedFlags, false),
    apply: (editor) => setAllFlags(editor, region.completedFlags, false),
  })),
];
