import fs from "fs";

const s005 = fs.readFileSync("saves/ff7rebirth005.sav");
const s011 = fs.readFileSync("saves/ff7rebirth011.sav");
const s026 = fs.readFileSync("saves/ff7rebirth026.sav");

const validIds = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 0x10]);
const names = {
  0: "Cloud",
  1: "Barret",
  2: "Tifa",
  3: "Aerith",
  4: "RedXIII",
  5: "Yuffie",
  6: "CaitSith",
  7: "Zack",
  8: "Sephiroth",
  0x10: "-",
};

const n = (b) => names[b] !== undefined ? names[b] : "0x" + b.toString(16);

// Scan 0x900 to 0x5000 for 3-byte no-duplicate char-ID triples that differ
console.log("=== Scanning 0x900-0x5000 for unique 3-char triples that differ ===");
let found = 0;
for (let off = 0x900; off < 0x5000; off++) {
  const a5 = s005[off], b5 = s005[off + 1], c5 = s005[off + 2];
  const a1 = s011[off], b1 = s011[off + 1], c1 = s011[off + 2];
  const a6 = s026[off], b6 = s026[off + 1], c6 = s026[off + 2];

  if (
    validIds.has(a5) && validIds.has(b5) && validIds.has(c5) &&
    a5 !== b5 && b5 !== c5 && a5 !== c5
  ) {
    if (a5 !== a6 || b5 !== b6 || c5 !== c6) {
      const msg = `0x${off.toString(16)}: s005=[${n(a5)},${n(b5)},${n(c5)}] s011=[${n(a1)},${n(b1)},${n(c1)}] s026=[${n(a6)},${n(b6)},${n(c6)}]`;
      console.log(msg);
      found++;
    }
  }
}

// Also: search for [Cloud, X, Y] in save005 vs save026 (no-dup, valid) anywhere in the file
// where they DIFFER between the two saves
console.log(`\nFound ${found} triples in 0x900-0x5000`);

// Also scan the whole file for [Cloud, X, Y] triples where s011 shows a DIFFERENT valid char
console.log("\n=== Scanning whole file for [Cloud,X,Y] triples (unique) differing s005 vs s011 ===");
let cloud_triples = 0;
for (let off = 0; off < s005.length - 2; off++) {
  const a5 = s005[off], b5 = s005[off + 1], c5 = s005[off + 2];
  const a1 = s011[off], b1 = s011[off + 1], c1 = s011[off + 2];

  if (
    a5 === 0 && validIds.has(b5) && validIds.has(c5) &&
    b5 !== 0 && c5 !== 0 && b5 !== c5
  ) {
    if (b5 !== b1 || c5 !== c1) {
      const a6 = s026[off], b6 = s026[off + 1], c6 = s026[off + 2];
      const msg = `0x${off.toString(16)}: s005=[${n(a5)},${n(b5)},${n(c5)}] s011=[${n(a1)},${n(b1)},${n(c1)}] s026=[${n(a6)},${n(b6)},${n(c6)}]`;
      console.log(msg);
      cloud_triples++;
      if (cloud_triples > 200) { console.log("...truncated"); break; }
    }
  }
}
console.log(`\nFound ${cloud_triples} [Cloud,X,Y] triples differing s005 vs s011`);
