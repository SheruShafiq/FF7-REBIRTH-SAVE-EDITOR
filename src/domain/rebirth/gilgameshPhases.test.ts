import { describe, expect, it } from "vitest";

import { captureView, changedOffsets, onlyChanges, openFixture, readCaptures, type ByteRange, type CaptureExcerpt } from "../../test/saveFixtures";
import { GILGAMESH_COUNTER_POINTS, GILGAMESH_DETECTION_OFFSETS, GILGAMESH_PATCH_POINTS } from "./gilgameshPhaseData";
import {
  GILGAMESH_PHASES,
  GILGAMESH_VERIFIED_TARGETS,
  applyGilgameshPhaseRevert,
  detectGilgameshPhase,
  previewGilgameshPhaseRevert,
} from "./gilgameshPhases";

describe("gilgamesh phase exposure", () => {
  it("only exposes the two in-game-verified actions", () => {
    // probe-e (gauntlet unlocked) and probe-f (before Gilgamesh) passed in
    // game on 2026-06-12; arrival reverts failed (probe-g) and stay internal.
    expect([...GILGAMESH_VERIFIED_TARGETS]).toEqual([1, 5]);
    expect(GILGAMESH_PHASES[1].id).toBe("gauntlet-unlocked");
    expect(GILGAMESH_PHASES[5].id).toBe("before-gilgamesh");
  });
});

// What the player keeps, written as literal offsets.
const PLAYER_RANGES: { label: string; range: ByteRange }[] = [
  { label: "party status", range: [0x10e218, 0x10e228] },
  { label: "party slot maps", range: [0x122ef8, 0x122f11] },
  { label: "party leader", range: [0x450c0, 0x450c4] },
  { label: "enemy intel and defeat counts", range: [0x450d0, 0x48f40] },
  { label: "party level", range: [0x4eec4, 0x4eec8] },
  { label: "challenge records", range: [0x4adf4, 0x4eec4] },
  { label: "items", range: [0x4fa68, 0x5fa68] },
  { label: "weapon and materia lists", range: [0x5fa68, 0x68a68] },
  { label: "weapon data", range: [0xb3a68, 0xb6a68] },
  { label: "materia data", range: [0xbfa68, 0xc7a68] },
  { label: "codex", range: [0x13c0000, 0x13d0000] },
  { label: "characters", range: [0x0, 0x900] },
];

describe("gilgamesh patch table", () => {
  it("never points at anything the player keeps", () => {
    const patched = [
      ...GILGAMESH_PATCH_POINTS.map((point) => point.offset),
      ...GILGAMESH_COUNTER_POINTS.flatMap((counter) => [0, 1, 2, 3].map((byte) => counter.offset + byte)),
    ];

    for (const offset of patched) {
      const hit = PLAYER_RANGES.find(({ range: [start, end] }) => offset >= start && offset < end);
      expect(hit?.label, `patch point 0x${offset.toString(16)}`).toBeUndefined();
    }
  });

  it("tells every pair of phases apart by at least three detection points", () => {
    const points = GILGAMESH_PATCH_POINTS.filter((point) => GILGAMESH_DETECTION_OFFSETS.includes(point.offset));
    expect(points).toHaveLength(18);

    for (let a = 0; a < GILGAMESH_PHASES.length; a += 1) {
      for (let b = a + 1; b < GILGAMESH_PHASES.length; b += 1) {
        const differing = points.filter((point) => (point.values[a] & point.mask) !== (point.values[b] & point.mask));
        expect(differing.length, `phase ${a} vs ${b}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

// One excerpt per island phase, cut from the saves the game wrote.
const excerpts = readCaptures<Record<string, CaptureExcerpt>>("gilgameshCaptures.json");
const loadPhase = (index: number): DataView => captureView(excerpts[String(index)]);

describe("gilgamesh phase model vs saves written by the game", () => {
  it("detects every capture as its own phase", () => {
    for (const phase of GILGAMESH_PHASES) {
      const detection = detectGilgameshPhase(loadPhase(phase.index));
      expect(detection.detectedIndex, `${phase.id}`).toBe(phase.index);
      expect(detection.bestMatches).toBe(detection.totalPoints);
    }
  });

  it("turns every phase into every other phase exactly as the game wrote it", () => {
    for (const from of GILGAMESH_PHASES) {
      for (const to of GILGAMESH_PHASES) {
        const view = loadPhase(from.index);
        const result = applyGilgameshPhaseRevert(view, to.index);
        // The excerpts hold only the patched bytes, so the whole buffer must match.
        const different = changedOffsets(loadPhase(to.index).buffer as ArrayBuffer, view.buffer as ArrayBuffer);

        expect(different.filter((offset) => !isUnpatchedBit(offset, view, loadPhase(to.index))), `${from.id} -> ${to.id}`).toEqual([]);
        expect(result.countersSkipped).toBe(false);
        if (from.index === to.index) expect(result).toMatchObject({ bytesChanged: 0, countersAdjusted: 0 });
      }
    }
  }, 60_000);

  it("previews report the work before it happens", () => {
    const view = loadPhase(6);
    const preview = previewGilgameshPhaseRevert(view, 1);

    expect(preview).toMatchObject({ alreadyAtTarget: false, countersSkipped: false, detection: { detectedIndex: 6 } });
    expect(preview.byteChanges).toBeGreaterThan(0);

    const result = applyGilgameshPhaseRevert(view, 1);
    expect(result.bytesChanged).toBe(preview.byteChanges);
    expect(result.countersAdjusted).toBe(preview.counterAdjustments.length);
  });
});

/** True when only bits outside the patch mask differ, which the writer must keep. */
function isUnpatchedBit(offset: number, actual: DataView, expected: DataView): boolean {
  const point = GILGAMESH_PATCH_POINTS.find((entry) => entry.offset === offset);

  return point !== undefined && ((actual.getUint8(offset) ^ expected.getUint8(offset)) & point.mask) === 0;
}

describe("gilgamesh replay on a finished save", () => {
  it("recognises a finished island whatever the player's defeat counts are", () => {
    for (const count of [0, 1, 3, 7, 200]) {
      const editor = openFixture("late");
      editor.getEnemyIntelRecords().forEach((enemy) => editor.setEnemyDefeatedCount(enemy.index, count));
      expect(editor.detectGilgameshPhase().detectedIndex, `${count} defeats each`).toBe(6);
    }
  }, 60_000);

  it.each(GILGAMESH_VERIFIED_TARGETS)("target %i keeps party level, enemy intel and inventory", (target) => {
    const editor = openFixture("late");
    const before = {
      enemies: editor.getEnemyIntelRecords(),
      inventory: editor.getInventorySnapshot(),
      partyExperience: editor.getSaveFile().dataView.getUint32(0x4eec4, true),
    };
    const allowed: ByteRange[] = [
      ...GILGAMESH_PATCH_POINTS.map(({ offset }): ByteRange => [offset, offset + 1]),
      [0x4104, 0x4108],
      [0x4144, 0x4148],
      [0x32b24, 0x32b28],
    ];

    expect(onlyChanges(editor, allowed, () => editor.applyGilgameshPhaseRevert(target)).length).toBeGreaterThan(0);
    expect(editor.getEnemyIntelRecords()).toEqual(before.enemies);
    expect(editor.getInventorySnapshot()).toEqual(before.inventory);
    expect(editor.getSaveFile().dataView.getUint32(0x4eec4, true)).toBe(before.partyExperience);
    expect(editor.detectGilgameshPhase().detectedIndex).toBe(target);
  });
});
