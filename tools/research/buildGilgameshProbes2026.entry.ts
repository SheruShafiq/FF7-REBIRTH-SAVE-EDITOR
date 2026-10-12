// Builds Gilgamesh phase-revert probe saves using the production engine.
//   npx esbuild scripts/buildGilgameshProbes2026.entry.ts --bundle --platform=node --format=esm --outfile=output/gilgamesh-probes/build.mjs
//   node output/gilgamesh-probes/build.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { GILGAMESH_PHASES, applyGilgameshPhaseRevert, detectGilgameshPhase } from "../../src/domain/rebirth/gilgameshPhases";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "output", "gilgamesh-probes");

const probes = [
  {
    dir: "probe-e-complete-to-gauntlet-unlocked",
    source: 18,
    target: 1,
    note: "THE BIG ONE: from a fully completed island back to 'gauntlet unlocked'. Expected: all three summon fights replayable, Gilgamesh door closed, Gilgamesh (not Chadley) appears after redoing the gauntlet.",
  },
  {
    dir: "probe-f-complete-to-before-gilgamesh",
    source: 18,
    target: 5,
    note: "From completed back to 'before Gilgamesh'. Expected: walk up to Gilgamesh in his hall and re-fight him; the three gauntlet fights stay completed.",
  },
  {
    dir: "probe-g-fight2-to-arrival",
    source: 15,
    target: 0,
    note: "From mid-gauntlet (2 fights done) back to 'arrival'. Expected: gate not activated, gauntlet locked, island as if just arrived.",
  },
  {
    dir: "probe-h-arrival-to-fight3-done",
    source: 12,
    target: 4,
    note: "Forward jump: from arrival to 'after fight 3'. Expected: all three fights marked done and the path to Gilgamesh open without ever fighting.",
  },
];

const readme: string[] = [
  "# Gilgamesh phase-revert probe saves (2026-06-12)",
  "",
  "Each folder contains a capture save patched with the production phase-revert",
  "engine. Copy the .sav into your save directory, load it, travel/observe the",
  "island state, ideally fight what should be fightable, then save to a NEW",
  "slot and keep the game-resaved file.",
  "",
  "Note: inventory is never touched, so protorelics/rewards stay as the source",
  "save had them.",
  "",
];

for (const probe of probes) {
  const sourceName = `ff7rebirth${String(probe.source).padStart(3, "0")}.sav`;
  const buffer = readFileSync(path.join(ROOT, "saves", "Gilgamesh Saves", sourceName));
  const view = new DataView(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));

  const result = applyGilgameshPhaseRevert(view, probe.target);
  const redetected = detectGilgameshPhase(view);

  if (redetected.detectedIndex !== probe.target) {
    throw new Error(`${probe.dir}: re-detection failed (${redetected.detectedIndex})`);
  }

  const dir = path.join(OUT, probe.dir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, sourceName), Buffer.from(view.buffer));

  const phase = GILGAMESH_PHASES[probe.target];
  console.log(`${probe.dir}: save ${probe.source} -> ${phase.label} (${result.bytesChanged} bytes, ${result.countersAdjusted} counters)`);
  readme.push(`## ${probe.dir}`, "", `- Source: saves/Gilgamesh Saves/${sourceName}`, `- Target phase: ${phase.label} (${phase.description})`, `- ${probe.note}`, "");
}

writeFileSync(path.join(OUT, "README.md"), readme.join("\n"));
console.log(`\nProbes written to ${OUT}`);
