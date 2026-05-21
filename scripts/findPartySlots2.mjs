/**
 * findPartySlots2.mjs - refined search
 *
 * Looks for the 3 active-party-slot bytes by:
 * 1. Restricting to the 0x3C00-0x50000 "player state" region
 * 2. Requiring every save to have exactly one Cloud (0x00) in the triplet
 * 3. Requiring the triplet to vary across saves
 * 4. No duplicate non-empty characters in the triplet per save
 */
import { readFileSync } from "fs";

const SAVES_DIR = "saves";
const IDS = [11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 26];
const saves = {};
for (const id of IDS) {
  try {
    saves[`s${id}`] = readFileSync(`${SAVES_DIR}/ff7rebirth0${String(id).padStart(2, "0")}.sav`);
  } catch { /* skip */ }
}
const keys = Object.keys(saves);
console.log("Loaded:", keys.join(", "));

function hex(n, p = 2) { return "0x" + n.toString(16).padStart(p, "0").toUpperCase(); }
function hexOff(n) { return "0x" + n.toString(16).padStart(7, "0"); }

const VALID = new Set([0, 1, 2, 3, 4, 5, 6, 0x10]);
const LO = 0x3C00, HI = 0x50000;

const out = [];

for (let off = LO; off < HI - 2; off++) {
  // All saves: all three bytes are valid char IDs
  if (!keys.every(k =>
    VALID.has(saves[k][off]) &&
    VALID.has(saves[k][off + 1]) &&
    VALID.has(saves[k][off + 2])
  )) continue;

  // All saves: exactly one Cloud (0x00) in the triplet
  if (!keys.every(k => {
    const cnt = [saves[k][off], saves[k][off + 1], saves[k][off + 2]].filter(x => x === 0).length;
    return cnt === 1;
  })) continue;

  // At least one save differs in any slot
  const rows = keys.map(k => `${saves[k][off]},${saves[k][off + 1]},${saves[k][off + 2]}`);
  if (rows.every(r => r === rows[0])) continue;

  // No duplicate non-empty chars per save
  if (!keys.every(k => {
    const a = saves[k][off], b = saves[k][off + 1], c = saves[k][off + 2];
    if (a !== 0x10 && (a === b || a === c)) return false;
    if (b !== 0x10 && b === c) return false;
    return true;
  })) continue;

  out.push(off);
}

console.log(`\nRefined candidates: ${out.length}\n`);
const header = "  Offset        " + keys.join("       ");
console.log(header);
for (const off of out) {
  const row = keys.map(k =>
    `${hex(saves[k][off])} ${hex(saves[k][off + 1])} ${hex(saves[k][off + 2])}`
  ).join("   ");
  console.log(`${hexOff(off)}  ${row}`);
}
