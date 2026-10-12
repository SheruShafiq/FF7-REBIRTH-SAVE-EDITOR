import { readFileSync } from "fs";

const A = readFileSync("/Users/sheru/Documents/DEV_Personal/rebirthSaveEditor/saves/before patch.sav");
const B = readFileSync("/Users/sheru/Documents/DEV_Personal/rebirthSaveEditor/saves/afterPatch.sav");
const C = readFileSync("/Users/sheru/Documents/DEV_Personal/rebirthSaveEditor/saves/afterPatchLoadedIn.sav");

function h(n) { return "0x" + n.toString(16).padStart(2, "0").toUpperCase(); }
function off(n) { return "0x" + n.toString(16).padStart(8, "0").toUpperCase(); }
function tag(a, b, c) {
  if (a === b && b !== c) return " [UNPATCHED+CHADLEY_WROTE]";
  if (a !== b && b === c) return " [PATCH STUCK]";
  if (a !== b && a === c) return " [PATCH REVERTED by game]";
  return " [ALL THREE DIFFER]";
}
function row(i) {
  const a = A[i], b = B[i], c = C[i];
  return off(i) + "  A=" + h(a) + "  B=" + h(b) + "  C=" + h(c) + tag(a, b, c);
}
function scanRange(label, start, end) {
  console.log("\n=== " + label + " [" + off(start) + " - " + off(end - 1) + "] ===");
  let found = 0;
  for (let i = start; i < end; i++) {
    if (A[i] !== B[i] || B[i] !== C[i]) { console.log(row(i)); found++; }
  }
  if (!found) console.log("  (no differences)");
}

// Core quest / story flags region
scanRange("Quest/Story flags", 0x448c0, 0x44980);
scanRange("Regional event flags", 0x44980, 0x45080);
scanRange("Unknown progress bits", 0x45080, 0x46000);

// Scene state near 0xE3F71
scanRange("Scene state ~0xE3F71", 0xE3F50, 0xE3FA0);

// Encounter triggers
scanRange("Encounter trigger 0xE1F80-0xE1F90", 0xE1F80, 0xE1F90);

// World object / scene IDs
scanRange("Scene IDs 0xE3E70-0xE3EB0", 0xE3E70, 0xE3EB0);

// Low-offset saves metadata
scanRange("Save metadata 0x1200-0x1300", 0x1200, 0x1300);
scanRange("Save metadata 0x3C00-0x3E00", 0x3C00, 0x3E00);

// 0x48FF0 block
scanRange("Unknown 0x48FE0-0x49010", 0x48FE0, 0x49010);

// Gilgamesh aftermath blocks
scanRange("Gilgamesh aftermath 0x49a30-0x49a50", 0x49A30, 0x49A50);
scanRange("Post-battle hidden 0x46760-0x46790", 0x46760, 0x46790);

// The 0x44a41 Genji unlock byte
scanRange("Genji unlock 0x44A30-0x44A60", 0x44A30, 0x44A60);

// Any completely new flag in the completed-but-not-Chadley range
scanRange("Extended quest range 0x46000-0x47000", 0x46000, 0x47000);
