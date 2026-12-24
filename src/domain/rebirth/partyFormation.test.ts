import { describe, expect, it } from "vitest";

import { captureView, changedOffsets, hexOffsets, onlyChanges, openFixture, readCaptures, trackChanges, type ByteRange, type CaptureExcerpt } from "../../test/saveFixtures";
import { PARTY_FORMATION_EMPTY_ID, readPartyFormation, writePartyFormation } from "./partyFormation";

// Offsets are written out here on purpose: sharing the module's constants
// would hide a wrong one.
const GLOBAL_STATUS = 0x10e21c;
const PROTAGONIST = 0x10e21b;
const SLOT_MAP = 0x122ef8;
const RESERVE_MAP = 0x122f08;
const LEADER = 0x450c0;
const PRESET_BASES = [0xe0000, 0xe05c0, 0xe0b80];

/** Everything outside the preset blocks the party writer may touch. */
const GLOBAL_PARTY_RANGES: ByteRange[] = [
  [PROTAGONIST, GLOBAL_STATUS + 9],
  [SLOT_MAP, SLOT_MAP + 9],
  [RESERVE_MAP, RESERVE_MAP + 9],
  [LEADER, LEADER + 4],
];

function presetRange(index: number): ByteRange {
  return [PRESET_BASES[index] + 0x184, PRESET_BASES[index] + 0x1b0];
}

// Excerpts of saves the game wrote itself after the party was changed in its
// own menu. `party-N` pairs differ only by that one menu action.
const excerpts = readCaptures<Record<string, CaptureExcerpt>>("partyCaptures.json");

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

function loadView(name: string): DataView {
  return captureView(excerpts[name]);
}

function bytes(view: DataView, offset: number, length: number): number[] {
  return Array.from({ length }, (_, index) => view.getUint8(offset + index));
}

function sorted(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

describe("party formation model vs saves written by the game", () => {
  it("reads the documented formation and preset memberships from every capture", () => {
    for (const capture of captures) {
      const snapshot = readPartyFormation(loadView(`party-${capture.n}`));

      expect(snapshot.active, `save ${capture.n} active`).toEqual(capture.active);
      expect(snapshot.presetIndex, `save ${capture.n} preset index`).toBe(capture.presetIdx);
      expect(snapshot.leader, `save ${capture.n} leader`).toBe(capture.active[0]);

      capture.presets.forEach((preset, i) => {
        expect(sorted(snapshot.presets[i].active), `save ${capture.n} preset ${i + 1}`).toEqual(sorted(preset));
      });
    }
  });

  // The strongest offline check there is: applying the formation the player
  // chose in game must reproduce the bytes the game itself wrote.
  for (const [from, to] of [[1, 2], [2, 3], [5, 6], [6, 7], [7, 8]]) {
    it(`replays the game's own write for saves ${from} -> ${to}`, () => {
      const target = captures.find((capture) => capture.n === to)!;
      const view = loadView(`party-${from}`);
      const targetView = loadView(`party-${to}`);

      expect(writePartyFormation(view, target.active).changed).toBeGreaterThan(0);

      expect(bytes(view, PROTAGONIST, 10)).toEqual(bytes(targetView, PROTAGONIST, 10));
      expect(bytes(view, SLOT_MAP, 9)).toEqual(bytes(targetView, SLOT_MAP, 9));
      expect(bytes(view, LEADER, 4)).toEqual(bytes(targetView, LEADER, 4));

      const base = PRESET_BASES[target.presetIdx];
      expect(bytes(view, base + 0x184, 11), "preset leader and status").toEqual(bytes(targetView, base + 0x184, 11));
      expect(bytes(view, base + 0x195, 15), "preset active list").toEqual(bytes(targetView, base + 0x195, 15));

      // Bench order is cosmetic menu state, so compare membership only.
      expect(sorted(readPartyFormation(view).reserve)).toEqual(sorted(readPartyFormation(targetView).reserve));

      // Everything else, other presets included, matches byte for byte.
      const allowed = [...GLOBAL_PARTY_RANGES, presetRange(target.presetIdx)];
      const stray = changedOffsets(loadView(`party-${from}`).buffer as ArrayBuffer, view.buffer as ArrayBuffer)
        .filter((offset) => !allowed.some(([start, end]) => offset >= start && offset < end));
      expect(hexOffsets(stray)).toEqual([]);
    });
  }

  it("adds Zack and Sephiroth the way the community guest saves store them", () => {
    const view = loadView("party-1");
    const result = writePartyFormation(view, [0, 7, 8]);

    expect(readPartyFormation(view).active).toEqual([0, 7, 8]);
    // Former active members go to the bench, they are not deleted.
    expect(bytes(view, GLOBAL_STATUS, 9)).toEqual([1, 5, 5, 5, 5, 5, 0, 1, 1]);
    // Cloud stays in the roster, so the protagonist byte is untouched.
    expect(result.protagonistWritten).toBe(false);
  });

  it("supports short parties like the community solo save", () => {
    const view = loadView("party-7");
    const before = readPartyFormation(view);

    writePartyFormation(view, [2, 5, PARTY_FORMATION_EMPTY_ID]);

    const after = readPartyFormation(view);
    expect(after.active).toEqual([2, 5, PARTY_FORMATION_EMPTY_ID]);
    expect(after.leader).toBe(2);
    expect(sorted([...after.reserve, 2, 5])).toEqual(sorted([...before.reserve, ...before.active]));
  });
});

describe("party writes leave everything else alone", () => {
  it.each(Object.keys(excerpts))("applying the current party changes nothing in %s", (name) => {
    const view = loadView(name);
    const result = writePartyFormation(view, readPartyFormation(view).active);

    expect(result.changed).toBe(0);
    expect(hexOffsets(changedOffsets(loadView(name).buffer as ArrayBuffer, view.buffer as ArrayBuffer))).toEqual([]);
  });

  it.each(["early", "late"] as const)("applying the current party changes nothing in the %s fixture", (name) => {
    const editor = openFixture(name);

    expect(trackChanges(editor, () => editor.applyPartyFormation(editor.getPartyFormation().active))).toEqual([]);
    expect(editor.getSaveFile().dirty).toBe(false);
  });

  it("only writes the party tables and the active preset", () => {
    const editor = openFixture("late");
    const { presetIndex } = editor.getPartyFormation();

    const changed = onlyChanges(editor, [...GLOBAL_PARTY_RANGES, presetRange(presetIndex)], () => editor.applyPartyFormation([1, 2, 4]));
    expect(changed.length).toBeGreaterThan(0);
  });
});

describe("story splits", () => {
  it("recognises a save where the story has split the group", () => {
    expect(readPartyFormation(loadView("story-split")).storySplit).toBe(true);
    expect(readPartyFormation(loadView("party-5")).storySplit).toBe(false);
    expect(openFixture("early").getPartyFormation().storySplit).toBe(true);
  });

  it("keeps the player's preset and the unknown status values", () => {
    const editor = openFixture("early");
    const before = editor.getPartyFormation();
    expect(before.status).toEqual([1, 2, 2, 2, 2, 3, 3, 0, 2]);

    // Presets are outside the allowed ranges on purpose.
    onlyChanges(editor, GLOBAL_PARTY_RANGES, () => editor.applyPartyFormation([0, 1]));

    const after = editor.getPartyFormation();
    expect(after.status).toEqual([1, 1, 2, 2, 2, 3, 3, 0, 2]);
    expect(after.presets).toEqual(before.presets);
  });

  it("gives a member who leaves again the status they had in the opened file", () => {
    const editor = openFixture("early");

    expect(trackChanges(editor, () => {
      editor.applyPartyFormation([0, 1, 5]);
      editor.applyPartyFormation([0]);
    })).toEqual([]);
  });
});

describe("guests and locked members", () => {
  it("removes guests from the roster again when they leave", () => {
    const editor = openFixture("late");
    const { active, status } = editor.getPartyFormation();

    editor.applyPartyFormation([0, 7, 8]);
    editor.applyPartyFormation(active);

    expect(editor.getPartyFormation().status).toEqual(status);
    expect(editor.getPartyFormation().active).toEqual(active);
  });

  it("locks Cait Sith again when a locked member leaves", () => {
    const editor = openFixture("late");
    const { active } = editor.getPartyFormation();
    expect(editor.getPartyFormation().locked).toEqual([6]);

    editor.applyPartyFormation([0, 6, 3]);
    editor.applyPartyFormation(active);

    expect(editor.getPartyFormation().locked).toEqual([6]);
  });

  it("gives a leaving member the status the preset had for them, not the one of the whole save", () => {
    const presetStatusOfYuffie = 0xe0000 + 0x186 + 5;
    // Late saves of chapters without Yuffie: locked in the save, absent in the preset.
    const editor = openFixture("late", (view) => {
      writePartyFormation(view, [0, 1, 2]);
      view.setUint8(GLOBAL_STATUS + 5, 3);
      view.setUint8(0x122f08 + 5, 0xff);
      view.setUint8(presetStatusOfYuffie, 0);
    });
    const { active, presetIndex } = editor.getPartyFormation();
    expect(presetIndex).toBe(0);

    editor.applyPartyFormation([0, 1, 5]);
    expect(editor.getSaveFile().dataView.getUint8(presetStatusOfYuffie)).toBe(1);
    editor.applyPartyFormation(active);

    expect(editor.getSaveFile().dataView.getUint8(presetStatusOfYuffie)).toBe(0);
    expect(editor.getPartyFormation().locked).toContain(5);
  });

  it.each([
    { name: "the story split the group", global: [1, 5, 5, 2, 2, 5, 3, 0, 0], active: [0], preset: [1, 5, 5, 1, 1, 5, 3, 0, 0], edits: [[0, 3, 4], [0, 1, 2], [0]] },
    { name: "the story put the party together", global: [1, 1, 1, 3, 5, 5, 3, 0, 0], active: [0, 1, 2], preset: [1, 1, 5, 1, 5, 5, 3, 0, 0], edits: [[0, 1, 3], [0, 1, 4], [7, 8, 0]] },
  ])("never touches the preset, however many edits follow, when $name", ({ active, edits, global, preset }) => {
    const editor = openFixture("late", (view) => {
      global.forEach((value, character) => {
        view.setUint8(GLOBAL_STATUS + character, value);
        view.setUint8(SLOT_MAP + character, active.includes(character) ? active.indexOf(character) : 0xff);
      });
      preset.forEach((value, character) => view.setUint8(PRESET_BASES[0] + 0x186 + character, value));
    });
    expect(editor.getPartyFormation().presetIndex).toBe(0);

    // Presets are outside the allowed ranges on purpose.
    onlyChanges(editor, GLOBAL_PARTY_RANGES, () => edits.forEach((formation) => editor.applyPartyFormation(formation)));
    expect(editor.getPartyFormation().active.filter((character) => character !== PARTY_FORMATION_EMPTY_ID)).toEqual(edits.at(-1));
  });

  it("sends members above three to the reserve even when the first three stay", () => {
    const editor = openFixture("late", (view) => {
      for (let character = 0; character < 6; character += 1) {
        view.setUint8(GLOBAL_STATUS + character, 1);
        view.setUint8(SLOT_MAP + character, character);
      }
    });
    expect(editor.getPartyFormation().active).toEqual([0, 1, 2, 3, 4, 5]);

    editor.applyPartyFormation([0, 1, 2]);

    expect(editor.getPartyFormation().active).toEqual([0, 1, 2]);
    expect(sorted(editor.getPartyFormation().reserve)).toEqual([3, 4, 5]);
  });

  it("does the same through the Active Party fields", () => {
    const editor = openFixture("late");
    const { status } = editor.getPartyFormation();

    editor.write("partySlot-1", 7);
    editor.write("partySlot-1", 5);

    expect(editor.getPartyFormation().status).toEqual(status);
  });
});
