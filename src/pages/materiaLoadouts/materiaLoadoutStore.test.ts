import { describe, expect, it } from "vitest";

import {
  ensureUniqueProfileIds,
  parseProfilesImport,
  parseProfilesJson,
  serializeProfilesCsv,
  serializeProfilesJson,
} from "../../adapters/materiaLoadoutStore";

describe("materia loadout store", () => {
  it("normalizes a profile with an empty recipe instead of crashing", () => {
    const [profile] = parseProfilesJson('{"profiles":[{"id":"a","name":"b","recipe":{}}]}');

    expect(profile.recipe.weaponMateria).toEqual([]);
    expect(profile.recipe.armorMateria).toEqual([]);
    expect(profile.recipe.include.weaponMateriaSlots).toHaveLength(8);
    expect(Number.isNaN(Date.parse(profile.updatedAt))).toBe(false);
    expect(() => serializeProfilesCsv([profile])).not.toThrow();
  });

  it("drops non-profile entries and malformed slots", () => {
    const profiles = parseProfilesJson(JSON.stringify({
      profiles: [
        null,
        { id: 1, name: "x", recipe: {} },
        { id: "ok", name: "ok", recipe: { weaponMateria: [{ slot: 99, materiaId: 1 }, { slot: 1, materiaId: 5 }, "bad"] } },
      ],
    }));

    expect(profiles).toHaveLength(1);
    expect(profiles[0].recipe.weaponMateria).toEqual([
      { ap: undefined, container: "weapon", level: undefined, materiaId: 5, materiaIndex: undefined, name: undefined, slot: 1 },
    ]);
  });

  it("regenerates ids when an export is imported over itself", () => {
    const original = parseProfilesJson('{"profiles":[{"id":"a","name":"one","recipe":{}},{"id":"b","name":"two","recipe":{}}]}');
    const reimported = parseProfilesImport(serializeProfilesJson(original));
    const merged = ensureUniqueProfileIds(reimported, original);

    expect(new Set([...original, ...merged].map((profile) => profile.id)).size).toBe(4);
  });

  it("dedupes ids inside one file", () => {
    const profiles = parseProfilesJson('{"profiles":[{"id":"a","name":"one","recipe":{}},{"id":"a","name":"two","recipe":{}}]}');

    expect(profiles[0].id).toBe("a");
    expect(profiles[1].id).not.toBe("a");
  });

  it("round-trips equipment and summon type indices through JSON and CSV", () => {
    const [original] = parseProfilesJson(JSON.stringify({
      profiles: [{
        id: "gear-indexed",
        name: "Indexed Build",
        recipe: {
          accessory: 0x186a5,
          accessoryIndex: 0xbb8,
          armor: 0x186a2,
          armorIndex: 0x7d0,
          armorMateria: [],
          characterId: 0,
          include: { accessory: true, armor: true, summon: true, weapon: true },
          summon: 0x927cd,
          summonIndex: 0x36b1,
          weapon: 0x493e1,
          weaponIndex: 0x3e9,
          weaponMateria: [],
        },
      }],
    }));

    const fromJson = parseProfilesJson(serializeProfilesJson([original]))[0];
    const fromCsv = parseProfilesImport(serializeProfilesCsv([original]))[0];

    for (const copy of [fromJson, fromCsv]) {
      expect(copy.recipe.weaponIndex).toBe(0x3e9);
      expect(copy.recipe.armorIndex).toBe(0x7d0);
      expect(copy.recipe.accessoryIndex).toBe(0xbb8);
      expect(copy.recipe.summonIndex).toBe(0x36b1);
      expect(copy.recipe.include.armor).toBe(true);
      expect(copy.recipe.include.accessory).toBe(true);
      expect(copy.recipe.include.weapon).toBe(true);
      expect(copy.recipe.include.summon).toBe(true);
    }
  });
});
