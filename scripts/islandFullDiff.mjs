/**
 * islandFullDiff.mjs
 * 5-way comparison: save14, save19, save20, save21, save26
 * For every byte that changed save20→save21 (stable diff),
 * check whether save14/save19 share the save20 value (meaning
 * the change is Gilgamesh-event specific) and whether save26
 * still has the save21 value (meaning our patch is missing it).
 *
 * Also scans save14 vs save26 in known island-specific ranges to
 * find additional bytes that need resetting.
 *
 * Usage:  node scripts/islandFullDiff.mjs
 */
import { readFileSync } from "fs";

const s14 = readFileSync("saves/ff7rebirth014.sav");
const s19 = readFileSync("saves/ff7rebirth019.sav");
const s20 = readFileSync("saves/ff7rebirth020.sav");
const s21 = readFileSync("saves/ff7rebirth021.sav");
const s26 = readFileSync("saves/ff7rebirth026.sav");

function hex2(n) { return n.toString(16).padStart(2, "0").toUpperCase(); }
function hexOff(n) { return "0x" + n.toString(16).padStart(7, "0"); }

// ── Step 1: collect the stable s20→s21 diffs ──────────────────────────────
const VOLATILE_S20_S21 = [
  [0x000000, 0x003bff],
  [0x003c30, 0x003dff],
  [0x0048ff, 0x0048ff],
  [0x10e200, 0x10e3e7],
  [0x0621c0, 0x0621ff],
];
function isVol(off) {
  for (const [lo, hi] of VOLATILE_S20_S21) if (off >= lo && off <= hi) return true;
  return false;
}

const stableDiffs = [];
for (let i = 0; i < Math.min(s20.length, s21.length); i++) {
  if (s20[i] !== s21[i] && !isVol(i)) stableDiffs.push(i);
}

// ── Step 2: analyse each stable diff across all 5 saves ───────────────────
console.log(`\n═══ STEP 1: All ${stableDiffs.length} stable s20→s21 diffs (5-way check) ═══\n`);
console.log("  Offset      s14   s19   s20   s21   s26   |  consistent_pre?  s26=s21?  NEEDS_PATCH?");
console.log("  ─────────   ───   ───   ───   ───   ───   |  ──────────────   ────────  ────────────");

const NEEDS_PATCH = [];   // bytes missing from our current patch list

for (const off of stableDiffs) {
  const v14 = s14[off] ?? "??";
  const v19 = s19[off] ?? "??";
  const v20 = s20[off];
  const v21 = s21[off];
  const v26 = s26[off] ?? "??";

  // "consistent_pre" = s14 and s19 both equal s20 (truly island-event-specific)
  const consistentPre = (v14 === v20 && v19 === v20);
  // s26 still has the beaten value
  const s26isS21 = (v26 === v21);

  const needsPatch = s26isS21;   // if s26 still has s21 value, it's unpatched

  if (needsPatch) NEEDS_PATCH.push({ off, v14, v19, v20, v21, v26, consistentPre });

  const flag = needsPatch ? "  ◄ MISSING" : "";
  const pre  = consistentPre ? "YES" : "no";
  console.log(
    `  ${hexOff(off)}  ${hex2(v14)}    ${hex2(v19)}    ${hex2(v20)}    ${hex2(v21)}    ${hex2(v26)}    |  ${pre.padEnd(14)}   ${s26isS21 ? "YES" : "no ".padEnd(7)}   ${flag}`
  );
}

// ── Step 3: summary of missing patches ────────────────────────────────────
console.log(`\n═══ STEP 2: ${NEEDS_PATCH.length} offsets still at s21 value in s26 (not patched) ═══\n`);

// Group by region
const regions = [
  { name: "Quest flags",          lo: 0x040000, hi: 0x05ffff },
  { name: "Reward records",       lo: 0x055000, hi: 0x06ffff },
  { name: "Scene state / enc.",   lo: 0x0e0000, hi: 0x0effff },
  { name: "World objects",        lo: 0x620000, hi: 0x628fff },
  { name: "Actor data 0x629xxx",  lo: 0x629000, hi: 0x629fff },
  { name: "Actor data 0x62axxx",  lo: 0x62a000, hi: 0x62afff },
  { name: "Local bitfields",      lo: 0x13c0000, hi: 0x13dffff },
  { name: "Counter/timestamps",   lo: 0x155000, hi: 0x16fffff },
  { name: "Other",                lo: 0, hi: Infinity },
];

for (const region of regions) {
  const entries = NEEDS_PATCH.filter(e => e.off >= region.lo && e.off <= region.hi);
  if (entries.length === 0) continue;
  console.log(`  ── ${region.name} (${entries.length} bytes) ──`);
  for (const { off, v14, v19, v20, v21, v26, consistentPre } of entries) {
    const pre = consistentPre ? "consistent" : "diverges";
    console.log(`     ${hexOff(off)}  s20=${hex2(v20)}  s21=${hex2(v21)}  s26=${hex2(v26)}  s14=${hex2(v14)}  s19=${hex2(v19)}  [${pre}]`);
  }
  console.log("");
}

// ── Step 4: generate TypeScript patch lines for the missing bytes ──────────
console.log(`\n═══ STEP 3: TypeScript patch stubs for ALL ${NEEDS_PATCH.length} missing bytes ═══\n`);
console.log("// Paste these into gilgameshRebattlePatches:\n");

// Group consecutive bytes into exactBytePatches calls
let i = 0;
while (i < NEEDS_PATCH.length) {
  const start = NEEDS_PATCH[i];
  // collect a run of consecutive offsets
  let j = i + 1;
  while (j < NEEDS_PATCH.length && NEEDS_PATCH[j].off === NEEDS_PATCH[j-1].off + 1) j++;
  const run = NEEDS_PATCH.slice(i, j);
  if (run.length === 1) {
    const { off, v20 } = run[0];
    console.log(`  { offset: ${hexOff(off)}, mask: 0xff, value: 0x${hex2(v20)}, label: "Island reset - restore to pre-beat state" },`);
  } else {
    const bytes = run.map(e => `0x${hex2(e.v20)}`).join(", ");
    console.log(`  ...exactBytePatches(${hexOff(run[0].off)}, [${bytes}], "Island reset - restore to pre-beat state"),`);
  }
  i = j;
}

// ── Step 5: actor data deep-dive ─────────────────────────────────────────
const actorMissing = NEEDS_PATCH.filter(e => e.off >= 0x629000 && e.off < 0x62b000);
console.log(`\n═══ STEP 4: Actor-data region 0x629xxx-0x62axxx ═══`);
console.log(`  ${actorMissing.length} bytes in this range still at s21 value in s26\n`);
if (actorMissing.length > 0) {
  console.log("  For reference, save14 and save19 values in this range:");
  for (const { off, v14, v19, v20, v21, v26 } of actorMissing) {
    console.log(`    ${hexOff(off)}  s14=${hex2(v14)}  s19=${hex2(v19)}  s20=${hex2(v20)}  → s21=${hex2(v21)}  s26=${hex2(v26)}`);
  }
}

// ── Step 6: save14 vs save26 scan (island-world region, broader) ──────────
console.log(`\n═══ STEP 5: save14 vs save26 in world-actor region 0x627000–0x62b000 ═══`);
console.log("  (Bytes where s14≠s26 but NOT in the stable s20-s21 diff)\n");
const stableDiffSet = new Set(stableDiffs);
const s14vs26 = [];
for (let off = 0x627000; off < 0x62b000; off++) {
  if (s14[off] !== undefined && s26[off] !== undefined &&
      s14[off] !== s26[off] && !stableDiffSet.has(off)) {
    s14vs26.push({ off, v14: s14[off], v26: s26[off], v20: s20[off], v21: s21[off] });
  }
}
console.log(`  Total extra diffs (s14≠s26 outside s20-s21 diff): ${s14vs26.length}`);
if (s14vs26.length > 0 && s14vs26.length < 200) {
  for (const { off, v14, v26, v20, v21 } of s14vs26) {
    console.log(`    ${hexOff(off)}  s14=${hex2(v14)}  s26=${hex2(v26)}  s20=${hex2(v20)}  s21=${hex2(v21)}`);
  }
}
