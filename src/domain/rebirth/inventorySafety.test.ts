import { describe, expect, it } from "vitest";

import { fixtureBytes } from "../../test/saveFixtures";
import { validateInventorySafety } from "./inventorySafety";

const EMPTY = 0xffffffff;
const original = new DataView(fixtureBytes("late").slice(0, 0xc7a68));
const u32 = (view: DataView, offset: number) => view.getUint32(offset, true);

/** Checks the late save after `edit`, against the untouched one. */
function issuesAfter(edit: (view: DataView) => void, before = original): string[] {
  const view = new DataView(before.buffer.slice(0) as ArrayBuffer);

  edit(view);

  return validateInventorySafety(view, before).issues.map((issue) => `${issue.severity}: ${issue.messageKey ?? issue.type}`);
}

const equipment = (kind: string) => `app.inventorySafety.equipment.${kind}`;

describe("check before saving", () => {
  it("has nothing to say about untouched saves", () => {
    expect(issuesAfter(() => undefined)).toEqual([]);
  });

  it.each<[string, (view: DataView) => void, string[]]>([
    ["the same materia on two characters", (view) => view.setUint32(0x1f4, u32(view, 0xf4), true), [`error: ${equipment("materiaTwice")}`]],
    ["materia taken off but still marked as worn", (view) => view.setUint32(0xf4, EMPTY, true), [`warning: ${equipment("ownerMark")}`]],
    ["the same summon on two characters", (view) => view.setUint32(0x1d4, u32(view, 0xd4), true), [`error: ${equipment("materiaTwice")}`]],
    ["one armor on four characters", (view) => [1, 2, 3].forEach((who) => view.setUint32(who * 0x100 + 0xd0, u32(view, 0xd0), true)), [`warning: ${equipment("tooFewCopies")}`]],
    ["another character's weapon", (view) => view.setUint32(0xcc, u32(view, 0x1cc), true), [`error: ${equipment("wrongWeapon")}`]],
    ["no weapon", (view) => view.setUint32(0xcc, EMPTY, true), [`error: ${equipment("noWeapon")}`]],
    ["no armor", (view) => view.setUint32(0xd0, EMPTY, true), [`warning: ${equipment("noArmor")}`]],
    ["normal materia in the summon slot", (view) => {
      view.setUint32(0xd4, u32(view, 0xf4), true);
      view.setUint32(0xf4, EMPTY, true);
    }, [`error: ${equipment("wrongMateriaKind")}`]],
    ["a worn summon turned into Healing", (view) => view.setUint32(0xbfa68 + (u32(view, 0xd4) - 600_000) * 0x20 + 4, 0x2711, true), [`error: ${equipment("wrongMateriaKind")}`]],
    ["materia of an unknown type", (view) => view.setUint32(0xbfa68 + 400 * 0x20 + 4, 0x7777, true), ["error: app.inventorySafety.unknownMateria"]],
    ["an item turned into an unknown one", (view) => view.setUint32(0x4fa68 + 0x20 * 900 + 8, 0xf50, true), ["error: invalid-entry"]],
  ])("notices %s", (_name, edit, expected) => {
    expect(issuesAfter(edit)).toEqual(expect.arrayContaining(expected));
  });

  it("notices armor that is too small for the materia left in it", () => {
    const issues = issuesAfter((view) => view.setUint32(0x3d0, u32(view, 0x1d0), true));

    expect(issues.filter((issue) => issue.includes("strandedMateria"))).toHaveLength(2);
  });

  it("warns when weapon rows run out", () => {
    const issues = issuesAfter((view) => {
      for (let row = 60; row < 128; row += 1) view.setUint32(0xb3a68 + row * 0x60 + 4, 0x3ea, true);
    });

    expect(issues).toContain("warning: app.inventorySafety.crowded.weapons");
  });

  it("lets a save with an item this list does not know be saved, but not a new one", () => {
    const newer = new DataView(original.buffer.slice(0) as ArrayBuffer);
    newer.setUint8(0x4fa68 + 0x20 * 900 + 2, 0x2);
    newer.setUint32(0x4fa68 + 0x20 * 900 + 8, 0xf50, true);
    // A known item stored under another type, as opened.
    newer.setUint8(0x4fa68 + 0x20 * 3 + 2, 0x7);

    expect(issuesAfter((view) => view.setUint32(0x4fa68 + 0x20 * 5 + 0xc, 3, true), newer).filter((issue) => issue.includes("invalid"))).toEqual([]);
    expect(issuesAfter((view) => view.setUint32(0x4fa68 + 0x20 * 901 + 8, 0xf50, true), newer)).toContain("error: invalid-entry");
  });
});
