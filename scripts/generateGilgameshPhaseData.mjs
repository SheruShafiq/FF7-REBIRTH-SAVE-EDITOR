// Generates src/domain/rebirth/gilgameshPhaseData.ts from the phase captures
// in "saves/Gilgamesh Saves/" (ff7rebirth012-018.sav).
//
// Classification rules (see output/gilgamesh-analysis + README ticket 3):
// - Noise families (save counters, checksums, playtime, transforms) excluded.
// - User-owned state excluded: party, settings, inventory/materia table,
//   reward/key-item records, bestiary/codex bitmaps, battle statistics.
// - Enemy Intel (defeat counts, entry bits) and the Party Level excluded.
// - Global accumulators handled as uint32 counters (delta-applied at runtime).
// - Everything else that varies across the chain becomes a masked patch
//   point: mask = bits that differ between any two phases.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const PHASES = [12, 13, 14, 15, 16, 17, 18];

const saves = PHASES.map((n) => readFileSync(path.join(ROOT, "saves", "Gilgamesh Saves", `ff7rebirth${String(n).padStart(3, "0")}.sav`)));
const LEN = saves[0].length;

// Counters: global accumulators incremented by island events. Applied as
// uint32-LE deltas relative to the detected current phase.
// 0x4eec4 also rises on the island, but it is the player's Party Level experience.
const COUNTER_OFFSETS = [0x4104, 0x4144, 0x32b24];

const EXCLUDED_RANGES = [
  // noise families
  { label: "low-header/settings", start: 0x0, end: 0x4a00 },
  { label: "header-hash", start: 0x48e80, end: 0x48e90 },
  { label: "counter-word", start: 0x48ff0, end: 0x48ff8 },
  { label: "global-transform", start: 0x10e200, end: 0x10e400 },
  { label: "counter-word", start: 0x138254, end: 0x13825c },
  { label: "counter-word", start: 0x2728f4, end: 0x2728fc },
  { label: "counter-word", start: 0x2c6674, end: 0x2c667c },
  { label: "counter-word", start: 0x2db5d4, end: 0x2db5dc },
  { label: "counter-word", start: 0x2f0534, end: 0x2f053c },
  { label: "counter-word", start: 0x3442b4, end: 0x3442bc },
  { label: "counter-word", start: 0x550314, end: 0x55031c },
  { label: "counter-word", start: 0x621cd4, end: 0x621cdc },
  { label: "counter-word", start: 0x68a9b4, end: 0x68a9bc },
  { label: "counter-word", start: 0x69f914, end: 0x69f91c },
  { label: "counter-word", start: 0x6b4874, end: 0x6b487c },
  { label: "counter-word", start: 0x1365548, end: 0x1365550 },
  // user-owned state
  { label: "party-global", start: 0x10e218, end: 0x10e228 },
  { label: "party-slot-maps", start: 0x122ef8, end: 0x122f11 },
  { label: "party-leader", start: 0x450c0, end: 0x450c4 },
  { label: "enemy-intel", start: 0x450d0, end: 0x48f40 },
  { label: "party-level-experience", start: 0x4eec4, end: 0x4eec8 },
  { label: "party-ctx0", start: 0xe0180, end: 0xe01c0 },
  { label: "party-ctx1", start: 0xe0740, end: 0xe0780 },
  { label: "party-ctx2", start: 0xe0d00, end: 0xe0d40 },
  { label: "inventory-table", start: 0x4fa68, end: 0x57768 },
  { label: "reward-records", start: 0x63bc0, end: 0x63be0 },
  { label: "reward-records", start: 0xc2bc0, end: 0xc2bd0 },
  { label: "battle-stats/area-visits", start: 0xe3900, end: 0xe3f00 },
  { label: "world-float-drift", start: 0x114000, end: 0x115000 },
  { label: "codex-bitmaps", start: 0x13c0000, end: 0x13d0000 },
  { label: "enemy-records", start: 0x1570000, end: 0x15e0000 },
];

function isExcluded(offset) {
  return EXCLUDED_RANGES.some((r) => offset >= r.start && offset < r.end);
}

const counterSet = new Set(COUNTER_OFFSETS);

// Collect all offsets that differ between any two phases.
const patchPoints = [];
for (let off = 0; off < LEN; off++) {
  const v0 = saves[0][off];
  let varies = false;
  for (let s = 1; s < saves.length; s++) {
    if (saves[s][off] !== v0) { varies = true; break; }
  }
  if (!varies) continue;
  if (counterSet.has(off)) continue; // handled separately
  if (isExcluded(off)) continue;

  const values = saves.map((buf) => buf[off]);
  let mask = 0;
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      mask |= values[i] ^ values[j];
    }
  }
  patchPoints.push({ offset: off, mask, values });
}

const counterPoints = COUNTER_OFFSETS.map((off) => ({
  offset: off,
  values: saves.map((buf) => buf.readUInt32LE(off)),
}));

// Detection points: quest-flag region offsets are stable indicators (no float
// drift), island-specific, and unique per phase.
const detectionPoints = patchPoints.filter((p) => p.offset >= 0x44000 && p.offset < 0x48000);

console.log(`patch points: ${patchPoints.length}`);
console.log(`detection points: ${detectionPoints.length}`);
console.log(`counter points: ${counterPoints.map((c) => `0x${c.offset.toString(16)}=[${c.values.join(",")}]`).join(" ")}`);

// Sanity: every phase must be uniquely identified by detection points.
for (let a = 0; a < PHASES.length; a++) {
  for (let b = a + 1; b < PHASES.length; b++) {
    const differing = detectionPoints.filter((p) => (p.values[a] & p.mask) !== (p.values[b] & p.mask)).length;
    if (differing === 0) {
      throw new Error(`phases ${PHASES[a]} and ${PHASES[b]} are indistinguishable by detection points`);
    }
  }
}
console.log("all phases pairwise distinguishable by detection points");

const lines = [];
lines.push("// AUTO-GENERATED by scripts/generateGilgameshPhaseData.mjs — do not edit by hand.");
lines.push("// Source: phase captures saves/Gilgamesh Saves/ff7rebirth012-018.sav (2026-06-12).");
lines.push("// See README ticket 3 for the capture descriptions.");
lines.push("");
lines.push("export interface GilgameshPatchPoint {");
lines.push("  offset: number;");
lines.push("  /** Bits that vary across the phase chain; other bits are preserved. */");
lines.push("  mask: number;");
lines.push("  /** Byte value per phase (index = phase index). */");
lines.push("  values: number[];");
lines.push("}");
lines.push("");
lines.push("export interface GilgameshCounterPoint {");
lines.push("  offset: number;");
lines.push("  /** uint32-LE accumulator value per phase, applied as a delta. */");
lines.push("  values: number[];");
lines.push("}");
lines.push("");
lines.push("export const GILGAMESH_PHASE_SAVE_IDS = [12, 13, 14, 15, 16, 17, 18] as const;");
lines.push("");
lines.push("export const GILGAMESH_PATCH_POINTS: GilgameshPatchPoint[] = [");
for (const p of patchPoints) {
  lines.push(`  { offset: 0x${p.offset.toString(16)}, mask: 0x${p.mask.toString(16)}, values: [${p.values.map((v) => `0x${v.toString(16)}`).join(", ")}] },`);
}
lines.push("];");
lines.push("");
lines.push("export const GILGAMESH_COUNTER_POINTS: GilgameshCounterPoint[] = [");
for (const c of counterPoints) {
  lines.push(`  { offset: 0x${c.offset.toString(16)}, values: [${c.values.join(", ")}] },`);
}
lines.push("];");
lines.push("");
lines.push("/** Offsets in the quest-flag region used to detect the save's current phase. */");
lines.push("export const GILGAMESH_DETECTION_OFFSETS: number[] = [");
lines.push(`  ${detectionPoints.map((p) => `0x${p.offset.toString(16)}`).join(", ")},`);
lines.push("];");
lines.push("");

writeFileSync(path.join(ROOT, "src", "domain", "rebirth", "gilgameshPhaseData.ts"), lines.join("\n"));
console.log("written src/domain/rebirth/gilgameshPhaseData.ts");
