/**
 * Every named field with its place in the save and the value it reads from a real save.
 * Tests that write and read back through the same constant cannot notice a wrong offset;
 * this list can. A changed line means the editor now reads or writes another place, so
 * check it against a real save before updating the snapshot with `vitest -u`.
 */
import { describe, expect, it } from "vitest";

import type { Item, ItemBitflags, ItemInt } from "../../core/types";
import { hexOffsets, openFixture, trackChanges } from "../../test/saveFixtures";
import type { RebirthSaveEditor } from "./RebirthSaveEditor";

/** Rows shown per long table; the others follow from the row length. */
const TABLE_SAMPLE = [0, 1, 37];
const LONG_TABLE = 100;

interface NamedField {
  item: ItemBitflags | ItemInt;
  path: string;
}

function namedFields(items: readonly Item[], trail: readonly string[] = []): NamedField[] {
  const long = items.length > LONG_TABLE;

  return items.flatMap((item, index) => {
    if (long && !TABLE_SAMPLE.includes(index) && index !== items.length - 1) return [];
    if ("hidden" in item && item.hidden) return [];

    const name = ("name" in item && item.name) || ("id" in item && item.id) || (long ? `#${index}` : "");
    const path = name ? [...trail, String(name)] : trail;

    if (item.type === "bitflags") return [{ item: item as ItemBitflags, path: path.join(" > ") }];
    if (item.type === "variable") {
      const field = item as ItemInt;
      return field.dataType === "int64" || field.dataType === "uint64"
        ? []
        : [{ item: field, path: path.join(" > ") }];
    }

    return "items" in item && Array.isArray(item.items) ? namedFields(item.items as Item[], path) : [];
  });
}

const hex = (value: number) => `0x${value.toString(16)}`;

function describeField(editor: RebirthSaveEditor, { item, path }: NamedField): string[] {
  if (item.type === "bitflags") {
    const flags = editor.readBitflags(item);
    return flags.map((flag) => `${path} > ${flag.label ?? "-"} | ${hex(flag.offset)}.${flag.bit} | ${flag.checked ? 1 : 0}`);
  }

  const width = item.binary ? `bits ${item.binary.bitStart}+${item.binary.bitLength}` : item.dataType;
  const place = `${hex(item.offset)}${item.bit === undefined ? "" : `.${item.bit}`}`;
  const value = editor.readInt(item);

  return [`${path} | ${place} ${width}${item.id ? ` ${item.id}` : ""} | ${Math.round(value * 1000) / 1000}`];
}

describe("field map", () => {
  it("reads every named field of a real save from the same place as before", async () => {
    const editor = openFixture("late");
    const lines = namedFields(editor.getGameJson().items).flatMap((field) => describeField(editor, field));

    expect(lines.length).toBeGreaterThan(4_000);
    await expect(`${lines.join("\n")}\n`).toMatchFileSnapshot("__snapshots__/fieldMap.late.txt");
  });

  it("changes nothing when a field's own value is written back", () => {
    const editor = openFixture("late");
    const seen = new Set<string>();
    const fields = namedFields(editor.getGameJson().items).filter(({ item }) => {
      const key = `${item.id}@${item.type === "variable" ? item.offset : ""}`;
      if (item.type !== "variable" || !item.id || seen.has(key)) return false;
      seen.add(key);
      return true;
    }) as { item: ItemInt; path: string }[];
    const rewrite = (part: typeof fields) => trackChanges(editor, () => part.forEach(({ item }) => editor.writeInt(item, editor.readInt(item))));
    const surprises: Record<string, string[]> = {};

    for (let start = 0; start < fields.length; start += 100) {
      const changed = rewrite(fields.slice(start, start + 100));
      if (changed.length) surprises[`one of ${fields[start].path} and the 99 fields after it`] = hexOffsets(changed);
    }

    expect(fields.length).toBeGreaterThan(800);
    expect(surprises).toEqual({});
  });

  /**
   * Some fields keep other bytes in step. The offsets are literal on purpose: the
   * hooks work with distances between fields, and a wrong one writes somewhere else.
   */
  it.each<[string, number, string[]]>([
    ["characterLevel", 60, ["0x30", "0x50", "0x51", "0x52"]],
    ["characterExperience", 9_000, ["0x30", "0x50", "0x51", "0x52"]],
    ["partyLevel", 9, ["0x4eec4", "0x4eec5"]],
    ["craftmanshipLevel", 3, ["0x3db8", "0x3db9"]],
    ["materiaLevel", 1, ["0xbfa70", "0xbfa71", "0xbfa78"]],
    ["materiaAp", 0, ["0xbfa70", "0xbfa71", "0xbfa78"]],
    ["item-0", 0x7d1, ["0x4fa70", "0x4fa71"]],
    ["item-900", 0x64, ["0x56aea", "0x56af0", "0x56af1", "0x56af2", "0x56af3", "0x56af4", "0x56af8", "0x56af9"]],
    ["weapon-100", 0x3ea, ["0x606ea", "0x606f0", "0x606f1", "0x606f2", "0x606f3", "0x606f4", "0x606f8", "0x606f9", "0xb5fe8", "0xb5fe9", "0xb5fea", "0xb5feb", "0xb5fec", "0xb5fed", "0xb5fee", "0xb5fef"]],
    ["materia-0", 0x2712, ["0x60a70", "0xbfa6c"]],
    ["materia-900", 0x2711, ["0x67aea", "0x67af0", "0x67af1", "0x67af2", "0x67af3", "0x67af4", "0x67af8", "0x67af9", "0xc6ae8", "0xc6ae9", "0xc6aea", "0xc6aeb", "0xc6aec", "0xc6aed", "0xc6aee", "0xc6aef"]],
    ["completionTime-61-1", 5, ["0x4bd3c", "0x4bd3d"]],
    ["completionTime-3-0", 5, ["0x4aeb4", "0x4aeb8", "0x4aeb9", "0x4aeba", "0x4aebb"]],
    ["completionTime-94-0", 0, []],
    ["chocoboRace-gradei", 2, ["0x45063", "0x36d904"]],
    ["gearsAndGambits-0", 0, ["0x44fe3", "0x3eb6fc", "0x3eb6fd"]],
    ["gearsAndGambits-3", 0, ["0x44fe3", "0x3eb600", "0x3eb601"]],
    ["pianoScore-1", 100, ["0x45067", "0xe12dc", "0xe12dd"]],
    ["pianoRank-5", 1, ["0x45067", "0xe131c", "0xe131d"]],
    ["equip-armor-0", 0x187ae, ["0xd0", "0xd1"]],
    ["equip-summon-0", 0xffffffff, ["0xd4", "0xd5", "0xd6", "0xd7", "0xc0d19"]],
    ["equip-weaponMateria-0-0", 0xffffffff, ["0xf4", "0xf5", "0xf6", "0xf7", "0xc0639"]],
  ])("%s = %i changes only its own and its linked bytes", (id, value, expected) => {
    const editor = openFixture("late");

    expect(hexOffsets(trackChanges(editor, () => editor.write(id, value)))).toEqual(expected);
  });
});
