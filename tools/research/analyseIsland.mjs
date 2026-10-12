/**
 * analyseIsland.mjs
 *
 * Multi-save diff chain for the Gilgamesh island quest.
 *
 * Compares each consecutive pair of saves AND the key reversion
 * Save21 → Save19/Save20.
 *
 * Usage: node scripts/analyseIsland.mjs
 */
import { readFileSync } from "fs";

const SAVES_DIR = "saves";
const SAVE_IDS = [11, 13, 14, 15, 16, 17, 18, 19, 20, 21];
const SAVE_LABELS = {
  11: "Too early (no quest marker)",
  13: "Quest on map, island not appeared yet",
  14: "At island entrance (Tiny Bronco parked)",
  15: "Inside island, cutscene triggered, 4 protorelic battles active",
  16: "Beat Protorelic 1 (Bahamut+Titan)",
  17: "Beat Protorelic 2 (Odin+Alexander)",
  18: "Beat Protorelic 3 (Phoenix+Kujata)",
  19: "Standing at Gilgamesh's door – IDEAL TARGET STATE",
  20: "Lost to Gilgamesh, retry state – ACCEPTABLE TARGET",
  21: "Gilgamesh defeated – USER'S CURRENT SAVE",
};

function loadSave(id) {
  const path = `${SAVES_DIR}/ff7rebirth0${String(id).padStart(2, "0")}.sav`;
  return readFileSync(path);
}

function diff(a, b) {
  const changes = [];
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) changes.push({ offset: i, from: a[i], to: b[i] });
  }
  return changes;
}

function hex(n, pad = 2) { return "0x" + n.toString(16).padStart(pad, "0").toUpperCase(); }
function hexOff(n) { return "0x" + n.toString(16).padStart(7, "0"); }

function summarise(tag, fromId, toId, changes, limit = 60) {
  console.log(`\n${"─".repeat(72)}`);
  console.log(`DIFF: Save${fromId} → Save${toId}  (${changes.length} byte changes)`);
  console.log(`  FROM: ${SAVE_LABELS[fromId]}`);
  console.log(`  TO:   ${SAVE_LABELS[toId]}`);
  if (changes.length === 0) { console.log("  (no changes)"); return; }
  const shown = changes.slice(0, limit);
  for (const { offset, from, to } of shown) {
    console.log(`  ${hexOff(offset)}  ${hex(from)} → ${hex(to)}`);
  }
  if (changes.length > limit) console.log(`  ... and ${changes.length - limit} more`);
}

// ── Load all saves ───────────────────────────────────────────────────────────
const saves = {};
for (const id of SAVE_IDS) saves[id] = loadSave(id);

// ── Consecutive diffs ────────────────────────────────────────────────────────
const pairs = [[11,13],[13,14],[14,15],[15,16],[16,17],[17,18],[18,19],[19,20],[20,21]];
for (const [a, b] of pairs) {
  summarise(`${a}->${b}`, a, b, diff(saves[a], saves[b]));
}

// ── Key reversion diffs (what must change to go back) ───────────────────────
console.log(`\n${"═".repeat(72)}`);
console.log("REVERSION ANALYSIS: Save21 → target states");

const revert21to19 = diff(saves[21], saves[19]);
const revert21to20 = diff(saves[21], saves[20]);
summarise("21->19 (revert)", 21, 19, revert21to19, 200);
summarise("21->20 (revert)", 21, 20, revert21to20, 200);

// ── Bytes that change 19→21 AND 20→21 (must patch for either target) ─────────
console.log(`\n${"═".repeat(72)}`);
console.log("SHARED: bytes changed in BOTH 21→19 and 21→20");
const off19 = new Map(revert21to19.map(c => [c.offset, c]));
const off20 = new Map(revert21to20.map(c => [c.offset, c]));
const shared = [];
for (const [offset, c19] of off19) {
  if (off20.has(offset)) shared.push({ offset, to19: c19.to, to20: off20.get(offset).to, from21: c19.from });
}
shared.sort((a,b) => a.offset - b.offset);
console.log(`  ${shared.length} bytes change in both reversions`);
for (const { offset, from21, to19, to20 } of shared.slice(0, 100)) {
  const same = to19 === to20;
  console.log(`  ${hexOff(offset)}  21=${hex(from21)}  →19=${hex(to19)}  →20=${hex(to20)} ${same ? " ✓ SAME" : " ✗ DIFFER"}`);
}
if (shared.length > 100) console.log(`  ... and ${shared.length - 100} more`);

// ── Bytes that differ between 19 and 20 ─────────────────────────────────────
const diff1920 = diff(saves[19], saves[20]);
console.log(`\n${"═".repeat(72)}`);
console.log(`Save19 vs Save20: ${diff1920.length} differences`);
for (const { offset, from, to } of diff1920.slice(0, 60)) {
  console.log(`  ${hexOff(offset)}  19=${hex(from)}  20=${hex(to)}`);
}
if (diff1920.length > 60) console.log(`  ... and ${diff1920.length - 60} more`);

// ── Bytes stable across 13-14-15-16-17-18-19 but change 19→21 ──────────────
// These are most likely quest-flag / state bytes (not volatile transforms)
console.log(`\n${"═".repeat(72)}`);
console.log("STABLE 13→19, CHANGED 19→21: stable quest-flag candidates");
const changedIn21 = new Map(revert21to19.map(c => [c.offset, c]));
const stableSaves = [13, 14, 15, 16, 17, 18];
const stable21Candidates = [];
for (const [offset, c] of changedIn21) {
  let stable = true;
  for (let i = 0; i < stableSaves.length - 1; i++) {
    const si = stableSaves[i], sj = stableSaves[i+1];
    if (saves[si][offset] !== saves[sj][offset]) { stable = false; break; }
  }
  // also check 13 value equals 19's value (so 19 is "same as before started island")
  if (stable && saves[13][offset] === saves[19][offset]) {
    stable21Candidates.push({ offset, valInRetry: c.to, valIn21: c.from });
  }
}
stable21Candidates.sort((a,b) => a.offset - b.offset);
console.log(`  ${stable21Candidates.length} stable-then-changed candidates`);
for (const { offset, valInRetry, valIn21 } of stable21Candidates.slice(0, 80)) {
  console.log(`  ${hexOff(offset)}  retry=${hex(valInRetry)}  beaten=${hex(valIn21)}`);
}
if (stable21Candidates.length > 80) console.log(`  ... and ${stable21Candidates.length - 80} more`);

// ── Offsets from ORIGINAL patch list still present ──────────────────────────
const ORIGINAL_PATCH_OFFSETS = [
  0x32b24, 0x449e4, 0x449ee, 0x44a29, 0x44d7d, 0x44f21, 0x44f22, 0x44f24,
  0x44fc2, 0x44fdb, 0x44fdd, 0x44fe4, 0x458c2, 0x458c4, 0x459a0, 0x459a2,
  0x46772, 0x46776, 0x4677e, 0x46b20, 0x46b22, 0x47912, 0x484c2, 0x48a12,
  0x49a3c, 0xe3a80, 0xe3f71,
];
console.log(`\n${"═".repeat(72)}`);
console.log("ORIGINAL PATCH OFFSETS — values across key saves:");
console.log("  Offset        s11    s13    s19    s20    s21");
for (const off of ORIGINAL_PATCH_OFFSETS) {
  const vals = [11, 13, 19, 20, 21].map(id => hex(saves[id][off])).join("   ");
  const flag = saves[21][off] !== saves[19][off] ? " ← changes" : "";
  console.log(`  ${hexOff(off)}  ${vals}${flag}`);
}
