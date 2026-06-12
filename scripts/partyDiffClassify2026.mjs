// Classifies every differing byte between adjacent captures as either
// explained by the verified party model, known noise, or UNEXPLAINED.
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

const known = [
  { label: "playtime/header", start: 0x3c20, end: 0x3e00 },
  { label: "header-hash", start: 0x48f0, end: 0x4900 },
  { label: "preset-index", start: 0x10e58, end: 0x10e5c },
  { label: "global-party-block", start: 0x10e218, end: 0x10e228 },
  { label: "global-volatile-transform", start: 0x10e200, end: 0x10e3e8 }, // includes party block; party block listed first
  { label: "active-slot-map", start: 0x122ef8, end: 0x122f01 },
  { label: "reserve-slot-map", start: 0x122f08, end: 0x122f11 },
  { label: "leader", start: 0x450c0, end: 0x450c4 },
  { label: "ctx0", start: 0xe0000 + 0x180, end: 0xe0000 + 0x1c0 },
  { label: "ctx1", start: 0xe05c0 + 0x180, end: 0xe05c0 + 0x1c0 },
  { label: "ctx2", start: 0xe0b80 + 0x180, end: 0xe0b80 + 0x1c0 },
  { label: "save-headerhash", start: 0x3dc0, end: 0x3dd0 },
  { label: "volatile-low", start: 0x0, end: 0x5000 },
  { label: "volatile-0x62xxxx", start: 0x620000, end: 0x640000 },
  { label: "volatile-0x68axxx", start: 0x68a000, end: 0x6b5000 },
  { label: "volatile-0x69xxxx", start: 0x69f000, end: 0x6a0000 },
  { label: "ctx-region-floats", start: 0xe1f80, end: 0xe1f90 },
  { label: "region-0x114xxx-floats", start: 0x114000, end: 0x115000 },
  { label: "region-0x55xxxx", start: 0x550000, end: 0x551000 },
  { label: "region-0x13xxxxx-hash", start: 0x1365540, end: 0x1365550 },
  { label: "region-0x138xxxx", start: 0x1382000, end: 0x1383000 },
  { label: "region-0x27xxxxx", start: 0x2720000, end: 0x2f10000 },
  { label: "region-0x34xxxxx", start: 0x3440000, end: 0x3450000 },
];

// Records with the (counter, checksum) pattern repeating at stride 0x2450
function isChecksumRecord(offset) {
  if (offset < 0x1574ad0 || offset > 0x15d0000) return false;
  const rel = (offset - 0x1574ad8 + 0x2450 * 100) % 0x2450;
  return rel < 16;
}

const pairs = [[1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [8, 9]];

function load(n) {
  return readFileSync(path.join(ROOT, "saves", `ff7rebirth${String(n).padStart(3, "0")}.sav`));
}

for (const [a, b] of pairs) {
  const A = load(a);
  const B = load(b);
  const unexplained = [];
  let runStart = -1;

  const flush = (end) => {
    if (runStart === -1) return;
    const start = runStart;
    runStart = -1;
    const region = known.find((r) => start >= r.start && start < r.end);
    if (region || isChecksumRecord(start)) return;
    const ctx0 = Math.max(0, start - 6);
    const ctx1 = Math.min(A.length, end + 6);
    unexplained.push({
      start,
      len: end - start,
      old: Buffer.from(A.subarray(ctx0, ctx1)).toString("hex"),
      new: Buffer.from(B.subarray(ctx0, ctx1)).toString("hex"),
    });
  };

  for (let i = 0; i <= A.length; i++) {
    const differs = i < A.length && A[i] !== B[i];
    if (differs && runStart === -1) runStart = i;
    if (!differs && runStart !== -1) flush(i);
  }

  console.log(`\n## saves ${a}->${b}: ${unexplained.length} unexplained runs`);
  for (const run of unexplained.slice(0, 50)) {
    console.log(`0x${run.start.toString(16)} len=${run.len}`);
    console.log(`  old ${run.old}`);
    console.log(`  new ${run.new}`);
  }
}
