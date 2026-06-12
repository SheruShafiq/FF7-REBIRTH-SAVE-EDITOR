// Gilgamesh Island phase analysis over the 2026-06-12 captures.
//
// Phase chain (one save per phase):
//   12 arrival (gate not touched)
//   13 gate entered, gauntlet unlocked (+ party noise: Aerith healed/swapped
//      for Barret, "Always Max Damage" enabled)
//   14 fight 1 won (Titan + Bahamut)
//   15 fight 2 won (Odin + Alexander)
//   16 fight 3 won (Phoenix + Kujata), fast-travelled back to Genji gate
//   17 walked up to Gilgamesh (fight not initiated)
//   18 Gilgamesh defeated, rewards + cutscenes done
//
// Outputs per-pair diff dumps and a per-offset trajectory table for all
// non-noise bytes, grouped into regions.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "output", "gilgamesh-analysis");
mkdirSync(OUT, { recursive: true });

const PHASES = [12, 13, 14, 15, 16, 17, 18];
const saves = new Map();
for (const n of PHASES) {
  saves.set(n, readFileSync(path.join(ROOT, "saves", "Gilgamesh Saves", `ff7rebirth${String(n).padStart(3, "0")}.sav`)));
}
const LEN = saves.get(12).length;

// Proven noise families (from the ticket-1 investigation).
const NOISE_RANGES = [
  { label: "playtime/header", start: 0x3c20, end: 0x3e00 },
  { label: "header-hash", start: 0x48e80, end: 0x48e90 },
  { label: "counter-word", start: 0x48ff0, end: 0x48ff8 },
  { label: "global-transform", start: 0x10e200, end: 0x10e400 }, // position floats; party block inside handled separately
  { label: "counter-word", start: 0x138254, end: 0x13825c },
  { label: "counter-word", start: 0x2728f4, end: 0x2728fc },
  { label: "counter-word", start: 0x2c6674, end: 0x2c667c },
  { label: "counter-word", start: 0x2db5d4, end: 0x2db5dc },
  { label: "counter-word", start: 0x2f0534, end: 0x2f053c },
  { label: "counter-word", start: 0x3442b4, end: 0x3442bc },
  { label: "counter-word", start: 0x550314, end: 0x55031c },
  { label: "counter-word", start: 0x69f914, end: 0x69f91c },
  { label: "counter-word", start: 0x6b4874, end: 0x6b487c },
  { label: "counter-word", start: 0x1365548, end: 0x1365550 },
];

function isChecksumRecord(offset) {
  if (offset < 0x1574ad0 || offset > 0x15d0000) return false;
  const rel = (offset - 0x1574ad8 + 0x2450 * 100) % 0x2450;
  return rel < 16;
}

function noiseLabel(offset) {
  const range = NOISE_RANGES.find((r) => offset >= r.start && offset < r.end);
  if (range) return range.label;
  if (isChecksumRecord(offset)) return "checksum-record";
  return null;
}

// Party / character-stat regions: real changes in 12->13 (heal + swap +
// streamlined-progression toggle). Track them separately so they can be
// verified rather than blindly ignored.
const PARTY_RANGES = [
  { label: "party-global-status", start: 0x10e218, end: 0x10e228 },
  { label: "party-slot-maps", start: 0x122ef8, end: 0x122f11 },
  { label: "party-leader", start: 0x450c0, end: 0x450c4 },
  { label: "party-ctx0", start: 0xe0180, end: 0xe01c0 },
  { label: "party-ctx1", start: 0xe0740, end: 0xe0780 },
  { label: "party-ctx2", start: 0xe0d00, end: 0xe0d40 },
];

function partyLabel(offset) {
  const range = PARTY_RANGES.find((r) => offset >= r.start && offset < r.end);
  return range ? range.label : null;
}

// ── pairwise diffs ─────────────────────────────────────────────────────────────
const pairRuns = new Map();
console.log("# pairwise diffs");
for (let i = 0; i < PHASES.length - 1; i++) {
  const [a, b] = [PHASES[i], PHASES[i + 1]];
  const A = saves.get(a);
  const B = saves.get(b);
  const runs = [];
  let runStart = -1;
  for (let off = 0; off <= LEN; off++) {
    const differs = off < LEN && A[off] !== B[off];
    if (differs && runStart === -1) runStart = off;
    if (!differs && runStart !== -1) {
      runs.push({ start: runStart, len: off - runStart });
      runStart = -1;
    }
  }
  pairRuns.set(`${a}-${b}`, runs);
  const noise = runs.filter((r) => noiseLabel(r.start)).length;
  const party = runs.filter((r) => !noiseLabel(r.start) && partyLabel(r.start)).length;
  const rest = runs.length - noise - party;
  console.log(`${a}->${b}: ${runs.length} runs (${noise} noise, ${party} party, ${rest} other), ${runs.reduce((s, r) => s + r.len, 0)} bytes`);

  const lines = [];
  for (const run of runs) {
    const label = noiseLabel(run.start) || partyLabel(run.start);
    if (label) continue;
    const s = Math.max(0, run.start - 6);
    const e = Math.min(LEN, run.start + run.len + 6);
    lines.push(`0x${run.start.toString(16).padStart(7, "0")} len=${run.len}`);
    lines.push(`  old: ${Buffer.from(A.subarray(s, e)).toString("hex").replace(/(..)/g, "$1 ")}`);
    lines.push(`  new: ${Buffer.from(B.subarray(s, e)).toString("hex").replace(/(..)/g, "$1 ")}`);
  }
  writeFileSync(path.join(OUT, `diff-${a}-${b}.txt`), lines.join("\n"));
}

// ── trajectory table ───────────────────────────────────────────────────────────
// Every offset that differs in any pair and is not noise gets a row with its
// value at each phase.
const interesting = new Set();
for (const runs of pairRuns.values()) {
  for (const run of runs) {
    for (let off = run.start; off < run.start + run.len; off++) {
      if (!noiseLabel(off)) interesting.add(off);
    }
  }
}

console.log(`\n${interesting.size} non-noise offsets change somewhere in the chain`);

// Group adjacent offsets into ranges (gap <= 3) for readability.
const sortedOffsets = [...interesting].sort((a, b) => a - b);
const groups = [];
let group = null;
for (const off of sortedOffsets) {
  if (group && off - group.end <= 3) {
    group.end = off + 1;
  } else {
    group = { start: off, end: off + 1 };
    groups.push(group);
  }
}
console.log(`${groups.length} grouped ranges`);

const tableLines = [];
for (const g of groups) {
  const label = partyLabel(g.start) ? ` [${partyLabel(g.start)}]` : "";
  tableLines.push(`\n0x${g.start.toString(16).padStart(7, "0")}-0x${(g.end - 1).toString(16)}${label} (len ${g.end - g.start})`);
  for (const n of PHASES) {
    const bytes = Buffer.from(saves.get(n).subarray(g.start, g.end)).toString("hex").replace(/(..)/g, "$1 ");
    tableLines.push(`  s${n}: ${bytes}`);
  }
}
writeFileSync(path.join(OUT, "trajectories.txt"), tableLines.join("\n"));

// Region histogram (64KB buckets) of grouped ranges, to see where state lives.
const buckets = new Map();
for (const g of groups) {
  const bucket = Math.floor(g.start / 0x10000) * 0x10000;
  buckets.set(bucket, (buckets.get(bucket) || 0) + (g.end - g.start));
}
console.log("\n# changed non-noise bytes per 64KB bucket");
for (const [bucket, count] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
  console.log(`0x${bucket.toString(16).padStart(7, "0")}: ${count}`);
}

console.log(`\nwritten to ${OUT}`);
