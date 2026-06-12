// Raw hexdumps of party-related regions across all capture saves and the
// Zack/Sephiroth community saves.
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

const files = [
  ...Array.from({ length: 9 }, (_, i) => ({ id: `s${i + 1}`, p: `saves/ff7rebirth${String(i + 1).padStart(3, "0")}.sav` })),
  { id: "zs1-seph", p: "saves/Zack and Sephiroth Saves/SephirothSave-39-1-1737908083/ff7rebirth013.sav" },
  { id: "zs2-seph-cloud-zack", p: "saves/Zack and Sephiroth Saves/SephirothWithCloudZack-39-2-1737911772/ff7rebirth013.sav" },
  { id: "zs3-seph-party", p: "saves/Zack and Sephiroth Saves/Sephiroth With Party-39-3-1737969249/ff7rebirth020.sav" },
  { id: "zs4-zack-party", p: "saves/Zack and Sephiroth Saves/Zack With Party-39-4-1737969311/ff7rebirth021.sav" },
  { id: "zs5-seph-zack-party", p: "saves/Zack and Sephiroth Saves/Sephiroth and Zack with Party-39-5-1737969390/ff7rebirth022.sav" },
];

for (const f of files) f.buf = readFileSync(path.join(ROOT, f.p));

const regions = [
  { label: "preset-index 0x10e50-0x10e68", start: 0x10e50, len: 0x18 },
  { label: "mystery 0x10e210-0x10e238", start: 0x10e210, len: 0x28 },
  { label: "slot maps 0x122ee8-0x122f20", start: 0x122ee8, len: 0x38 },
  { label: "ctx0 party fields 0xe0180-0xe01b0", start: 0xe0180, len: 0x30 },
  { label: "ctx1 party fields 0xe0740-0xe0770", start: 0xe0740, len: 0x30 },
  { label: "ctx2 party fields 0xe0d00-0xe0d30", start: 0xe0d00, len: 0x30 },
  { label: "leader 0x450b8-0x450d0", start: 0x450b8, len: 0x18 },
  { label: "ctx0 header 0xe0000-0xe0040", start: 0xe0000, len: 0x40 },
];

for (const region of regions) {
  console.log(`\n## ${region.label}`);
  for (const f of files) {
    const bytes = f.buf.subarray(region.start, region.start + region.len);
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" ");
    console.log(`${f.id.padEnd(20)} ${hex}`);
  }
}
