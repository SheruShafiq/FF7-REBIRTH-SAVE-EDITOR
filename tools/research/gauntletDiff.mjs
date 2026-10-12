import { readFileSync } from "fs";
const s14 = readFileSync("saves/ff7rebirth014.sav");
const s20 = readFileSync("saves/ff7rebirth020.sav");
const s26 = readFileSync("saves/ff7rebirth026.sav");

// Tight ranges covering exactly the offsets our current patches touch
const ranges = [
  [0x32b00, 0x32c00],
  [0x3da0, 0x3db0],
  [0x44800, 0x47000],
  [0x48000, 0x4a000],
  [0x4e000, 0x50100],
  [0xe1f80, 0xe1f90],
  [0xe3e70, 0xe3eb0],
  [0xe3a70, 0xe3a90],
  [0xe3f60, 0xe3f80],
  [0x55060, 0x55090],
  [0x62120, 0x62150],
  [0xc1120, 0xc1140],
  [0x10e300, 0x10e320],
  [0x13c550, 0x13c5d0],
  [0x627d40, 0x627eb0],
  [0x628d30, 0x628d90],
  [0x629dc0, 0x62a280],
  [0x636860, 0x636870],
];

const diffs = [];
for (const [start, end] of ranges) {
  for (let off = start; off < end; off++) {
    if (s14[off] !== s20[off]) {
      diffs.push({ off, v14: s14[off], v20: s20[off], v26: s26[off] });
    }
  }
}

console.log(`s14 vs s20 diffs in patched regions: ${diffs.length}`);
diffs.forEach(({ off, v14, v20, v26 }) => {
  console.log(
    `0x${off.toString(16).padStart(8, "0")}: s14=0x${v14.toString(16).padStart(2, "0")} s20=0x${v20.toString(16).padStart(2, "0")} s26=0x${v26.toString(16).padStart(2, "0")}`,
  );
});
