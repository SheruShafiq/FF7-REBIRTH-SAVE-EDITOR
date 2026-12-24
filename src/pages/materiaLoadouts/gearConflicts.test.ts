import i18next from "i18next";
import { describe, expect, it } from "vitest";

import type { LoadoutGearConflict } from "../../core/model";
import en from "../../locales/en.json";
import ja from "../../locales/ja.json";
import { formatGearConflict, summarizeGearConflicts } from "./gearConflicts";

const i18n = i18next.createInstance();
await i18n.init({ fallbackLng: "en", interpolation: { escapeValue: false }, lng: "en", resources: { en: { translation: en }, ja: { translation: ja } } });
const tEn = i18n.getFixedT("en");
const tJa = i18n.getFixedT("ja");

const base = { id: "gear", characterId: 0, field: "weapon" as const, instanceId: 0x1a, message: "" };
const conflicts: LoadoutGearConflict[] = [
  { ...base, reason: "missing" },
  { ...base, characterId: 2, currentOwner: 0, field: "armor", reason: "in-use" },
  { ...base, reason: "wrong-character" },
  { ...base, characterId: 3, field: "accessory", itemName: "Power Wristguards", reason: "out-of-stock" },
];

describe("gear conflict formatting", () => {
  it("describes each skip reason in plain words", () => {
    expect(formatGearConflict(tEn, conflicts[0])).toBe("Skipped: Cloud's Weapon (0x1a) — not in this save");
    expect(formatGearConflict(tEn, conflicts[1])).toContain("already equipped by Cloud");
    expect(formatGearConflict(tEn, conflicts[2])).toContain("belongs to a different character");
    expect(formatGearConflict(tEn, conflicts[3])).toBe("Skipped: Aerith's Accessory (Power Wristguards) — every owned copy is already equipped");
    expect(formatGearConflict(tJa, conflicts[1])).toContain("クラウド");
    expect(formatGearConflict(tJa, conflicts[3])).toContain("Power Wristguards");
  });

  it("summarizes skipped gear for the toast", () => {
    expect(summarizeGearConflicts(tEn, "en", conflicts.slice(0, 2))).toBe("Cloud's Weapon and Tifa's Armor");
  });
});
