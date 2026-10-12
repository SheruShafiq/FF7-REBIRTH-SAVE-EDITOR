import fs from "fs";

const saves = {};
for (const n of ["005", "014", "020", "026"]) {
  saves[n] = fs.readFileSync(`saves/ff7rebirth${n}.sav`);
}

const chars = ["Cloud", "Barret", "Tifa", "Aerith", "RedXIII", "Yuffie", "CaitSith", "Zack", "Sephiroth"];

// Find bytes in 0x0-0x900 that differ between saves
const diffs = [];
for (let off = 0; off < 0x900; off++) {
  const v5 = saves["005"][off];
  const v14 = saves["014"][off];
  const v20 = saves["020"][off];
  const v26 = saves["026"][off];
  if (v5 !== v14 || v5 !== v20 || v5 !== v26) {
    diffs.push({ off, v5, v14, v20, v26 });
  }
}

// Filter out the known stat area (0x30-0xb0 per char, 0x0-0x30 range might be weapons/equipment)
const filtered = diffs.filter(d => {
  const rel = d.off % 0x100;
  return !(rel >= 0x30 && rel <= 0xb0);
});

console.log(`Total diffs in 0x0-0x8FF: ${diffs.length}, outside stats: ${filtered.length}`);
for (const d of filtered) {
  const charIdx = Math.floor(d.off / 0x100);
  const rel = d.off % 0x100;
  const cn = chars[charIdx] || `char${charIdx}`;
  console.log(`${cn} @ +0x${rel.toString(16).padStart(2,"0")}  s005=0x${d.v5.toString(16)} s014=0x${d.v14.toString(16)} s020=0x${d.v20.toString(16)} s026=0x${d.v26.toString(16)}`);
}
