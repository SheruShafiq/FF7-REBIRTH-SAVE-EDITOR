/**
 * diffSaves.mjs
 *
 * Three-way binary diff of Gilgamesh saves:
 *   A = "before patch.sav"   — original completed save (Gilgamesh beaten)
 *   B = afterPatch.sav       — after our tool's patch
 *   C = afterPatchLoadedIn.sav — after loading B into the game and seeing Chadley
 *
 * Outputs four tables:
 *   1. A→B:  what our tool changed
 *   2. B→C:  what the game changed when it loaded our patched save (game overrides)
 *   3. A→C:  net diff from original to final game-loaded state
 *   4. MISSED: bytes that A==C but B!=A  (we patched them, but game reverted to completed state)
 *   5. UNPATCHED: bytes that B==A but C!=A (we didn't touch them, but game changed them on load)
 */

import { readFileSync } from "fs";
import { resolve } from "path";

const root = new URL("../..", import.meta.url).pathname;

const A = readFileSync(resolve(root, "saves/before patch.sav"));
const B = readFileSync(resolve(root, "saves/afterPatch.sav"));
const C = readFileSync(resolve(root, "saves/afterPatchLoadedIn.sav"));

if (A.length !== B.length || B.length !== C.length) {
  console.error(`Size mismatch: A=${A.length} B=${B.length} C=${C.length}`);
  process.exit(1);
}

const len = A.length;

// Current patch offsets our tool writes (from experimentalProgress.ts)
// Keep in sync with gilgameshRebattlePatches
const CURRENT_PATCH_OFFSETS = new Set([
  0x32b24, 0x449e4, 0x449ee, 0x44a29, 0x44d7d, 0x44f21, 0x44f22, 0x44f24,
  0x44fc2, 0x44fdb, 0x44fdd, 0x44fe4, 0x458c2, 0x458c4, 0x459a0, 0x459a2,
  0x46772, 0x46776, 0x4677e, 0x46b20, 0x46b22, 0x47912, 0x484c2, 0x48a12,
  0x49a3c, 0xe3a80, 0x13c55c4, 0x13c55c6, 0x13c55c7, 0x13c55c8, 0x13c55c9,
  0x13c55ca, 0x13c55cb, 0x13c579c,
  // exactBytePatches ranges:
  // 0xe1f84-0xe1f88
  0xe1f84, 0xe1f85, 0xe1f86, 0xe1f87, 0xe1f88,
  // 0xe3e78-0xe3e79
  0xe3e78, 0xe3e79,
  // 0xe3e88-0xe3e89
  0xe3e88, 0xe3e89,
  // 0xe3ea0-0xe3ea1
  0xe3ea0, 0xe3ea1,
  // 0x10e2e8-0x10e2ea
  0x10e2e8, 0x10e2e9, 0x10e2ea,
  // 0x10e2f4-0x10e2fb
  0x10e2f4, 0x10e2f5, 0x10e2f6, 0x10e2f7, 0x10e2f8, 0x10e2f9, 0x10e2fa, 0x10e2fb,
  // 0x10e300-0x10e313
  0x10e300, 0x10e301, 0x10e302, 0x10e303, 0x10e304, 0x10e305, 0x10e306, 0x10e307,
  0x10e308, 0x10e309, 0x10e30a, 0x10e30b, 0x10e30c, 0x10e30d, 0x10e30e, 0x10e30f,
  0x10e310, 0x10e311, 0x10e312, 0x10e313,
  // 0x10e318-0x10e31b
  0x10e318, 0x10e319, 0x10e31a, 0x10e31b,
  // 0x10e324-0x10e327
  0x10e324, 0x10e325, 0x10e326, 0x10e327,
  // 0x627d53
  0x627d53,
  // 0x627d69-0x627d6a
  0x627d69, 0x627d6a,
  // 0x627d93
  0x627d93,
  // 0x627da9-0x627daa
  0x627da9, 0x627daa,
  // 0x627dd3
  0x627dd3,
  // 0x627de9-0x627dea
  0x627de9, 0x627dea,
  // 0x627e13
  0x627e13,
  // 0x627e29-0x627e2a
  0x627e29, 0x627e2a,
  // 0x627e53
  0x627e53,
  // 0x627e69-0x627e6a
  0x627e69, 0x627e6a,
  // 0x627e93
  0x627e93,
  // 0x627ea9-0x627eaa
  0x627ea9, 0x627eaa,
  // 0x628d34-0x628d38
  0x628d34, 0x628d35, 0x628d36, 0x628d37, 0x628d38,
  // 0x628d40-0x628d42
  0x628d40, 0x628d41, 0x628d42,
  // 0x628d44-0x628d45
  0x628d44, 0x628d45,
  // 0x628d48
  0x628d48,
  // 0x628d4a
  0x628d4a,
  // 0x628d58
  0x628d58,
  // 0x628d78
  0x628d78,
  // 0x636863-0x636867
  0x636863, 0x636864, 0x636865, 0x636866, 0x636867,
]);

function hex(n, pad = 8) {
  return "0x" + n.toString(16).padStart(pad, "0").toUpperCase();
}

function row(offset, aVal, bVal, cVal, note = "") {
  return `  ${hex(offset)}  A=${hex(aVal, 2)}  B=${hex(bVal, 2)}  C=${hex(cVal, 2)}  ${note}`;
}

const abDiff = [];   // A→B (tool patched)
const bcDiff = [];   // B→C (game changed on load)
const acDiff = [];   // A→C (net)
const missed = [];   // A==C but B!=A  (we patched but game reverted)
const unpatched = []; // B==A but C!=A  (we missed, game changed on load)

for (let i = 0; i < len; i++) {
  const a = A[i], b = B[i], c = C[i];
  if (a !== b) abDiff.push({ offset: i, a, b, c });
  if (b !== c) bcDiff.push({ offset: i, a, b, c });
  if (a !== c) acDiff.push({ offset: i, a, b, c });
  // MISSED: we patched it (A!=B) but game reverted to original (A==C)
  if (a !== b && a === c) missed.push({ offset: i, a, b, c });
  // UNPATCHED: we didn't patch it (A==B) but game changed it (A!=C)
  if (a === b && a !== c) unpatched.push({ offset: i, a, b, c });
}

console.log("=== A→B: bytes our tool changed ===");
console.log(`  Total: ${abDiff.length}`);
abDiff.forEach(({ offset, a, b, c }) => console.log(row(offset, a, b, c)));

console.log("\n=== B→C: bytes game changed on load of patched save ===");
console.log(`  Total: ${bcDiff.length}`);
bcDiff.forEach(({ offset, a, b, c }) => console.log(row(offset, a, b, c)));

console.log("\n=== MISSED: we patched them but game REVERTED to completed state (A==C, A!=B) ===");
console.log(`  Total: ${missed.length}`);
missed.forEach(({ offset, a, b, c }) => {
  const wasPatched = CURRENT_PATCH_OFFSETS.has(offset) ? "[in current patch]" : "[NOT in current patch]";
  console.log(row(offset, a, b, c, wasPatched));
});

console.log("\n=== UNPATCHED: bytes we didn't touch, but game changed on load (B==A, C!=A) ===");
console.log(`  Total: ${unpatched.length}`);
unpatched.forEach(({ offset, a, b, c }) => {
  const wasPatched = CURRENT_PATCH_OFFSETS.has(offset) ? "[in current patch]" : "[NOT in current patch — CANDIDATE]";
  console.log(row(offset, a, b, c, wasPatched));
});

console.log("\n=== A→C net diff (original vs game-loaded patched state) ===");
console.log(`  Total: ${acDiff.length}`);
acDiff.forEach(({ offset, a, b, c }) => console.log(row(offset, a, b, c)));

console.log("\n=== SUMMARY ===");
console.log(`  A→B (tool changed):       ${abDiff.length}`);
console.log(`  B→C (game changed):       ${bcDiff.length}`);
console.log(`  A→C (net):                ${acDiff.length}`);
console.log(`  MISSED (patched+reverted): ${missed.length}`);
console.log(`  UNPATCHED (game-wrote):    ${unpatched.length}`);
