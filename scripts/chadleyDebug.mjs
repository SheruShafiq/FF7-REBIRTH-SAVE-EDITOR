/**
 * chadleyDebug.mjs
 *
 * Compares the three new saves to isolate what bytes cause Chadley to appear.
 *
 * s26  = before patch (user's original save)
 * s18a = after patch applied
 * s05  = after loading into game, walking to battle spot, meeting Chadley
 * s20  = our reference "ideal retry" state (from earlier analysis)
 * s21  = Gilgamesh defeated (the "worst" state, for context)
 */
import { readFileSync } from "fs";

const s05  = readFileSync("saves/ff7rebirth005.sav");
const s18a = readFileSync("saves/ff7rebirth018 (1).sav");
const s20  = readFileSync("saves/ff7rebirth020.sav");
const s21  = readFileSync("saves/ff7rebirth021.sav");
const s26  = readFileSync("saves/ff7rebirth026.sav");

function hex(n, p=2) { return "0x"+n.toString(16).padStart(p,"0").toUpperCase(); }
function hexOff(n) { return "0x"+n.toString(16).padStart(7,"0"); }

// Volatile ranges to skip (timestamps, random actor floats, checksums)
const VOLATILE = [
  [0x000000, 0x003bff],   // header, game-time counters
  [0x0048f0, 0x004900],   // checksum area
  [0x621c00, 0x621dff],   // volatile actor area
  [0x629000, 0x630000],   // actor transform floats
  [0x10e200, 0x10e3ff],   // volatile actor transforms near e3
];
function isVolatile(off) {
  return VOLATILE.some(([lo, hi]) => off >= lo && off <= hi);
}

// ---------------------------------------------------------------------------
// 1. What did the patch actually change? (s26 → s18a)
// ---------------------------------------------------------------------------
console.log("\n══════════════════════════════════════════════════════════");
console.log("1. PATCH EFFECT: s26 (before) → s18a (after patch)");
console.log("══════════════════════════════════════════════════════════");
const patchDiffs = [];
for (let i = 0; i < Math.min(s26.length, s18a.length); i++) {
  if (s26[i] !== s18a[i]) patchDiffs.push(i);
}
console.log(`Total bytes changed by patch: ${patchDiffs.length}`);
patchDiffs.filter(o => !isVolatile(o)).forEach(o => {
  console.log(`  ${hexOff(o)}  ${hex(s26[o])} → ${hex(s18a[o])}  (s20=${hex(s20[o])} s21=${hex(s21[o])})`);
});

// ---------------------------------------------------------------------------
// 2. What changed from patched-save → after Chadley appeared? (s18a → s05)
//    These are bytes the GAME itself set when the Chadley cutscene triggered.
// ---------------------------------------------------------------------------
console.log("\n══════════════════════════════════════════════════════════");
console.log("2. CHADLEY TRIGGER: s18a (patched) → s05 (Chadley appeared)");
console.log("══════════════════════════════════════════════════════════");
const chadleyDiffs = [];
for (let i = 0; i < Math.min(s18a.length, s05.length); i++) {
  if (s18a[i] !== s05[i]) chadleyDiffs.push(i);
}
const nonVolChadley = chadleyDiffs.filter(o => !isVolatile(o));
console.log(`Total bytes changed (including volatile): ${chadleyDiffs.length}`);
console.log(`Non-volatile bytes changed: ${nonVolChadley.length}`);
nonVolChadley.forEach(o => {
  console.log(`  ${hexOff(o)}  ${hex(s18a[o])} → ${hex(s05[o])}  (s20=${hex(s20[o])} s21=${hex(s21[o])})`);
});

// ---------------------------------------------------------------------------
// 3. Residual gap: s18a vs s20 (what the patch DIDN'T fix that differs from ideal)
//    Cross-referenced against s21 to know if it's a "real" state diff or noise
// ---------------------------------------------------------------------------
console.log("\n══════════════════════════════════════════════════════════");
console.log("3. RESIDUAL GAP: s18a (patched) vs s20 (ideal retry state)");
console.log("══════════════════════════════════════════════════════════");
const residual = [];
for (let i = 0; i < Math.min(s18a.length, s20.length); i++) {
  if (s18a[i] !== s20[i] && !isVolatile(i)) residual.push(i);
}
// Focus on bytes where s21==s18a (patch didn't touch them, but they differ from s20)
const unchanged = residual.filter(o => s18a[o] === s21[o]);
const corrupt   = residual.filter(o => s18a[o] !== s21[o] && s18a[o] !== s20[o]);
console.log(`Residual diffs (non-volatile): ${residual.length}`);
console.log(`  Still at s21 value (unpatched): ${unchanged.length}`);
console.log(`  Neither s20 nor s21 (noise/volatile): ${corrupt.length}`);
if (unchanged.length > 0) {
  console.log("\nSTILL AT s21 VALUE — potential missing patches:");
  unchanged.slice(0, 80).forEach(o => {
    console.log(`  ${hexOff(o)}  s18a=${hex(s18a[o])}  s20=${hex(s20[o])}  s21=${hex(s21[o])}`);
  });
  if (unchanged.length > 80) console.log(`  ... and ${unchanged.length - 80} more`);
}

// ---------------------------------------------------------------------------
// 4. Key known bytes — quick status check
// ---------------------------------------------------------------------------
console.log("\n══════════════════════════════════════════════════════════");
console.log("4. KEY BYTE STATUS in each save");
console.log("══════════════════════════════════════════════════════════");
const keyBytes = [
  [0xe3f71,   "Chadley spawn trigger"],
  [0x44fc2,   "Gilgamesh island encounter state (0x20=retry)"],
  [0x44a41,   "Genji reward unlock bits"],
  [0x44fdb,   "Summon gauntlet handoff flag"],
  [0x449e4,   "Meridian Ocean completion bit"],
  [0x44f21,   "Encounter retry cue"],
  [0x4fe54,   "Progress byte"],
  [0x4eec4,   "Encounter counter"],
  [0x13c55c4, "Local event bitfield"],
  [0x627d53,  "World object active state 0"],
  [0x627d93,  "World object active state 1"],
  [0xe3e78,   "Scene state ID (s20=0xdf/f4)"],
  [0x636863,  "Duplicated encounter trigger"],
];
console.log("Offset       s26    s18a   s05    s20    s21    label");
for (const [o, lbl] of keyBytes) {
  const row = [s26[o], s18a[o], s05[o], s20[o], s21[o]]
    .map(v => hex(v).padEnd(6)).join(" ");
  console.log(`${hexOff(o)}  ${row} ${lbl}`);
}

// ---------------------------------------------------------------------------
// 5. Deep-dive: find EXACT Chadley flag (bytes that change s18a→s05 AND differ s20→s21)
//    = bytes the game sets during the Chadley sequence that we need to pre-clear
// ---------------------------------------------------------------------------
console.log("\n══════════════════════════════════════════════════════════");
console.log("5. CHADLEY-SPECIFIC FLAGS: changed by game in s05, present in s21, absent in s20");
console.log("══════════════════════════════════════════════════════════");
// Bytes that: (a) changed s18a→s05, (b) s05 matches s21, (c) s20 ≠ s21
const chadleySpecific = nonVolChadley.filter(o => s05[o] === s21[o] && s20[o] !== s21[o]);
console.log(`Bytes set by Chadley sequence that match s21 and differ from s20: ${chadleySpecific.length}`);
chadleySpecific.forEach(o => {
  console.log(`  ${hexOff(o)}  s18a=${hex(s18a[o])} → s05=${hex(s05[o])}  s20=${hex(s20[o])} s21=${hex(s21[o])}`);
});

// Bytes that changed s18a→s05 but DON'T match s21 (net-new state, post-chadley)
const chadleyNew = nonVolChadley.filter(o => s05[o] !== s21[o] && s05[o] !== s18a[o]);
console.log(`\nBrand-new bytes set during s05 (Chadley completed?): ${chadleyNew.length}`);
chadleyNew.slice(0, 20).forEach(o => {
  console.log(`  ${hexOff(o)}  s18a=${hex(s18a[o])} → s05=${hex(s05[o])}  s20=${hex(s20[o])} s21=${hex(s21[o])}`);
});

// ---------------------------------------------------------------------------
// 6. Check if the patch was incomplete: s26 bytes that should have been patched to s20
//    but the patch left at s21 value
// ---------------------------------------------------------------------------
console.log("\n══════════════════════════════════════════════════════════");
console.log("6. PATCH GAPS: bytes where s26==s21 and s18a still ==s21 (not patched but should be)");
console.log("══════════════════════════════════════════════════════════");
const patchGaps = [];
for (let i = 0; i < Math.min(s26.length, s20.length); i++) {
  if (s26[i] === s21[i] && s18a[i] === s21[i] && s20[i] !== s21[i] && !isVolatile(i)) {
    patchGaps.push(i);
  }
}
console.log(`Bytes matching s21 in BOTH s26 and s18a, but differ in s20: ${patchGaps.length}`);
patchGaps.slice(0, 80).forEach(o => {
  console.log(`  ${hexOff(o)}  s26=${hex(s26[o])}  s18a=${hex(s18a[o])}  s20=${hex(s20[o])}  s21=${hex(s21[o])}`);
});
if (patchGaps.length > 80) console.log(`  ... and ${patchGaps.length - 80} more`);
