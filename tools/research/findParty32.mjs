import fs from "fs";

const s005 = fs.readFileSync("saves/ff7rebirth005.sav");
const s026 = fs.readFileSync("saves/ff7rebirth026.sav");
const s013 = fs.readFileSync("saves/ff7rebirth013.sav");

const validIds = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 0x10]);
const names = { 0: "Cloud", 1: "Barret", 2: "Tifa", 3: "Aerith", 4: "RedXIII", 5: "Yuffie", 6: "CaitSith", 7: "Zack", 8: "Sephiroth", 0x10: "-" };
const nm = (b) => names[b] ?? `0x${b.toString(16)}`;

// Strategy: look for 3 UINT32 values (each 4 bytes) that are valid char IDs
// at aligned positions, differing between saves
console.log("=== 3×uint32 party search (aligned, unique, valid) ===");
let c1 = 0;
for (let off = 0; off < 0x60000; off += 4) {
  const a5 = s005.readUInt32LE(off);
  const b5 = s005.readUInt32LE(off + 4);
  const c5 = s005.readUInt32LE(off + 8);
  if (!validIds.has(a5) || !validIds.has(b5) || !validIds.has(c5)) continue;
  if (a5 === b5 || b5 === c5 || a5 === c5) continue;
  
  const a26 = s026.readUInt32LE(off);
  const b26 = s026.readUInt32LE(off + 4);
  const c26 = s026.readUInt32LE(off + 8);
  const a13 = s013.readUInt32LE(off);
  const b13 = s013.readUInt32LE(off + 4);
  const c13 = s013.readUInt32LE(off + 8);
  
  if (a5 !== a26 || b5 !== b26 || c5 !== c26 || a5 !== a13 || b5 !== b13 || c5 !== c13) {
    console.log(`0x${off.toString(16)}: s005=[${nm(a5)},${nm(b5)},${nm(c5)}] s013=[${nm(a13)},${nm(b13)},${nm(c13)}] s026=[${nm(a26)},${nm(b26)},${nm(c26)}]`);
    c1++;
  }
}
console.log(`\n${c1} uint32 party triples found`);

// Also search 0-1 byte char IDs as uint8 in specific alignment
// Look for [0x00, X, Y] where no dups, all valid, at 4-byte aligned offsets
console.log("\n=== 3×uint8 party at 4-byte alignment (0-0x10000) ===");
let c2 = 0;
for (let off = 0; off < 0x10000; off += 4) {
  const a5 = s005[off], b5 = s005[off + 1], c5 = s005[off + 2];
  if (!validIds.has(a5) || !validIds.has(b5) || !validIds.has(c5)) continue;
  if (a5 === b5 || b5 === c5 || a5 === c5) continue;
  
  const a26 = s026[off], b26 = s026[off + 1], c26 = s026[off + 2];
  const a13 = s013[off], b13 = s013[off + 1], c13 = s013[off + 2];
  
  if (a5 !== a26 || b5 !== b26 || c5 !== c26 || a5 !== a13 || b5 !== b13 || c5 !== c13) {
    console.log(`0x${off.toString(16)}: s005=[${nm(a5)},${nm(b5)},${nm(c5)}] s013=[${nm(a13)},${nm(b13)},${nm(c13)}] s026=[${nm(a26)},${nm(b26)},${nm(c26)}]`);
    c2++;
  }
}
console.log(`\n${c2} uint8 triples at 4-byte alignment found`);
