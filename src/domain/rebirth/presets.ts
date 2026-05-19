/**
 * Preset definitions for common completion goals.
 * Every apply() function writes through the editor's public API so that the
 * hook / dirty-flag chain stays intact.
 */

import type { RebirthSaveEditor } from "./RebirthSaveEditor";
import {
  chocoboStopRegions,
  queensBloodPlayerFlags,
  worldIntelRegions,
} from "./dashboardDefinitions";
import { challenges, pianoPieces } from "./resource";

export interface Preset {
  id: string;
  label: string;
  description: string;
  risk: "safe" | "guarded";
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
    id: `world-intel-completed-${region.label.toLowerCase().replace(/\s+/g, "-")}`,
    label: `World Intel Completed: ${region.label}`,
    description: `Marks all World Intel as completed in the ${region.label} region.`,
    risk: "safe" as const,
    apply: (editor: RebirthSaveEditor) => setAllFlags(editor, region.completedFlags, true),
  })),
  {
    id: "world-intel-all-completed",
    label: "All World Intel: Completed",
    description: "Marks every World Intel entry as completed across all regions.",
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
    label: "All Challenges: Completed",
    description:
      "Sets the completion flag for every challenge across all simulators. Guarded – score/record data is not modified.",
    risk: "guarded",
    apply: (editor) => setAllFlags(editor, allChallengeFlags(), true),
  },
];
