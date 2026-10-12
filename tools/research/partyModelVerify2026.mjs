// Verifies the 2026-06 party model against every capture and community save.
//
// Model under test:
// - Global party block: leader u8 @0x10e21b, charStatus[9] @0x10e21c
//   (00 = not in roster, 01 = active party, 03 = story-locked, 05 = reserve)
// - Active preset index u8 @0x10e58 (0-based)
// - Global leader u8 @0x450c0
// - Slot map (char id -> slot) 9 bytes @0x122ef8, second map near 0x122f00 (alignment probed)
// - Preset contexts @0xe0000/0xe05c0/0xe0b80:
//     +0x184 primary, +0x186 charStatus[9], +0x195 active list, +0x1a4 reserve list
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const NAMES = ["Cloud", "Barret", "Tifa", "Aerith", "Red", "Yuffie", "Cait", "Zack", "Seph"];

const files = [
  { id: "s1", p: "saves/ff7rebirth001.sav", active: [0, 2, 5], leader: 0, presetIdx: 0, presets: [[0, 2, 5], [0, 1, 3], [0, 1, 2]] },
  { id: "s2", p: "saves/ff7rebirth002.sav", active: [0, 2, 3], leader: 0, presetIdx: 0, presets: [[0, 2, 3], [0, 1, 3], [0, 1, 2]] },
  { id: "s3", p: "saves/ff7rebirth003.sav", active: [0, 4, 3], leader: 0, presetIdx: 0, presets: [[0, 4, 3], [0, 1, 3], [0, 1, 2]] },
  { id: "s4", p: "saves/ff7rebirth004.sav", active: [0, 1, 3], leader: 0, presetIdx: 1, presets: [[0, 4, 3], [0, 1, 3], [0, 1, 2]] },
  { id: "s5", p: "saves/ff7rebirth005.sav", active: [0, 5, 3], leader: 0, presetIdx: 0, presets: [[0, 5, 3], [0, 1, 4], [2, 3, 5]] },
  { id: "s6", p: "saves/ff7rebirth006.sav", active: [0, 4, 3], leader: 0, presetIdx: 0, presets: [[0, 4, 3], [0, 1, 4], [2, 3, 5]] },
  { id: "s7", p: "saves/ff7rebirth007.sav", active: [2, 4, 3], leader: 2, presetIdx: 0, presets: [[2, 4, 3], [0, 1, 4], [2, 3, 5]] },
  { id: "s8", p: "saves/ff7rebirth008.sav", active: [1, 0, 5], leader: 1, presetIdx: 0, presets: [[1, 0, 5], [0, 1, 4], [2, 3, 5]] },
  { id: "s9", p: "saves/ff7rebirth009.sav", active: [0, 4, 5], leader: 0, presetIdx: 0, presets: [[0, 4, 5], [2, 3, 5], [0, 4, 1]] },
  { id: "zs1", p: "saves/Zack and Sephiroth Saves/SephirothSave-39-1-1737908083/ff7rebirth013.sav", note: "Sephiroth solo" },
  { id: "zs2", p: "saves/Zack and Sephiroth Saves/SephirothWithCloudZack-39-2-1737911772/ff7rebirth013.sav", note: "Seph leader + Cloud + Zack" },
  { id: "zs3", p: "saves/Zack and Sephiroth Saves/Sephiroth With Party-39-3-1737969249/ff7rebirth020.sav", note: "Cloud + Sephiroth" },
  { id: "zs4", p: "saves/Zack and Sephiroth Saves/Zack With Party-39-4-1737969311/ff7rebirth021.sav", note: "Cloud + Zack (+Aerith?)" },
  { id: "zs5", p: "saves/Zack and Sephiroth Saves/Sephiroth and Zack with Party-39-5-1737969390/ff7rebirth022.sav", note: "Cloud + Zack + Seph in roster" },
];

const GLOBAL_LEADER = 0x10e21b;
const GLOBAL_STATUS = 0x10e21c;
const PRESET_INDEX = 0x10e58;
const LEADER_450 = 0x450c0;
const SLOT_MAP_1 = 0x122ef8;
const CTX = [0xe0000, 0xe05c0, 0xe0b80];

let failures = 0;
function check(label, cond, detail = "") {
  if (!cond) {
    failures++;
    console.log(`  FAIL ${label} ${detail}`);
  }
}

function statusToParty(status) {
  const active = [], reserve = [], locked = [];
  status.forEach((v, ch) => {
    if (v === 1) active.push(ch);
    else if (v === 5) reserve.push(ch);
    else if (v === 3) locked.push(ch);
  });
  return { active, reserve, locked };
}

function slotMapToFormation(map) {
  const slots = {};
  map.forEach((slot, ch) => { if (slot !== 0xff) slots[slot] = ch; });
  return Object.keys(slots).sort((a, b) => a - b).map((k) => slots[k]);
}

function fmt(ids) { return ids.map((c) => NAMES[c] ?? c).join("/") || "(none)"; }

for (const f of files) {
  const buf = readFileSync(path.join(ROOT, f.p));
  const status = [...buf.subarray(GLOBAL_STATUS, GLOBAL_STATUS + 9)];
  const globalParty = statusToParty(status);
  const leader = buf[GLOBAL_LEADER];
  const leader450 = buf[LEADER_450];
  const presetIdx = buf[PRESET_INDEX];
  const map1 = [...buf.subarray(SLOT_MAP_1, SLOT_MAP_1 + 9)];
  const formation1 = slotMapToFormation(map1);

  console.log(`\n${f.id}: globalStatus=[${status.join(",")}] -> active {${fmt(globalParty.active)}} reserve {${fmt(globalParty.reserve)}} locked {${fmt(globalParty.locked)}}`);
  console.log(`  leader@10e21b=${NAMES[leader] ?? leader} leader@450c0=${NAMES[leader450] ?? leader450} presetIdx=${presetIdx} slotMap1=${fmt(formation1)}`);

  if (f.active) {
    const expSet = [...f.active].sort((a, b) => a - b).join(",");
    check("global-status-active", globalParty.active.join(",") === expSet, `got {${fmt(globalParty.active)}} want {${fmt([...f.active].sort((a, b) => a - b))}}`);
    check("slot-map-order", formation1.join(",") === f.active.join(","), `got ${fmt(formation1)} want ${fmt(f.active)}`);
    check("leader-450c0", leader450 === f.leader, `got ${leader450} want ${f.leader}`);
    check("preset-index", presetIdx === f.presetIdx, `got ${presetIdx} want ${f.presetIdx}`);
    // 0x10e21b: suspected leader byte — compare but report only
    if (leader !== f.leader) console.log(`  NOTE leader@10e21b=${leader} but expected leader=${f.leader}`);
  }

  CTX.forEach((base, i) => {
    const ctxStatus = [...buf.subarray(base + 0x186, base + 0x186 + 9)];
    const ctxParty = statusToParty(ctxStatus);
    const primary = buf[base + 0x184];
    const list = [...buf.subarray(base + 0x195, base + 0x195 + 15)].filter((v) => v !== 0x10);
    const reserve = [...buf.subarray(base + 0x1a4, base + 0x1a4 + 12)].filter((v) => v !== 0x10);
    console.log(`  ctx${i}: primary=${NAMES[primary] ?? primary} status->active {${fmt(ctxParty.active)}} reserve {${fmt(ctxParty.reserve)}} | list=[${fmt(list)}] reserveList=[${fmt(reserve)}]`);

    if (f.presets) {
      const exp = [...f.presets[i]].sort((a, b) => a - b).join(",");
      check(`ctx${i}-status-members`, ctxParty.active.join(",") === exp, `got {${fmt(ctxParty.active)}} want {${fmt([...f.presets[i]].sort((a, b) => a - b))}}`);
    }
  });
}

// ── second slot map alignment probe ────────────────────────────────────────────
console.log("\n# second slot map alignment probe (bases 0x122efe..0x122f10)");
for (let base = 0x122efe; base <= 0x122f10; base++) {
  let plausible = 0;
  for (const f of files.filter((x) => x.active)) {
    const buf = readFileSync(path.join(ROOT, f.p));
    const map = [...buf.subarray(base, base + 9)];
    const formation = slotMapToFormation(map);
    const valid = map.every((v) => v === 0xff || v <= 8) && formation.length >= 1 && formation.length <= 3;
    if (valid) plausible++;
  }
  if (plausible >= 8) {
    console.log(`base 0x${base.toString(16)}: plausible in ${plausible}/9 capture saves`);
    for (const f of files.filter((x) => x.active)) {
      const buf = readFileSync(path.join(ROOT, f.p));
      const formation = slotMapToFormation([...buf.subarray(base, base + 9)]);
      console.log(`  ${f.id}: ${fmt(formation)} (active: ${fmt(f.active)})`);
    }
  }
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
