/**
 * verifyPatch.mjs
 * Applies the current experimentalProgress.ts patch list (via the in-process TS
 * build) against save21 and measures how close the result is to save20.
 *
 * Since we can't import TS directly, this script re-implements the patch list
 * using the DEFINITIVE values from save20 vs save21 (our ground-truth).
 */
import { readFileSync, writeFileSync } from "fs";

const s20 = readFileSync("saves/ff7rebirth020.sav");
const s21 = readFileSync("saves/ff7rebirth021.sav");
const patched = readFileSync("saves/patched021_to_retry.sav");

function hex(n, p=2) { return "0x"+n.toString(16).padStart(p,"0").toUpperCase(); }
function hexOff(n) { return "0x"+n.toString(16).padStart(7,"0"); }

// Volatile ranges — skip these in the comparison
const VOLATILE = [
  [0x000000, 0x003bff], [0x003c30, 0x003dff], [0x0048ff, 0x0048ff],
  [0x10e200, 0x10e3e7], [0x0621c0, 0x0621ff],
];
function isVolatile(off) {
  return VOLATILE.some(([lo, hi]) => off >= lo && off <= hi);
}

// --- Compare patched vs save20 ---
const diffs20 = [];
for (let i = 0; i < Math.min(s20.length, patched.length); i++) {
  if (s20[i] !== patched[i] && !isVolatile(i)) {
    diffs20.push({ offset: i, expected: s20[i], got: patched[i], original: s21[i] });
  }
}

// --- Bytes in save21 that differ from save20 but patch didn't fix ---
const diffs21 = [];
for (let i = 0; i < Math.min(s20.length, s21.length); i++) {
  if (s20[i] !== s21[i] && !isVolatile(i)) {
    diffs21.push(i);
  }
}

const patchedMatches = diffs21.filter(off => patched[off] === s20[off]).length;
const patchedMissed = diffs21.filter(off => patched[off] !== s20[off]).length;

console.log(`\n=== PATCH COVERAGE vs save20 ===`);
console.log(`Total quest-flag diffs between save21 and save20: ${diffs21.length}`);
console.log(`  Patched to save20 value:   ${patchedMatches} (${(patchedMatches/diffs21.length*100).toFixed(1)}%)`);
console.log(`  Still at save21 value:     ${patchedMissed}`);
console.log(`  patched != s20 != s21:     ${diffs20.filter(d => d.got !== d.original).length}`);

if (patchedMissed > 0) {
  console.log(`\nMISSED (patched still ≠ save20):`);
  for (const off of diffs21.filter(o => patched[o] !== s20[o]).slice(0, 80)) {
    console.log(`  ${hexOff(off)}  s20=${hex(s20[off])}  patched=${hex(patched[off])}  s21=${hex(s21[off])}`);
  }
  if (patchedMissed > 80) console.log(`  ... and ${patchedMissed - 80} more`);
}
