/**
 * postChadleyDiff.mjs
 * Find all bytes changed by the Chadley cutscene (s21 → s26),
 * and all quest-flag region bytes in the patched save still not at s20 state.
 */
import { readFileSync } from "fs";

const s20  = readFileSync("saves/ff7rebirth020.sav");
const s21  = readFileSync("saves/ff7rebirth021.sav");
const s26  = readFileSync("saves/ff7rebirth026.sav");
const s18a = readFileSync("saves/ff7rebirth018 (1).sav");

function hex(n, p = 2) { return "0x" + n.toString(16).padStart(p, "0").toUpperCase(); }
function hexOff(n) { return "0x" + n.toString(16).padStart(7, "0"); }

const VOLATILE = [
  [0, 0x3bff], [0x48f0, 0x4900], [0x621c0, 0x621ff],
  [0x629000, 0x630000], [0x10e200, 0x10e3ff],
];
const isVol = (o) => VOLATILE.some(([a, b]) => o >= a && o <= b);

// ── 1. What did the Chadley cutscene change? (s21 → s26) ──────────────────
console.log("\n═══ s21 → s26: bytes changed by Chadley cutscene ═══");
const chadleyChanges = [];
for (let i = 0; i < Math.min(s21.length, s26.length); i++) {
  if (s21[i] !== s26[i] && !isVol(i)) chadleyChanges.push(i);
}
console.log(`Total non-volatile diffs: ${chadleyChanges.length}`);
chadleyChanges.forEach((o) => {
  const note = s26[o] === s20[o] ? " ←s20_match" : s21[o] === s20[o] ? " ←s21_was_s20" : "";
  console.log(`  ${hexOff(o)}  s21=${hex(s21[o])}  s26=${hex(s26[o])}  s20=${hex(s20[o])}${note}`);
});

// ── 2. Quest-flag region (0x44000–0x50000): unpatched bytes still ≠ s20 ──
console.log("\n═══ Quest-flag region (0x44000–0x50000): s18a ≠ s20 ═══");
for (let i = 0x44000; i < 0x50000; i++) {
  if (s18a[i] !== s20[i] && !isVol(i)) {
    const fromS21 = s18a[i] === s21[i] ? " [=s21]" : "";
    const fromS26 = s18a[i] === s26[i] ? " [=s26]" : "";
    console.log(`  ${hexOff(i)}  s18a=${hex(s18a[i])}  s20=${hex(s20[i])}  s21=${hex(s21[i])}  s26=${hex(s26[i])}${fromS21}${fromS26}`);
  }
}

// ── 3. Any bytes in s26 not in s21 (post-Chadley-only), that s18a still has ─
console.log("\n═══ Bytes set ONLY in s26 (not s21), still in s18a ═══");
for (let i = 0; i < Math.min(s21.length, s26.length); i++) {
  if (s26[i] !== s21[i] && s18a[i] === s26[i] && !isVol(i)) {
    console.log(`  ${hexOff(i)}  s26/s18a=${hex(s26[i])}  s21=${hex(s21[i])}  s20=${hex(s20[i])}`);
  }
}
