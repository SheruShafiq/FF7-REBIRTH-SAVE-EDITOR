// Scan for active battle-party formation bytes.
// Strategy: search both save005 (early game) and save026 (late game) for triples
// of bytes that are all valid character IDs {0x00-0x08, 0x10}, then report offsets
// where the two saves DIFFER in those triples — those are candidates for the
// active party slot storage.
import { readFileSync } from "node:fs";

const VALID_CHARS = new Set([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x10]);
const CHAR_NAMES = {
  0x00: "Cloud", 0x01: "Barret", 0x02: "Tifa", 0x03: "Aerith",
  0x04: "Red XIII", 0x05: "Yuffie", 0x06: "Cait Sith", 0x07: "Zack",
  0x08: "Sephiroth", 0x10: "-"
};

const saves = [
  { path: "saves/ff7rebirth005.sav", label: "save005" },
  { path: "saves/ff7rebirth011.sav", label: "save011" },
  { path: "saves/ff7rebirth026.sav", label: "save026" },
];

const bufs = saves.map((s) => readFileSync(s.path));
const len = Math.min(...bufs.map((b) => b.length));

console.log(`Scanning ${len.toLocaleString()} bytes for valid-character triples that differ across saves...\n`);

const hits = [];

// Scan all alignments (byte, uint32, and stride-0x10 patterns)
function check(offset, stride) {
  const triples = saves.map((s, i) => {
    const a = bufs[i][offset];
    const b = bufs[i][offset + stride];
    const c = bufs[i][offset + stride * 2];
    return [a, b, c];
  });

  // All values must be valid character IDs
  if (!triples.every(([a, b, c]) => VALID_CHARS.has(a) && VALID_CHARS.has(b) && VALID_CHARS.has(c))) return;

  // At least one value must differ between saves
  const allSame = triples.every(([a, b, c]) =>
    a === triples[0][0] && b === triples[0][1] && c === triples[0][2]
  );
  if (allSame) return;

  // At least one save must have all 3 unique (no duplicates — real party)
  const hasUniqueParty = triples.some(([a, b, c]) => a !== b && b !== c && a !== c);
  if (!hasUniqueParty) return;

  hits.push({ offset, stride, triples });
}

for (let offset = 0; offset + 2 < len; offset++) {
  // Byte stride = 1 (packed uint8 triples)
  check(offset, 1);
}
// Also check uint32 stride = 4
for (let offset = 0; offset + 8 < len; offset += 4) {
  check(offset, 4);
}

console.log(`Found ${hits.length} candidates.\n`);

// Show top candidates, grouped
const shown = new Set();
let count = 0;
for (const { offset, stride, triples } of hits) {
  const key = `${offset}:${stride}`;
  if (shown.has(key)) continue;
  shown.add(key);
  if (count++ > 80) { console.log("... (truncated)"); break; }
  const offHex = `0x${offset.toString(16).padStart(8, "0")}`;
  const rows = triples.map((t, i) =>
    `  ${saves[i].label}: [${t.map((v) => `0x${v.toString(16).padStart(2, "0")} (${CHAR_NAMES[v] ?? "?"})  `).join(", ")}]`
  );
  console.log(`${offHex} stride=${stride}:\n${rows.join("\n")}\n`);
}
