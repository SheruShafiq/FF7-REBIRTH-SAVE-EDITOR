/**
 * findPartySlots.mjs
 *
 * Scans all available saves looking for consecutive triplets of valid
 * character IDs (0x00–0x08 or 0x10 = "-") that differ across saves.
 * These are candidate offsets for the three active-party member slots.
 */
import { readFileSync } from "fs";

const SAVES_DIR = "saves";
const IDS = [11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 26];
function loadSave(id) {
  try {
    return readFileSync(`${SAVES_DIR}/ff7rebirth0${String(id).padStart(2, "0")}.sav`);
  } catch {
    return null;
  }
}
const saves = {};
for (const id of IDS) {
  const buf = loadSave(id);
  if (buf) saves[`s${id}`] = buf;
}
const keys = Object.keys(saves);
console.log("Loaded saves:", keys.join(", "));

function hex(n, p = 2) { return "0x" + n.toString(16).padStart(p, "0").toUpperCase(); }
function hexOff(n) { return "0x" + n.toString(16).padStart(7, "0"); }

// Valid character slot IDs per the template's partyCharacters resource
const VALID_IDS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 0x10]);

// Also try just 0-6 (playable party) + 0x10 for active party slots
const PLAYABLE_IDS = new Set([0, 1, 2, 3, 4, 5, 6, 0x10]);

const len = saves[keys[0]].length;
const candidates = [];

for (let off = 0; off < len - 2; off++) {
  // Every save must have a valid playable ID at all three consecutive bytes
  const allValid = keys.every(k =>
    PLAYABLE_IDS.has(saves[k][off]) &&
    PLAYABLE_IDS.has(saves[k][off + 1]) &&
    PLAYABLE_IDS.has(saves[k][off + 2])
  );
  if (!allValid) continue;

  // At least one save must differ from the others (not constant noise)
  const vals = keys.map(k => saves[k][off]);
  const allSame = vals.every(v => v === vals[0]);
  if (allSame) continue;

  // No duplicate characters in the same save's triplet (unless 0x10 empty)
  const tripletOk = keys.every(k => {
    const a = saves[k][off], b = saves[k][off + 1], c = saves[k][off + 2];
    // Empty (0x10) duplicates are fine; character duplicates are not
    if (a !== 0x10 && (a === b || a === c)) return false;
    if (b !== 0x10 && b === c) return false;
    return true;
  });
  if (!tripletOk) continue;

  candidates.push(off);
}

console.log(`\nCandidate party-triplet offsets: ${candidates.length}\n`);
const header = "  Offset        " + keys.map(k => k.padEnd(5)).join("  ");
for (const off of candidates) {
  console.log(`${hexOff(off)}`);
  console.log("  slot1  " + keys.map(k => hex(saves[k][off]).padEnd(6)).join(" "));
  console.log("  slot2  " + keys.map(k => hex(saves[k][off + 1]).padEnd(6)).join(" "));
  console.log("  slot3  " + keys.map(k => hex(saves[k][off + 2]).padEnd(6)).join(" "));
  console.log("");
}
