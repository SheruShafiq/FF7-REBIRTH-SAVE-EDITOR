// Gilgamesh Island phase revert engine.
//
// Built from the 2026-06-12 phase captures (see README ticket 3).
// The island's quest state is restored to a captured phase by:
//
// 1. Masked absolute writes of every island-local patch point (quest flags,
//    actor-state words, discovered markers, gate checkpoints, spawn records).
//    Only the bits that vary across the phase chain are touched.
// 2. uint32 delta adjustments for global accumulators that island events
//    incremented (relative to the *detected* current phase, because their
//    absolute values are user-specific).
//
// Party, inventory/materia (protorelics, fight rewards, AP), bestiary/codex
// records, and user settings are intentionally never touched.

import {
  GILGAMESH_COUNTER_POINTS,
  GILGAMESH_DETECTION_OFFSETS,
  GILGAMESH_PATCH_POINTS,
  GILGAMESH_PHASE_SAVE_IDS,
} from "./gilgameshPhaseData";

export interface GilgameshPhaseDefinition {
  /** Index into the per-phase value arrays. */
  index: number;
  id: string;
  label: string;
  description: string;
  /** Capture save number the phase values come from. */
  saveId: number;
}

/**
 * Phase targets exposed to users, verified in game on 2026-06-12:
 * - index 1 (gauntlet unlocked): probe-e — full gauntlet replay works.
 * - index 5 (before Gilgamesh): probe-f — Gilgamesh re-fight works.
 *
 * Index 0 (arrival) is intentionally NOT exposed: probe-g showed that
 * reverting backwards past the gate leaves the gauntlet initiation prompts
 * missing (transient gate-cutscene/objective state is not part of the
 * captured surface). Forward jumps (probe-h, index 4) worked but are not a
 * user-requested action.
 */
export const GILGAMESH_VERIFIED_TARGETS = [1, 5] as const;

export const GILGAMESH_PHASES: GilgameshPhaseDefinition[] = [
  {
    index: 0,
    id: "arrival",
    label: "Arrival",
    description: "Just arrived at Gilgamesh Island. The Genji gate has not been touched and the gauntlet is locked.",
    saveId: 12,
  },
  {
    index: 1,
    id: "gauntlet-unlocked",
    label: "Gauntlet unlocked",
    description: "The gate has been activated (protorelics surrendered) and all three summon gauntlet battles are available.",
    saveId: 13,
  },
  {
    index: 2,
    id: "fight-1-done",
    label: "After fight 1",
    description: "Titan & Bahamut Arisen defeated. Two gauntlet battles remain.",
    saveId: 14,
  },
  {
    index: 3,
    id: "fight-2-done",
    label: "After fight 2",
    description: "Odin & Alexander Arisen also defeated. One gauntlet battle remains.",
    saveId: 15,
  },
  {
    index: 4,
    id: "fight-3-done",
    label: "After fight 3",
    description: "Phoenix & Kujata Arisen also defeated. The path to Gilgamesh is open.",
    saveId: 16,
  },
  {
    index: 5,
    id: "before-gilgamesh",
    label: "Before Gilgamesh",
    description: "Standing in Gilgamesh's hall with the duel not yet initiated.",
    saveId: 17,
  },
  {
    index: 6,
    id: "complete",
    label: "Completed",
    description: "Gilgamesh defeated with all rewards and cutscenes done.",
    saveId: 18,
  },
];

export interface GilgameshPhaseDetection {
  /** Index of the best-matching phase, or null when no phase matches confidently. */
  detectedIndex: number | null;
  /** Matching detection points for the best phase. */
  bestMatches: number;
  totalPoints: number;
  /** Match count per phase index. */
  perPhase: number[];
}

export interface GilgameshPhaseRevertPreview {
  detection: GilgameshPhaseDetection;
  targetIndex: number;
  /** Patch-point bytes that would change. */
  byteChanges: number;
  /** Counter adjustments that would be applied (skipped when undetected). */
  counterAdjustments: { offset: number; current: number; next: number }[];
  countersSkipped: boolean;
  alreadyAtTarget: boolean;
}

export interface GilgameshPhaseRevertResult {
  bytesChanged: number;
  countersAdjusted: number;
  countersSkipped: boolean;
  detectedIndex: number | null;
  targetIndex: number;
}

export interface GilgameshPhaseRevertOptions {
  /**
   * Write even when the current phase cannot be detected confidently. Counter
   * adjustments are still skipped in that case (they are relative to the
   * detected phase). Only pass this after an explicit user confirmation.
   */
  allowUnknownPhase?: boolean;
}

/** Error message when the current phase is not detected and allowUnknownPhase was not passed. */
export const GILGAMESH_UNKNOWN_PHASE_MESSAGE =
  "The current Gilgamesh Island phase could not be detected confidently, so nothing was changed. Confirm the unknown-phase revert explicitly to continue.";

/** Error message when a patch point or counter lies outside the loaded save. */
export const GILGAMESH_OUT_OF_RANGE_MESSAGE =
  "This save is too small for the Gilgamesh phase data, so nothing was changed.";

const DETECTION_SET = new Set(GILGAMESH_DETECTION_OFFSETS);
const MIN_DETECTION_RATIO = 0.9;
const MIN_DETECTION_LEAD = 2;

export function detectGilgameshPhase(view: DataView): GilgameshPhaseDetection {
  const detectionPoints = GILGAMESH_PATCH_POINTS.filter((point) => DETECTION_SET.has(point.offset));
  const perPhase = GILGAMESH_PHASES.map(() => 0);

  for (const point of detectionPoints) {
    // Detection is read-only, so a too-small buffer simply fails to match.
    if (point.offset >= view.byteLength) continue;
    const current = view.getUint8(point.offset) & point.mask;

    point.values.forEach((value, phase) => {
      if ((value & point.mask) === current) {
        perPhase[phase] += 1;
      }
    });
  }

  let best = 0;
  for (let i = 1; i < perPhase.length; i++) {
    if (perPhase[i] > perPhase[best]) best = i;
  }

  const sorted = [...perPhase].sort((a, b) => b - a);
  const confident =
    detectionPoints.length > 0 &&
    perPhase[best] >= detectionPoints.length * MIN_DETECTION_RATIO &&
    (sorted.length < 2 || perPhase[best] - sorted[1] >= MIN_DETECTION_LEAD);

  return {
    detectedIndex: confident ? best : null,
    bestMatches: perPhase[best] ?? 0,
    totalPoints: detectionPoints.length,
    perPhase,
  };
}

export function previewGilgameshPhaseRevert(view: DataView, targetIndex: number): GilgameshPhaseRevertPreview {
  assertPhaseIndex(targetIndex);
  assertPatchSurfaceInRange(view);

  const detection = detectGilgameshPhase(view);
  let byteChanges = 0;

  for (const point of GILGAMESH_PATCH_POINTS) {
    const current = view.getUint8(point.offset);
    const next = (current & ~point.mask) | (point.values[targetIndex] & point.mask);
    if (next !== current) byteChanges += 1;
  }

  const countersSkipped = detection.detectedIndex === null;
  const counterAdjustments: GilgameshPhaseRevertPreview["counterAdjustments"] = [];

  if (!countersSkipped) {
    for (const counter of GILGAMESH_COUNTER_POINTS) {
      const delta = counter.values[targetIndex] - counter.values[detection.detectedIndex!];
      if (delta === 0) continue;
      const current = view.getUint32(counter.offset, true);
      counterAdjustments.push({ offset: counter.offset, current, next: Math.max(0, current + delta) });
    }
  }

  return {
    detection,
    targetIndex,
    byteChanges,
    counterAdjustments,
    countersSkipped,
    alreadyAtTarget: detection.detectedIndex === targetIndex && byteChanges === 0,
  };
}

export function applyGilgameshPhaseRevert(
  view: DataView,
  targetIndex: number,
  options: GilgameshPhaseRevertOptions = {},
): GilgameshPhaseRevertResult {
  assertPhaseIndex(targetIndex);

  // Both checks run before the first write so a refusal never leaves a
  // half-reverted island behind.
  const preview = previewGilgameshPhaseRevert(view, targetIndex);

  if (preview.detection.detectedIndex === null && !options.allowUnknownPhase) {
    throw new Error(GILGAMESH_UNKNOWN_PHASE_MESSAGE);
  }

  let bytesChanged = 0;

  for (const point of GILGAMESH_PATCH_POINTS) {
    const current = view.getUint8(point.offset);
    const next = (current & ~point.mask) | (point.values[targetIndex] & point.mask);

    if (next !== current) {
      view.setUint8(point.offset, next);
      bytesChanged += 1;
    }
  }

  for (const adjustment of preview.counterAdjustments) {
    view.setUint32(adjustment.offset, adjustment.next, true);
  }

  return {
    bytesChanged,
    countersAdjusted: preview.counterAdjustments.length,
    countersSkipped: preview.countersSkipped,
    detectedIndex: preview.detection.detectedIndex,
    targetIndex,
  };
}

function assertPatchSurfaceInRange(view: DataView): void {
  const outOfRange =
    GILGAMESH_PATCH_POINTS.some((point) => point.offset < 0 || point.offset >= view.byteLength) ||
    GILGAMESH_COUNTER_POINTS.some((counter) => counter.offset < 0 || counter.offset + 4 > view.byteLength);

  if (outOfRange) {
    throw new RangeError(GILGAMESH_OUT_OF_RANGE_MESSAGE);
  }
}

function assertPhaseIndex(index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= GILGAMESH_PHASES.length) {
    throw new Error(`Unknown Gilgamesh phase index: ${index}`);
  }
}

export { GILGAMESH_PHASE_SAVE_IDS };
