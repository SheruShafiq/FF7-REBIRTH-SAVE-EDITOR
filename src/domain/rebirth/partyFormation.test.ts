import { closeSync, existsSync, openSync, readFileSync, readSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  PARTY_CHAR_STATUS_ACTIVE,
  PARTY_CHAR_STATUS_RESERVE,
  PARTY_FORMATION_ACTIVE_LIST_LENGTH,
  PARTY_FORMATION_ACTIVE_OFFSET,
  PARTY_FORMATION_CHARACTER_COUNT,
  PARTY_FORMATION_CONTEXTS,
  PARTY_FORMATION_EMPTY_ID,
  PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET,
  PARTY_FORMATION_PRIMARY_OFFSET,
  PARTY_FORMATION_SLOT_MAP_OFFSET,
  PARTY_FORMATION_STATUS_OFFSET,
  PARTY_GLOBAL_STATUS_OFFSET,
  PARTY_PRESET_INDEX_OFFSET,
  readPartyFormation,
  writePartyFormation,
} from "./partyFormation";

// Controlled reference captures (see README ticket 1). Each entry documents
// the in-game state the save was created with.
const captures = [
  { n: 1, active: [0, 2, 5], presetIdx: 0, presets: [[0, 2, 5], [0, 1, 3], [0, 1, 2]] },
  { n: 2, active: [0, 2, 3], presetIdx: 0, presets: [[0, 2, 3], [0, 1, 3], [0, 1, 2]] },
  { n: 3, active: [0, 4, 3], presetIdx: 0, presets: [[0, 4, 3], [0, 1, 3], [0, 1, 2]] },
  { n: 4, active: [0, 1, 3], presetIdx: 1, presets: [[0, 4, 3], [0, 1, 3], [0, 1, 2]] },
  { n: 5, active: [0, 5, 3], presetIdx: 0, presets: [[0, 5, 3], [0, 1, 4], [2, 3, 5]] },
  { n: 6, active: [0, 4, 3], presetIdx: 0, presets: [[0, 4, 3], [0, 1, 4], [2, 3, 5]] },
  { n: 7, active: [2, 4, 3], presetIdx: 0, presets: [[2, 4, 3], [0, 1, 4], [2, 3, 5]] },
  { n: 8, active: [1, 0, 5], presetIdx: 0, presets: [[1, 0, 5], [0, 1, 4], [2, 3, 5]] },
  { n: 9, active: [0, 4, 5], presetIdx: 0, presets: [[0, 4, 5], [2, 3, 5], [0, 4, 1]] },
];

function savePath(n: number): string {
  return path.resolve(process.cwd(), "saves", `ff7rebirth${String(n).padStart(3, "0")}.sav`);
}

// The capture saves share slot numbers with whatever the user is currently
// investigating, so only run this suite when the slots still hold the party
// captures (fingerprinted by their global status arrays).
function statusFingerprint(n: number): string | null {
  const file = savePath(n);

  if (!existsSync(file)) {
    return null;
  }

  const fd = openSync(file, "r");

  try {
    const buffer = Buffer.alloc(9);
    readSync(fd, buffer, 0, 9, PARTY_GLOBAL_STATUS_OFFSET);
    return [...buffer].join(",");
  } finally {
    closeSync(fd);
  }
}

const capturesAvailable =
  captures.every((capture) => existsSync(savePath(capture.n))) &&
  statusFingerprint(1) === "1,5,1,5,5,1,0,0,0" &&
  statusFingerprint(9) === "1,5,5,5,1,1,3,0,0";

function loadView(n: number): DataView {
  const buffer = readFileSync(savePath(n));
  return new DataView(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
}

function sorted(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

describe.skipIf(!capturesAvailable)("party formation model vs reference captures", () => {
  it("reads the documented formation and preset memberships from every capture", () => {
    for (const capture of captures) {
      const snapshot = readPartyFormation(loadView(capture.n));

      expect(snapshot.active, `save ${capture.n} active`).toEqual(capture.active);
      expect(snapshot.presetIndex, `save ${capture.n} preset index`).toBe(capture.presetIdx);
      expect(snapshot.leader, `save ${capture.n} leader`).toBe(capture.active[0]);

      capture.presets.forEach((preset, i) => {
        expect(sorted(snapshot.presets[i].active), `save ${capture.n} preset ${i + 1}`).toEqual(sorted(preset));
      });
    }
  });

  // The strongest possible offline check: applying the formation the user set
  // in game must reproduce the bytes the game itself wrote.
  const replayPairs = [
    { from: 1, to: 2 },
    { from: 2, to: 3 },
    { from: 5, to: 6 },
    { from: 6, to: 7 },
    { from: 7, to: 8 },
  ];

  for (const pair of replayPairs) {
    it(`replays the game's own write for saves ${pair.from} -> ${pair.to}`, () => {
      const target = captures.find((capture) => capture.n === pair.to)!;
      const view = loadView(pair.from);
      const targetView = loadView(pair.to);

      const result = writePartyFormation(view, target.active);
      expect(result.changed).toBeGreaterThan(0);

      // Global status array: byte-exact.
      for (let ch = 0; ch < PARTY_FORMATION_CHARACTER_COUNT; ch++) {
        expect(view.getUint8(PARTY_GLOBAL_STATUS_OFFSET + ch), `status[${ch}]`)
          .toBe(targetView.getUint8(PARTY_GLOBAL_STATUS_OFFSET + ch));
      }

      // Active slot map: byte-exact.
      for (let ch = 0; ch < PARTY_FORMATION_CHARACTER_COUNT; ch++) {
        expect(view.getUint8(PARTY_FORMATION_SLOT_MAP_OFFSET + ch), `slotMap[${ch}]`)
          .toBe(targetView.getUint8(PARTY_FORMATION_SLOT_MAP_OFFSET + ch));
      }

      // Leader (uint32): byte-exact.
      expect(view.getUint32(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET, true))
        .toBe(targetView.getUint32(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET, true));

      // Preset index untouched.
      expect(view.getUint8(PARTY_PRESET_INDEX_OFFSET)).toBe(targetView.getUint8(PARTY_PRESET_INDEX_OFFSET));

      // The active preset context: primary, status array, and active list are
      // byte-exact against the game's own write.
      const ctx = PARTY_FORMATION_CONTEXTS[target.presetIdx];
      expect(view.getUint8(ctx.base + PARTY_FORMATION_PRIMARY_OFFSET)).toBe(targetView.getUint8(ctx.base + PARTY_FORMATION_PRIMARY_OFFSET));
      for (let ch = 0; ch < PARTY_FORMATION_CHARACTER_COUNT; ch++) {
        expect(view.getUint8(ctx.base + PARTY_FORMATION_STATUS_OFFSET + ch), `ctx status[${ch}]`)
          .toBe(targetView.getUint8(ctx.base + PARTY_FORMATION_STATUS_OFFSET + ch));
      }
      for (let slot = 0; slot < PARTY_FORMATION_ACTIVE_LIST_LENGTH; slot++) {
        expect(view.getUint8(ctx.base + PARTY_FORMATION_ACTIVE_OFFSET + slot), `ctx active[${slot}]`)
          .toBe(targetView.getUint8(ctx.base + PARTY_FORMATION_ACTIVE_OFFSET + slot));
      }

      // Reserve/bench order is cosmetic menu state, so compare membership only.
      const written = readPartyFormation(view);
      const expected = readPartyFormation(targetView);
      expect(sorted(written.reserve)).toEqual(sorted(expected.reserve));
    });
  }

  it("writes Zack and Sephiroth as guests using the community-save pattern", () => {
    const view = loadView(1);

    const result = writePartyFormation(view, [0, 7, 8]);
    expect(result.changed).toBeGreaterThan(0);

    const snapshot = readPartyFormation(view);
    expect(snapshot.active).toEqual([0, 7, 8]);
    expect(view.getUint8(PARTY_GLOBAL_STATUS_OFFSET + 7)).toBe(PARTY_CHAR_STATUS_ACTIVE);
    expect(view.getUint8(PARTY_GLOBAL_STATUS_OFFSET + 8)).toBe(PARTY_CHAR_STATUS_ACTIVE);
    // Former active members are benched, not deleted.
    expect(view.getUint8(PARTY_GLOBAL_STATUS_OFFSET + 2)).toBe(PARTY_CHAR_STATUS_RESERVE);
    expect(view.getUint8(PARTY_GLOBAL_STATUS_OFFSET + 5)).toBe(PARTY_CHAR_STATUS_RESERVE);
    // Cloud stays in the roster, so the protagonist byte is untouched.
    expect(result.protagonistWritten).toBe(false);
  });

  it("supports short parties like the community solo save", () => {
    const view = loadView(7);

    writePartyFormation(view, [2, 5, PARTY_FORMATION_EMPTY_ID]);

    const snapshot = readPartyFormation(view);
    expect(snapshot.active).toEqual([2, 5, PARTY_FORMATION_EMPTY_ID]);
    expect(snapshot.leader).toBe(2);
    expect(sorted([...snapshot.reserve, ...snapshot.active.filter((ch) => ch !== PARTY_FORMATION_EMPTY_ID)]))
      .toEqual(sorted(readPartyFormation(loadView(7)).reserve.concat(readPartyFormation(loadView(7)).active)));
  });
});
