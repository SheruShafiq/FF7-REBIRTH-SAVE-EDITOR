/**
 * targetedInspect.mjs
 * Targeted inspection of key offsets across all new saves.
 */
import { readFileSync } from "fs";

const SAVES_DIR = "saves";
const IDS = [11, 13, 14, 15, 16, 17, 18, 19, 20, 21];
function loadSave(id) {
  return readFileSync(`${SAVES_DIR}/ff7rebirth0${String(id).padStart(2,"0")}.sav`);
}
const saves = {};
for (const id of IDS) saves[id] = loadSave(id);

function hex(n, pad=2) { return "0x" + n.toString(16).padStart(pad,"0").toUpperCase(); }
function hexOff(n) { return "0x" + n.toString(16).padStart(7,"0"); }

function table(label, offsets) {
  console.log(`\n── ${label} ─────────────────────────────────────`);
  const header = "  Offset        s11    s13    s14    s15    s16    s17    s18    s19    s20    s21";
  console.log(header);
  for (const off of offsets) {
    const vals = IDS.map(id => hex(saves[id][off])).join("   ");
    const note = saves[21][off] !== saves[19][off] ? " ← CHANGES" : "";
    console.log(`  ${hexOff(off)}  ${vals}${note}`);
  }
}

// 1) The Chadley spawn trigger from previous analysis
table("Chadley spawn trigger & nearby", [0xe3f71, 0xe3f70, 0xe3f72, 0xe3f73]);

// 2) Quest state flags (0x44xxx range)
table("Quest state flags", [
  0x449e4, 0x449ee, 0x44a29, 0x44a41, 0x44d7d,
  0x44f21, 0x44f22, 0x44f24,
  0x44fc2, 0x44fdb, 0x44fdd, 0x44fe4,
  0x458c2, 0x458c4, 0x459a0, 0x459a2,
  0x46772, 0x46776, 0x4677e,
  0x46b20, 0x46b22, 0x47912, 0x484c2, 0x48a12,
  0x49a3c, 0x32b24, 0xe3a80,
]);

// 3) New candidates from stable-then-changed analysis
table("New stable flag candidates", [
  0x4eec4, 0x4fe54, 0x11456c,
]);

// 4) Reward records — 3 blocks that go from 0xFF→value on completion
// Each block: inspect surrounding context
console.log("\n── Reward block 0x5506a (12 bytes) ─────────────────────────────────");
console.log("  Offset        s11    s13    s19    s20    s21");
for (let i = -4; i < 20; i++) {
  const off = 0x55068 + i;
  const vals = [11, 13, 19, 20, 21].map(id => hex(saves[id][off])).join("   ");
  const flag = saves[21][off] !== saves[19][off] ? " ←" : "";
  console.log(`  ${hexOff(off)}  ${vals}${flag}`);
}

console.log("\n── Reward block 0x62128 (16 bytes) ──────────────────────────────────");
console.log("  Offset        s11    s13    s19    s20    s21");
for (let i = -4; i < 20; i++) {
  const off = 0x62128 + i;
  const vals = [11, 13, 19, 20, 21].map(id => hex(saves[id][off])).join("   ");
  const flag = saves[21][off] !== saves[19][off] ? " ←" : "";
  console.log(`  ${hexOff(off)}  ${vals}${flag}`);
}

console.log("\n── Reward block 0xc1126 (16 bytes) ──────────────────────────────────");
console.log("  Offset        s11    s13    s19    s20    s21");
for (let i = -4; i < 20; i++) {
  const off = 0xc1126 + i;
  const vals = [11, 13, 19, 20, 21].map(id => hex(saves[id][off])).join("   ");
  const flag = saves[21][off] !== saves[19][off] ? " ←" : "";
  console.log(`  ${hexOff(off)}  ${vals}${flag}`);
}

// 5) The 0x10e308-0x10e30b range that was STABLE 13→19 but changed at 21
table("Actor state 0x10e300 block (key bytes)", [
  0x10e300, 0x10e304, 0x10e308, 0x10e309, 0x10e30a, 0x10e30b,
  0x10e30c, 0x10e310,
]);

// 6) World object scene IDs
table("World object scene IDs (0x627Dxx)", [
  0x627d53, 0x627d69, 0x627d6a,
  0x627d93, 0x627da9, 0x627daa,
  0x627e69, 0x627e6a,
]);

// 7) What changes between saves 20 and 21 only (pure "gilgamesh beaten" flags)
// Already captured above - but let's also look at e3f71 across journey
console.log("\n── e3f71 Chadley trigger across full journey ───────────────────────");
for (let i = -8; i <= 8; i++) {
  const off = 0xe3f71 + i;
  const vals = IDS.map(id => hex(saves[id][off])).join("   ");
  const flag = saves[21][off] !== saves[19][off] ? " ← CHANGES 19→21" : 
               saves[20][off] !== saves[19][off] ? " ← CHANGES 19→20" : "";
  console.log(`  ${hexOff(off)}  ${vals}${flag}`);
}

// 8) The 0x3d0c-0x3d0f bytes (stable 13-19, changed 19-21)
table("0x3d0c-0x3d0f area", [0x3d0c, 0x3d0d, 0x3d0e, 0x3d0f, 0x3d10, 0x3d11]);

// 9) 0xe3f71 specifically: what does it read in save20 vs save21?
console.log(`\n── 0xe3f71 summary ─`);
console.log(`  save19=${hex(saves[19][0xe3f71])}  save20=${hex(saves[20][0xe3f71])}  save21=${hex(saves[21][0xe3f71])}`);
