/**
 * patchSave.mjs
 *
 * Applies the current gilgameshRebattlePatches to a save file and writes the result.
 * Usage: node scripts/patchSave.mjs <input.sav> <output.sav>
 */
import { readFileSync, writeFileSync } from "fs";

const [,, input, output] = process.argv;
if (!input || !output) {
  console.error("Usage: node scripts/patchSave.mjs <input.sav> <output.sav>");
  process.exit(1);
}

// ── inline patch list (keep in sync with experimentalProgress.ts) ───────────
const patches = [
  { offset: 0x32b24, mask: 0xff, value: 0x05 },
  { offset: 0x449e4, mask: 0x20, value: 0x00 },
  { offset: 0x449ee, mask: 0x04, value: 0x00 },
  { offset: 0x44a29, mask: 0x01, value: 0x00 },
  { offset: 0x44d7d, mask: 0x01, value: 0x00 },
  { offset: 0x44f21, mask: 0x80, value: 0x80 },
  { offset: 0x44f22, mask: 0x08, value: 0x00 },
  { offset: 0x44f24, mask: 0x08, value: 0x08 },
  { offset: 0x44fc2, mask: 0xff, value: 0x20 },
  { offset: 0x44fdb, mask: 0x40, value: 0x00 },
  { offset: 0x44fdd, mask: 0x3c, value: 0x00 },
  { offset: 0x44fe4, mask: 0x20, value: 0x00 },
  { offset: 0x458c2, mask: 0x10, value: 0x00 },
  { offset: 0x458c4, mask: 0x01, value: 0x00 },
  { offset: 0x459a0, mask: 0x01, value: 0x01 },
  { offset: 0x459a2, mask: 0x10, value: 0x00 },
  { offset: 0x46772, mask: 0x10, value: 0x00 },
  { offset: 0x46776, mask: 0x04, value: 0x00 },
  { offset: 0x4677e, mask: 0x01, value: 0x00 },
  { offset: 0x46b20, mask: 0x01, value: 0x00 },
  { offset: 0x46b22, mask: 0x10, value: 0x00 },
  { offset: 0x47912, mask: 0x10, value: 0x00 },
  { offset: 0x484c2, mask: 0x10, value: 0x00 },
  { offset: 0x48a12, mask: 0x10, value: 0x00 },
  { offset: 0x49a3c, mask: 0x02, value: 0x00 },
  { offset: 0xe3a80, mask: 0x01, value: 0x00 },
  { offset: 0xe3f71, mask: 0xff, value: 0x00 }, // Chadley spawn trigger
  { offset: 0x13c55c4, mask: 0x01, value: 0x00 },
  { offset: 0x13c55c6, mask: 0x32, value: 0x00 },
  { offset: 0x13c55c7, mask: 0x05, value: 0x00 },
  { offset: 0x13c55c8, mask: 0xe0, value: 0x00 },
  { offset: 0x13c55c9, mask: 0x08, value: 0x00 },
  { offset: 0x13c55ca, mask: 0xa1, value: 0x00 },
  { offset: 0x13c55cb, mask: 0x01, value: 0x00 },
  { offset: 0x13c579c, mask: 0x42, value: 0x00 },
  // encounter triggers
  ...[0x2b, 0x0d, 0x61, 0x42, 0x01].map((v, i) => ({ offset: 0xe1f84 + i, mask: 0xff, value: v })),
  // scene IDs
  ...[0xdf, 0xf4].map((v, i) => ({ offset: 0xe3e78 + i, mask: 0xff, value: v })),
  ...[0xdd, 0xf4].map((v, i) => ({ offset: 0xe3e88 + i, mask: 0xff, value: v })),
  ...[0xde, 0xf4].map((v, i) => ({ offset: 0xe3ea0 + i, mask: 0xff, value: v })),
  // world object scene state (0x627Dxx pairs only, NOT the active-state bytes)
  ...[0x33, 0x86].map((v, i) => ({ offset: 0x627d69 + i, mask: 0xff, value: v })),
  ...[0x33, 0x86].map((v, i) => ({ offset: 0x627da9 + i, mask: 0xff, value: v })),
  ...[0x33, 0x86].map((v, i) => ({ offset: 0x627de9 + i, mask: 0xff, value: v })),
  ...[0x33, 0x86].map((v, i) => ({ offset: 0x627e29 + i, mask: 0xff, value: v })),
  ...[0x33, 0x86].map((v, i) => ({ offset: 0x627e69 + i, mask: 0xff, value: v })),
  ...[0x33, 0x86].map((v, i) => ({ offset: 0x627ea9 + i, mask: 0xff, value: v })),
  // shrine actor state
  ...[0xcb, 0xff, 0x9f, 0x41, 0x10].map((v, i) => ({ offset: 0x628d34 + i, mask: 0xff, value: v })),
  ...[0x00, 0x92, 0x79].map((v, i) => ({ offset: 0x628d40 + i, mask: 0xff, value: v })),
  ...[0xa0, 0xfe].map((v, i) => ({ offset: 0x628d44 + i, mask: 0xff, value: v })),
  { offset: 0x628d48, mask: 0xff, value: 0x00 },
  { offset: 0x628d4a, mask: 0xff, value: 0x83 },
  { offset: 0x628d58, mask: 0xff, value: 0x10 },
  { offset: 0x628d78, mask: 0xff, value: 0x10 },
  // duplicated encounter trigger
  ...[0x01, 0x2b, 0x0d, 0x61, 0x42].map((v, i) => ({ offset: 0x636863 + i, mask: 0xff, value: v })),
];

const buf = Buffer.from(readFileSync(input));
let changed = 0;
let alreadyTarget = 0;

for (const { offset, mask, value } of patches) {
  const cur = buf[offset];
  const next = (cur & ~mask) | (value & mask);
  if (cur === next) { alreadyTarget++; continue; }
  buf[offset] = next;
  changed++;
}

writeFileSync(output, buf);
console.log(`Patched: ${changed} changed, ${alreadyTarget} already at target, ${patches.length} total patches`);
console.log(`0xE3F71: was 0x${readFileSync(input)[0xe3f71].toString(16).padStart(2,"0").toUpperCase()} → now 0x${buf[0xe3f71].toString(16).padStart(2,"0").toUpperCase()}`);
console.log(`Output: ${output}`);
