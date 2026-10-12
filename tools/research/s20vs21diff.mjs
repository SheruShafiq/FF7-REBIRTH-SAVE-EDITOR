/**
 * s20vs21diff.mjs
 * Precise diff of Save20 (retry) vs Save21 (beaten).
 * Annotates known-volatile offsets to separate quest flags from noise.
 */
import { readFileSync } from "fs";

const s20 = readFileSync("saves/ff7rebirth020.sav");
const s21 = readFileSync("saves/ff7rebirth021.sav");

function hex(n, p=2) { return "0x"+n.toString(16).padStart(p,"0").toUpperCase(); }
function hexOff(n) { return "0x"+n.toString(16).padStart(7,"0"); }

// Ranges known to be volatile (position, player transforms, etc.)
// Anything in 0x00-0x3FFF that changes is mostly save-slot header / player state
// Anything in 0x3c30-0x3cFF = entity transform snapshot (area-specific)
// 0x10e2xx = volatile actor transforms
const VOLATILE_RANGES = [
  [0x000000, 0x003bff],  // save-slot metadata + player state
  [0x003c30, 0x003dff],  // entity transforms
  [0x0048ff, 0x0048ff],  // coordinates
  [0x10e200, 0x10e3e7],  // actor transforms (except 0x10e308-0x10e30b which we'll handle manually)
  [0x0621c0, 0x0621ff],  // entity transform snapshot 2
];

function isVolatile(off) {
  for (const [lo, hi] of VOLATILE_RANGES) if (off >= lo && off <= hi) return true;
  return false;
}

const diffs = [];
for (let i = 0; i < Math.min(s20.length, s21.length); i++) {
  if (s20[i] !== s21[i]) diffs.push({ offset: i, s20: s20[i], s21: s21[i] });
}

const stable = diffs.filter(d => !isVolatile(d.offset));
const volatile_ = diffs.filter(d => isVolatile(d.offset));

console.log(`Total differences save20→save21: ${diffs.length}`);
console.log(`  Volatile (skip): ${volatile_.length}`);
console.log(`  Quest-flag candidates: ${stable.length}`);
console.log("");
console.log("QUEST-FLAG CHANGES (save20 → save21):");
console.log("  Offset        s20    s21");
for (const {offset, s20: a, s21: b} of stable) {
  console.log(`  ${hexOff(offset)}  ${hex(a)}  →  ${hex(b)}`);
}
