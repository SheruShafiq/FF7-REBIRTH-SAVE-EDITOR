// Builds party-editor probe saves from the reference captures using the
// production writer. Bundled and executed via:
//   npx esbuild scripts/buildPartyProbes2026.entry.ts --bundle --platform=node --format=esm --outfile=output/party-probes/build.mjs
//   node output/party-probes/build.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { readPartyFormation, writePartyFormation } from "../../src/domain/rebirth/partyFormation";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "output", "party-probes");
const NAMES = ["Cloud", "Barret", "Tifa", "Aerith", "RedXIII", "Yuffie", "CaitSith", "Zack", "Sephiroth"];

const probes = [
  {
    dir: "probe-a-normal-cloud-red-barret",
    source: 3,
    formation: [0, 4, 1],
    note: "Normal mode. Expected in game: Cloud / Red XIII / Barret. This was the historical failing target.",
  },
  {
    dir: "probe-b-normal-zack-sephiroth",
    source: 1,
    formation: [0, 7, 8],
    note: "Normal mode guests. Expected in game: Cloud / Zack / Sephiroth.",
  },
  {
    dir: "probe-c-hard-tifa-yuffie-duo",
    source: 7,
    formation: [2, 5, 0x10],
    note: "Hard mode short party. Expected in game: Tifa / Yuffie, third slot empty.",
  },
  {
    dir: "probe-d-hard-sephiroth-leader",
    source: 5,
    formation: [8, 7, 2],
    note: "Hard mode guest leader. Expected in game: Sephiroth / Zack / Tifa with Sephiroth leading.",
  },
];

const readme: string[] = [
  "# Party editor probe saves (2026-06-12)",
  "",
  "Each folder contains a save patched with the verified party model. Copy the",
  ".sav into your save directory (it keeps its original slot number), load it,",
  "check the party in the field AND in the party menu, ideally win one battle,",
  "then save to a NEW slot and bring that game-resaved file back for diffing.",
  "",
];

for (const probe of probes) {
  const sourceName = `ff7rebirth${String(probe.source).padStart(3, "0")}.sav`;
  const buffer = readFileSync(path.join(ROOT, "saves", sourceName));
  const view = new DataView(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));

  const result = writePartyFormation(view, probe.formation);
  const snapshot = readPartyFormation(view);

  const dir = path.join(OUT, probe.dir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, sourceName), Buffer.from(view.buffer));

  const formationLabel = snapshot.active.map((ch) => NAMES[ch] ?? "Empty").join(" / ");
  console.log(`${probe.dir}: ${formationLabel} (${result.changed} bytes changed, preset synced: ${result.presetSynced})`);
  readme.push(`## ${probe.dir}`, "", `- Source: saves/${sourceName}`, `- Written formation: ${formationLabel}`, `- ${probe.note}`, "");
}

writeFileSync(path.join(OUT, "README.md"), readme.join("\n"));
console.log(`\nProbes written to ${OUT}`);
