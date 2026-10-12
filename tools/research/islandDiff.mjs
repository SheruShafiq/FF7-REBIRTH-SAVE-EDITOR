import fs from "fs";

// Load all island saves to compare
const saveNums = ["013", "014", "015", "016", "017", "018", "019", "020", "021"];
const saves = {};
for (const n of saveNums) {
  const path = `saves/ff7rebirth${n}.sav`;
  if (fs.existsSync(path)) {
    saves[n] = fs.readFileSync(path);
  }
}

console.log("Available saves:", Object.keys(saves).join(", "));
const keys = Object.keys(saves);
const baseKey = keys[0];

// Find bytes that differ between save013 and save014 specifically
// (party selection moment)
const s013 = saves["013"];
const s014 = saves["014"];
const s005 = fs.readFileSync("saves/ff7rebirth005.sav");

const validIds = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 0x10]);
const names = { 0: "Cloud", 1: "Barret", 2: "Tifa", 3: "Aerith", 4: "RedXIII", 5: "Yuffie", 6: "CaitSith", 7: "Zack", 8: "Sephiroth", 0x10: "-" };

// Scan all saves, showing bytes where the value looks like a char ID
// and changes between s013 and one of the later saves
console.log("\n=== Bytes with valid char IDs that differ s013→s014 ===");
let count = 0;
for (let off = 0; off < s013.length - 2; off++) {
  const v13 = s013[off];
  const v14 = s014[off];
  if (validIds.has(v13) && validIds.has(v14) && v13 !== v14) {
    // Check if the following byte also looks like char ID (i.e., party triplet)
    const n13 = s013[off + 1], n14 = s014[off + 1];
    const m13 = s013[off + 2], m14 = s014[off + 2];
    if (validIds.has(n13) && validIds.has(n14) && validIds.has(m13) && validIds.has(m14)) {
      const nm = (b) => names[b] ?? `0x${b.toString(16)}`;
      const v5 = s005[off];
      console.log(`0x${off.toString(16)}: s005=[${nm(v5)},${nm(s005[off+1])},${nm(s005[off+2])}]  s013=[${nm(v13)},${nm(n13)},${nm(m13)}]  s014=[${nm(v14)},${nm(n14)},${nm(m14)}]`);
      count++;
      if (count > 50) { console.log("...truncated"); break; }
    }
  }
}
console.log(`\nFound ${count} candidate triples.`);

// Also show difference count per 0x1000 region between s013 and s014
console.log("\n=== Diff density per 4KB block s013→s014 ===");
for (let block = 0; block < s013.length; block += 0x1000) {
  let diffs = 0;
  for (let off = block; off < Math.min(block + 0x1000, s013.length); off++) {
    if (s013[off] !== s014[off]) diffs++;
  }
  if (diffs > 0) {
    console.log(`0x${block.toString(16).padStart(5,"0")}-0x${(block+0xfff).toString(16).padStart(5,"0")}: ${diffs} diffs`);
  }
}
