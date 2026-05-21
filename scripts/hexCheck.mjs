import fs from "fs";

const s005 = fs.readFileSync("saves/ff7rebirth005.sav");
const s013 = fs.readFileSync("saves/ff7rebirth013.sav");
const s026 = fs.readFileSync("saves/ff7rebirth026.sav");

function hexBlock(off, len = 48) {
  for (const [n, buf] of [["s005", s005], ["s013", s013], ["s026", s026]]) {
    let row = `${n}: `;
    for (let i = 0; i < len; i++) {
      row += buf[off + i].toString(16).padStart(2, "0") + " ";
    }
    console.log(row);
  }
}

// Check around Hard Mode chapter flags at 0x448c8
console.log("=== Hard Mode chapter area (0x448b0) ===");
hexBlock(0x448b0, 64);

// Check around 0x44d2e (outfits) and 0x44d00
console.log("\n=== Outfit area (0x44cf0) ===");
hexBlock(0x44cf0, 64);

// The outfits are at 0x44d2e. What's at 0x44d10-0x44d2d?
console.log("\n=== Between 0x44d10-0x44d30 ===");
hexBlock(0x44d10, 32);

// Specifically look for party near 0x44fe3 (Stage hard mode flags)
console.log("\n=== Stage Hard Mode area (0x44fd0) ===");
hexBlock(0x44fd0, 48);
