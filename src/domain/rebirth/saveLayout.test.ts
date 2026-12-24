import { describe, expect, it } from "vitest";

import type { Item, ItemBitflags, ItemInt } from "../../core/types";
import { openFixture } from "../../test/saveFixtures";
import { transferableSections } from "./dashboardDefinitions";
import { GILGAMESH_COUNTER_POINTS, GILGAMESH_PATCH_POINTS } from "./gilgameshPhaseData";
import { challenges, enemies } from "./resource";
import * as layout from "./saveLayout";

interface Field {
  bits: number;
  name: string;
  offset: number;
}

const WIDTHS: Record<string, number> = { int8: 1, uint8: 1, int16: 2, uint16: 2, int24: 3, uint24: 3, int32: 4, uint32: 4, float32: 4 };

/** Every byte the schema names, hidden "???" fields left out. */
function schemaBytes(items: readonly Item[], trail = ""): Field[] {
  return items.flatMap((item) => {
    const name = `${trail}${"name" in item && item.name ? ` > ${item.name}` : ""}`;

    if (item.type === "bitflags") {
      return (item as ItemBitflags).flags.map((flag) => ({ bits: 1 << flag.bit, name: `${name} > ${flag.label}`, offset: flag.offset }));
    }

    if (item.type === "variable") {
      const field = item as ItemInt;
      if (!field.name || field.name === "???") return [];
      if (field.dataType === "bit") return [{ bits: 1 << (field.bit ?? 0), name, offset: field.offset }];
      return Array.from({ length: WIDTHS[field.dataType] ?? 1 }, (_, shift) => ({ bits: 0xff, name, offset: field.offset + shift }));
    }

    return "items" in item && Array.isArray(item.items) ? schemaBytes(item.items as Item[], name) : [];
  });
}

const fields = schemaBytes(openFixture("early").getGameJson().items);
const namesAt = (offset: number, mask = 0xff) => [...new Set(fields.filter((field) => field.offset === offset && field.bits & mask).map((field) => field.name))];

describe("shared offsets", () => {
  it.each<[string, number, RegExp]>([
    ["party experience", layout.PARTY_EXPERIENCE_OFFSET, /Party Level > Experience/],
    ["enemy entry", layout.ENEMY_INTEL_BASE + enemies[3].index * layout.ENEMY_INTEL_RECORD_LENGTH, /Entry$/m],
    ["challenge headline", layout.CHALLENGE_PROGRESS_BASE + challenges[0].types[0].challenges[0].completionIndex, /Challenges/],
    ["piano score", layout.PIANO_SCORE_BASE + layout.PIANO_RECORD_LENGTH, /Tifa's Theme > .*Score/],
    ["piano reward", layout.pianoRewardFlag(1).offset, /Piano/],
    ["Queen's Blood wins", layout.QUEENS_BLOOD_WINS_OFFSET, /Queen's Blood/],
  ])("%s is the field the schema shows there", (_name, offset, expected) => {
    expect(namesAt(offset).join("\n")).toMatch(expected);
  });

  /**
   * Two features once wrote the party's experience and an item's quantity because
   * another file already knew that place under a different name. Whoever adds a point
   * that the schema names has to add it here, and so has to look at it.
   */
  it("names every known field that the Gilgamesh replay touches", () => {
    const touched = [
      ...GILGAMESH_PATCH_POINTS.flatMap((point) => namesAt(point.offset, point.mask)),
      ...GILGAMESH_COUNTER_POINTS.flatMap((point) => [0, 1, 2, 3].flatMap((shift) => namesAt(point.offset + shift))),
    ];

    expect([...new Set(touched)].toSorted()).toMatchInlineSnapshot(`
      [
        " > Events > Meridian Ocean > General > Places of Interest > The Enkidojo - East Garden",
        " > Events > Meridian Ocean > General > Places of Interest > The Enkidojo - Front Gate",
        " > Events > Meridian Ocean > General > Places of Interest > The Enkidojo - West Garden",
        " > Events > Meridian Ocean > World Intel > Completed > Phenomenon 1: Fare Thee Well, Gilgamesh",
        " > Events > Meridian Ocean > World Intel > Completed > Phenomenon 2: The Bladesman of Legend",
        " > Events > Meridian Ocean > World Intel > Completed > Phenomenon 3: The Genji Armaments",
        " > Events > Meridian Ocean > World Intel > Completed > Phenomenon 4: Isle Out of Space-time",
        " > Events > Meridian Ocean > World Intel > Discovered > Phenomenon 1: Gilgamesh Gardens",
        " > Events > Meridian Ocean > World Intel > Discovered > Phenomenon 2: Shrine of the Hazy Moon",
        " > Events > Meridian Ocean > World Intel > Discovered > Phenomenon 3: Shrine of the Moonbow",
        " > Events > Meridian Ocean > World Intel > Discovered > Phenomenon 4: Shrine of the Full Moon",
        " > Events > Meridian Ocean > World Intel > Intel Entries > Phenomenon 2: Shrine of the Hazy Moon",
        " > Events > Meridian Ocean > World Intel > Intel Entries > Phenomenon 3: Shrine of the Moonbow",
        " > Events > Meridian Ocean > World Intel > Intel Entries > Phenomenon 4: Shrine of the Full Moon",
        " > Item Transmuter > Accessories > Unlocked > Genji Earrings",
        " > Item Transmuter > Accessories > Unlocked > Genji Gloves",
        " > Item Transmuter > Accessories > Unlocked > Genji Ring",
      ]
    `);
  });

  it("keeps the inventory and equipment out of every list of flags to copy", () => {
    const inside = transferableSections.flatMap((section) => section.byteRanges)
      .filter((range) => range.start < 0x914 || (range.end > layout.ITEM_TABLE_BASE && range.start < layout.materiaDataOffset(layout.MATERIA_SLOTS)));

    expect(inside).toEqual([]);
  });
});
