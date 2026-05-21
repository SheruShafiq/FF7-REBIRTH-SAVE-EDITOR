import fs from "fs";

const saves = {};
for (const n of ["005", "013", "014", "020", "026"]) {
  saves[n] = fs.readFileSync(`saves/ff7rebirth${n}.sav`);
}

function hexBlock(buf, off, len = 64) {
  let out = "";
  for (let i = 0; i < len; i++) {
    out += buf[off + i].toString(16).padStart(2, "0") + " ";
    if ((i + 1) % 16 === 0) out += "\n";
  }
  return out;
}

function showRange(label, off, len = 64) {
  console.log(`\n=== ${label} @ 0x${off.toString(16)} ===`);
  for (const [n, buf] of Object.entries(saves)) {
    console.log(`s${n}: ${hexBlock(buf, off, len)}`);
  }
}

// Show 0x4340-0x43c0 to see if there's a repeating party-like structure
showRange("0x4340 block", 0x4340, 128);

// Also check: what's at 0x44d00-0x44d30 (near outfit area)?
showRange("0x44d00 block", 0x44d00, 48);

// Show what's at 0x3c00 (near playtime)?
showRange("0x3c00 block", 0x3bf0, 32);
