// Party formation analysis over the 2026-06 controlled save captures.
//
// Saves 1-4: normal mode (Cloud locked as leader), saves 5-9: hard mode.
// Expected values below come from the capture notes in the chat/README.
//
// Usage: node scripts/partyAnalysis2026.mjs
// Writes findings to output/party-analysis/.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "output", "party-analysis");
mkdirSync(OUT_DIR, { recursive: true });

const CHAR = { cloud: 0, barret: 1, tifa: 2, aerith: 3, red: 4, yuffie: 5, cait: 6, zack: 7, sephiroth: 8 };
const NAMES = ["Cloud", "Barret", "Tifa", "Aerith", "RedXIII", "Yuffie", "CaitSith", "Zack", "Sephiroth"];

// Expected ACTIVE formation (slot order) per save, from the capture notes.
const saves = [
  { n: 1, active: [0, 2, 5], presets: [[0, 2, 5], [0, 1, 3], [0, 1, 2]], activePreset: 1 },
  { n: 2, active: [0, 2, 3], presets: [[0, 2, 3], [0, 1, 3], [0, 1, 2]], activePreset: 1 },
  { n: 3, active: [0, 4, 3], presets: [[0, 4, 3], [0, 1, 3], [0, 1, 2]], activePreset: 1 },
  { n: 4, active: [0, 1, 3], presets: [[0, 4, 3], [0, 1, 3], [0, 1, 2]], activePreset: 2 },
  { n: 5, active: [0, 5, 3], presets: [[0, 5, 3], [0, 1, 4], [2, 3, 5]], activePreset: 1 },
  { n: 6, active: [0, 4, 3], presets: [[0, 4, 3], [0, 1, 4], [2, 3, 5]], activePreset: 1 },
  { n: 7, active: [2, 4, 3], presets: [[2, 4, 3], [0, 1, 4], [2, 3, 5]], activePreset: 1 },
  { n: 8, active: [1, 0, 5], presets: [[1, 0, 5], [0, 1, 4], [2, 3, 5]], activePreset: 1 },
  { n: 9, active: [0, 4, 5], presets: [[0, 4, 5], [2, 3, 5], [0, 4, 1]], activePreset: 1 },
];

function loadSave(n) {
  const name = `ff7rebirth${String(n).padStart(3, "0")}.sav`;
  return readFileSync(path.join(ROOT, "saves", name));
}

console.time("load");
for (const save of saves) save.buf = loadSave(save.n);
console.timeEnd("load");
const LEN = saves[0].buf.length;

const report = [];
function log(line = "") {
  report.push(line);
  console.log(line);
}

// ── Part A: pairwise diff stats ────────────────────────────────────────────────
log("# Part A: pairwise diff runs (adjacent captures)");
const pairs = [[1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [8, 9]];
const pairDiffs = {};

for (const [a, b] of pairs) {
  const A = saves.find((s) => s.n === a).buf;
  const B = saves.find((s) => s.n === b).buf;
  const runs = [];
  let runStart = -1;

  for (let i = 0; i <= LEN; i++) {
    const differs = i < LEN && A[i] !== B[i];
    if (differs && runStart === -1) runStart = i;
    if (!differs && runStart !== -1) {
      runs.push({ start: runStart, len: i - runStart });
      runStart = -1;
    }
  }

  pairDiffs[`${a}-${b}`] = runs;
  const total = runs.reduce((sum, r) => sum + r.len, 0);
  log(`saves ${a}->${b}: ${runs.length} runs, ${total} differing bytes`);
}
writeFileSync(path.join(OUT_DIR, "pair-runs.json"), JSON.stringify(pairDiffs, null, 1));

// Detailed dump for small pairs (full byte values, with 8 bytes context)
function dumpPair(a, b, maxRuns = 400) {
  const A = saves.find((s) => s.n === a).buf;
  const B = saves.find((s) => s.n === b).buf;
  const runs = pairDiffs[`${a}-${b}`];
  const lines = [];
  for (const run of runs.slice(0, maxRuns)) {
    const s = Math.max(0, run.start - 4);
    const e = Math.min(LEN, run.start + run.len + 4);
    const hexA = Buffer.from(A.subarray(s, e)).toString("hex").replace(/(..)/g, "$1 ");
    const hexB = Buffer.from(B.subarray(s, e)).toString("hex").replace(/(..)/g, "$1 ");
    lines.push(`0x${run.start.toString(16).padStart(7, "0")} len=${run.len}`);
    lines.push(`  old: ${hexA}`);
    lines.push(`  new: ${hexB}`);
  }
  if (runs.length > maxRuns) lines.push(`... ${runs.length - maxRuns} more runs omitted`);
  writeFileSync(path.join(OUT_DIR, `diff-${a}-${b}.txt`), lines.join("\n"));
}
for (const [a, b] of pairs) dumpPair(a, b);

// ── Part B: offsets matching the expected ACTIVE formation in ALL 9 saves ─────
log("\n# Part B: active-formation matches across ALL saves (slot order)");

function scanTriples(expectedFor, stride) {
  const matches = [];
  const first = saves[0];
  const exp0 = expectedFor(first);
  const span = 2 * stride;

  outer: for (let off = 0; off + span < LEN; off++) {
    if (first.buf[off] !== exp0[0] || first.buf[off + stride] !== exp0[1] || first.buf[off + span] !== exp0[2]) continue;
    for (let s = 1; s < saves.length; s++) {
      const exp = expectedFor(saves[s]);
      const buf = saves[s].buf;
      if (buf[off] !== exp[0] || buf[off + stride] !== exp[1] || buf[off + span] !== exp[2]) continue outer;
    }
    matches.push(off);
  }
  return matches;
}

for (const stride of [1, 2, 4, 8, 16]) {
  const hits = scanTriples((s) => s.active, stride);
  log(`stride ${stride}: ${hits.length} offsets match active formation in all 9 saves`);
  for (const off of hits.slice(0, 60)) log(`  0x${off.toString(16)}`);
  if (hits.length > 60) log(`  ... ${hits.length - 60} more`);
}

// Set-order-insensitive variant (members may be stored sorted/unordered)
log("\n# Part B2: active-membership matches (any order within 3 bytes, stride 1)");
{
  const matches = [];
  const expSets = saves.map((s) => [...s.active].sort((x, y) => x - y).join(","));
  outer: for (let off = 0; off + 2 < LEN; off++) {
    for (let s = 0; s < saves.length; s++) {
      const buf = saves[s].buf;
      const trio = [buf[off], buf[off + 1], buf[off + 2]];
      if (trio.some((v) => v > 8)) continue outer;
      if (trio.sort((x, y) => x - y).join(",") !== expSets[s]) continue outer;
    }
    matches.push(off);
  }
  log(`stride 1 set-match: ${matches.length} offsets`);
  for (const off of matches.slice(0, 60)) log(`  0x${off.toString(16)}`);
}

// ── Part C: preset content rows ────────────────────────────────────────────────
log("\n# Part C: preset rows (slot order) across ALL saves");
for (let p = 0; p < 3; p++) {
  for (const stride of [1, 2, 4]) {
    const hits = scanTriples((s) => s.presets[p], stride);
    log(`preset ${p + 1} stride ${stride}: ${hits.length} offsets`);
    for (const off of hits.slice(0, 40)) log(`  0x${off.toString(16)}`);
    if (hits.length > 40) log(`  ... ${hits.length - 40} more`);
  }
}

// ── Part D: active preset index (only save 4 uses preset 2) ───────────────────
log("\n# Part D: candidate active-preset-index bytes");
{
  const candidates = [];
  const s4 = saves.find((s) => s.n === 4).buf;
  const others = saves.filter((s) => s.n !== 4).map((s) => s.buf);

  // Bytes that hold one constant value in every preset-1 save and a different
  // value in save 4. Constrain via the 3->4 diff to keep this cheap.
  for (const run of pairDiffs["3-4"]) {
    for (let off = run.start; off < run.start + run.len; off++) {
      const ref = others[0][off];
      if (others.every((buf) => buf[off] === ref) && s4[off] !== ref) {
        candidates.push({ off, preset1Value: ref, preset2Value: s4[off] });
      }
    }
  }
  log(`bytes constant across all preset-1 saves but different in save 4: ${candidates.length}`);
  for (const c of candidates.slice(0, 80)) {
    log(`  0x${c.off.toString(16)}: preset1=${c.preset1Value} (0x${c.preset1Value.toString(16)}), preset2=${c.preset2Value} (0x${c.preset2Value.toString(16)})`);
  }
  writeFileSync(path.join(OUT_DIR, "preset-index-candidates.json"), JSON.stringify(candidates, null, 1));
}

// ── Part E: leader byte (S7 leader=Tifa(2), S8 leader=Barret(1), rest Cloud) ──
log("\n# Part E: candidate leader bytes");
{
  const candidates = [];
  for (let off = 0; off < LEN; off++) {
    let ok = true;
    for (const s of saves) {
      if (s.buf[off] !== s.active[0]) { ok = false; break; }
    }
    if (ok) candidates.push(off);
  }
  log(`bytes equal to expected leader in all 9 saves: ${candidates.length}`);
  for (const off of candidates.slice(0, 60)) log(`  0x${off.toString(16)}`);
  writeFileSync(path.join(OUT_DIR, "leader-candidates.json"), JSON.stringify(candidates.slice(0, 5000)));
}

// ── Part F: validate the structures claimed by partyFormation.ts ──────────────
log("\n# Part F: existing parser claims vs captures");
{
  const SLOT_MAP = 0x122ef8;
  log("slot map at 0x122ef8 (char->slot, 9 bytes):");
  for (const s of saves) {
    const bytes = [...s.buf.subarray(SLOT_MAP, SLOT_MAP + 9)];
    const derived = [16, 16, 16];
    bytes.forEach((slot, ch) => { if (slot < 3) derived[slot] = ch; });
    const match = derived.join(",") === s.active.join(",") ? "MATCH" : "MISMATCH";
    log(`  save ${s.n}: [${bytes.map((b) => b === 0xff ? "--" : b).join(" ")}] -> active ${derived.map((c) => NAMES[c] ?? "Empty").join("/")} expected ${s.active.map((c) => NAMES[c]).join("/")} ${match}`);
  }

  for (const ctx of [{ base: 0xe0000, label: "ctx0" }, { base: 0xe05c0, label: "ctx1" }, { base: 0xe0b80, label: "ctx2" }]) {
    log(`context ${ctx.label} at 0x${ctx.base.toString(16)} (+0x184 primary, +0x18c current, +0x195 active[3], +0x1a4 reserve[6]):`);
    for (const s of saves) {
      const primary = s.buf[ctx.base + 0x184];
      const current = s.buf[ctx.base + 0x18c];
      const active = [...s.buf.subarray(ctx.base + 0x195, ctx.base + 0x195 + 3)];
      const reserve = [...s.buf.subarray(ctx.base + 0x1a4, ctx.base + 0x1a4 + 6)];
      log(`  save ${s.n}: primary=${primary} current=${current} active=[${active.join(",")}] reserve=[${reserve.join(",")}]`);
    }
  }

  log("global primary at 0x450c0:");
  log(`  ${saves.map((s) => `s${s.n}=${s.buf[0x450c0]}`).join(" ")} (expected leaders: ${saves.map((s) => s.active[0]).join(",")})`);

  for (const off of [0x8512c5, 0x851885]) {
    log(`scene row at 0x${off.toString(16)} (4 bytes):`);
    log(`  ${saves.map((s) => `s${s.n}=[${[...s.buf.subarray(off, off + 4)].join(",")}]`).join(" ")}`);
  }
}

writeFileSync(path.join(OUT_DIR, "report.txt"), report.join("\n"));
console.log(`\nwritten to ${OUT_DIR}`);
