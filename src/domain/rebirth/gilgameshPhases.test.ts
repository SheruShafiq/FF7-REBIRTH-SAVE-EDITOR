import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { GILGAMESH_COUNTER_POINTS, GILGAMESH_PATCH_POINTS } from "./gilgameshPhaseData";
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

function savePath(n: number): string {
  return path.resolve(process.cwd(), "saves", "Gilgamesh Saves", `ff7rebirth${String(n).padStart(3, "0")}.sav`);
}

const capturesAvailable = GILGAMESH_PHASES.every((phase) => existsSync(savePath(phase.saveId)));

const viewCache = new Map<number, Buffer>();
function loadView(saveId: number): DataView {
  if (!viewCache.has(saveId)) {
    viewCache.set(saveId, readFileSync(savePath(saveId)));
  }
  const buffer = viewCache.get(saveId)!;
  return new DataView(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
}

describe.skipIf(!capturesAvailable)("gilgamesh phase model vs reference captures", () => {
  it("detects every capture as its own phase", () => {
    for (const phase of GILGAMESH_PHASES) {
      const detection = detectGilgameshPhase(loadView(phase.saveId));
      expect(detection.detectedIndex, `save ${phase.saveId} should detect as ${phase.id}`).toBe(phase.index);
      expect(detection.bestMatches).toBe(detection.totalPoints);
    }
  });

  it("reverting a capture to its own phase changes nothing", () => {
    for (const phase of GILGAMESH_PHASES) {
      const view = loadView(phase.saveId);
      const result = applyGilgameshPhaseRevert(view, phase.index);
      expect(result.bytesChanged, `save ${phase.saveId} -> itself`).toBe(0);
      expect(result.countersAdjusted).toBe(0);
    }
  });

  it("reverts every capture to every other phase byte-exactly on the patched surface", () => {
    for (const from of GILGAMESH_PHASES) {
      for (const to of GILGAMESH_PHASES) {
        if (from.index === to.index) continue;

        const view = loadView(from.saveId);
        const target = loadView(to.saveId);
        const result = applyGilgameshPhaseRevert(view, to.index);

        expect(result.countersSkipped, `${from.saveId}->${to.saveId} counters`).toBe(false);

        // All patch points must now equal the target capture on their masks.
        for (const point of GILGAMESH_PATCH_POINTS) {
          const written = view.getUint8(point.offset) & point.mask;
          const expected = target.getUint8(point.offset) & point.mask;
          expect(written, `${from.saveId}->${to.saveId} @0x${point.offset.toString(16)}`).toBe(expected);
        }

        // Counters: delta from a clean capture must land exactly on the
        // target capture's values.
        for (const counter of GILGAMESH_COUNTER_POINTS) {
          expect(view.getUint32(counter.offset, true), `${from.saveId}->${to.saveId} counter 0x${counter.offset.toString(16)}`)
            .toBe(target.getUint32(counter.offset, true));
        }

        // And the reverted save must now detect as the target phase.
        expect(detectGilgameshPhase(view).detectedIndex, `${from.saveId}->${to.saveId} re-detect`).toBe(to.index);
      }
    }
  });

  it("never touches party, inventory, or codex regions", () => {
    const protectedRanges = [
      { label: "party-global", start: 0x10e218, end: 0x10e228 },
      { label: "party-slot-maps", start: 0x122ef8, end: 0x122f11 },
      { label: "party-leader", start: 0x450c0, end: 0x450c4 },
      { label: "inventory-table", start: 0x4fa68, end: 0x57768 },
      { label: "codex-bitmaps", start: 0x13c0000, end: 0x13d0000 },
    ];

    for (const point of GILGAMESH_PATCH_POINTS) {
      const hit = protectedRanges.find((r) => point.offset >= r.start && point.offset < r.end);
      expect(hit, `patch point 0x${point.offset.toString(16)} inside ${hit?.label}`).toBeUndefined();
    }
  });

  it("previews report the work before it happens", () => {
    const view = loadView(18);
    const preview = previewGilgameshPhaseRevert(view, 1);

    expect(preview.detection.detectedIndex).toBe(6);
    expect(preview.byteChanges).toBeGreaterThan(0);
    expect(preview.countersSkipped).toBe(false);
    expect(preview.alreadyAtTarget).toBe(false);

    const result = applyGilgameshPhaseRevert(view, 1);
    expect(result.bytesChanged).toBe(preview.byteChanges);
    expect(result.countersAdjusted).toBe(preview.counterAdjustments.length);
  });
});
