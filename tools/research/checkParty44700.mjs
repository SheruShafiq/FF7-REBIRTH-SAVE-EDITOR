import fs from "fs";

const s005 = fs.readFileSync("saves/ff7rebirth005.sav");
const s013 = fs.readFileSync("saves/ff7rebirth013.sav");
const s014 = fs.readFileSync("saves/ff7rebirth014.sav");
const s020 = fs.readFileSync("saves/ff7rebirth020.sav");
const s021 = fs.readFileSync("saves/ff7rebirth021.sav");
const s026 = fs.readFileSync("saves/ff7rebirth026.sav");

const names = { 0: "Cloud", 1: "Barret", 2: "Tifa", 3: "Aerith", 4: "RedXIII", 5: "Yuffie", 6: "CaitSith", 7: "Zack", 8: "Sephiroth", 0x10: "-" };
const nm = (v) => names[v] !== undefined ? names[v] : "0x" + v.toString(16);
const saves = [["005", s005], ["013", s013], ["014", s014], ["020", s020], ["021", s021], ["026", s026]];

// The 0x44700 area shows [Tifa, Cloud, Barret] as uint32s in s005/s026 and [0,0,0] in island saves
// Let's look at the full context — what is before and after?
console.log("=== 0x44700 area: 12 uint32s starting at 0x446f0 ===");
saves.forEach(([n, b]) => {
  const parts = [];
  for (let i = 0; i < 12; i++) {
    const off = 0x446f0 + i * 4;
    const v = b.readUInt32LE(off);
    parts.push(`0x${off.toString(16)}=${nm(v)}(${v})`);
  }
  console.log(`s${n}: ${parts.join(", ")}`);
});

// Check 0x32bbc area
console.log("\n=== 0x32bb0 area (uint32) ===");
saves.forEach(([n, b]) => {
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const off = 0x32bb0 + i * 4;
    const v = b.readUInt32LE(off);
    parts.push(`0x${off.toString(16)}=${nm(v)}`);
  }
  console.log(`s${n}: ${parts.join(", ")}`);
});
