// First-pass diff for ticket 8: saves 10 -> 11 differ only by Cloud learning
// the Umbral Blade weapon ability "Prime Mode" (plus battle noise).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "output", "weapon-ability-analysis");
mkdirSync(OUT, { recursive: true });

const A = readFileSync(path.join(ROOT, "saves", "ff7rebirth010.sav"));
const B = readFileSync(path.join(ROOT, "saves", "ff7rebirth011.sav"));

const runs = [];
let runStart = -1;
for (let i = 0; i <= A.length; i++) {
  const differs = i < A.length && A[i] !== B[i];
  if (differs && runStart === -1) runStart = i;
  if (!differs && runStart !== -1) {
    runs.push({ start: runStart, len: i - runStart });
    runStart = -1;
  }
}

console.log(`saves 10->11: ${runs.length} runs, ${runs.reduce((s, r) => s + r.len, 0)} differing bytes`);

const lines = [];
for (const run of runs) {
  const s = Math.max(0, run.start - 6);
  const e = Math.min(A.length, run.start + run.len + 6);
  lines.push(`0x${run.start.toString(16).padStart(7, "0")} len=${run.len}`);
  lines.push(`  old: ${Buffer.from(A.subarray(s, e)).toString("hex").replace(/(..)/g, "$1 ")}`);
  lines.push(`  new: ${Buffer.from(B.subarray(s, e)).toString("hex").replace(/(..)/g, "$1 ")}`);
}
writeFileSync(path.join(OUT, "diff-10-11.txt"), lines.join("\n"));

// Single-bit flips are the best "learned flag" candidates.
console.log("\nSingle-byte runs with exactly one bit flipped 0->1:");
for (const run of runs.filter((r) => r.len === 1)) {
  const oldB = A[run.start];
  const newB = B[run.start];
  const flipped = oldB ^ newB;
  if ((flipped & (flipped - 1)) === 0 && (newB & flipped) !== 0) {
    const bit = Math.log2(flipped);
    console.log(`  0x${run.start.toString(16)}: bit ${bit} set (old=0x${oldB.toString(16)} new=0x${newB.toString(16)})`);
  }
}
console.log(`\nFull dump: ${path.join(OUT, "diff-10-11.txt")}`);
