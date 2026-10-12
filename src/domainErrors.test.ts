import i18next from "i18next";
import { describe, expect, it } from "vitest";

import { localizeDomainError, localizeDomainMessage } from "./domainErrors";
import { EQUIPPED_GEAR_DELETE_MESSAGE } from "./domain/rebirth/bulkInventory";
import { GILGAMESH_OUT_OF_RANGE_MESSAGE, GILGAMESH_UNKNOWN_PHASE_MESSAGE } from "./domain/rebirth/gilgameshPhases";
import { SAVE_VALIDATION_MESSAGES, SECTION_IMPORT_SIZE_MISMATCH_MESSAGE, validateRebirthSave } from "./domain/rebirth/RebirthSaveEditor";
import en from "./locales/en.json";
import ja from "./locales/ja.json";
import { formatInventorySafetyIssue, localizeValidationMessage } from "./providers/SaveProvider";

const resources = { en: { translation: en }, ja: { translation: ja } };
const i18n = i18next.createInstance();
await i18n.init({ fallbackLng: "en", interpolation: { escapeValue: false }, lng: "en", resources });
const tEn = i18n.getFixedT("en");
const tJa = i18n.getFixedT("ja");

describe("localizeValidationMessage", () => {
  it("maps every validation code to a dedicated translation", () => {
    for (const code of Object.keys(SAVE_VALIDATION_MESSAGES) as Array<keyof typeof SAVE_VALIDATION_MESSAGES>) {
      const english = localizeValidationMessage({ code, message: SAVE_VALIDATION_MESSAGES[code] }, tEn);
      const japanese = localizeValidationMessage({ code, message: SAVE_VALIDATION_MESSAGES[code] }, tJa);
      expect(english).not.toMatch(/^validation\./);
      expect(japanese).not.toBe(english);
    }
  });

  it("explains truncated files and falls back for messages without a code", () => {
    const result = validateRebirthSave("ff7rebirth001.sav", new ArrayBuffer(10));
    expect(localizeValidationMessage(result, tEn)).toMatch(/smaller than a FF7 Rebirth PC save/);
    expect(localizeValidationMessage({ message: "Something else" }, tEn)).toBe("Something else");
    expect(localizeValidationMessage(undefined, tEn)).toBe("Not a valid save file.");
  });
});

describe("localizeDomainMessage", () => {
  it("translates exported domain error constants in both languages", () => {
    for (const message of [
      EQUIPPED_GEAR_DELETE_MESSAGE,
      GILGAMESH_OUT_OF_RANGE_MESSAGE,
      GILGAMESH_UNKNOWN_PHASE_MESSAGE,
      SECTION_IMPORT_SIZE_MISMATCH_MESSAGE,
      SAVE_VALIDATION_MESSAGES.invalidHeader,
    ]) {
      expect(localizeDomainMessage(message, tEn)).not.toMatch(/^[a-zA-Z]+\.[a-zA-Z.]+$/);
      expect(localizeDomainMessage(message, tJa)).not.toBe(message);
    }
  });

  it("passes unknown errors through", () => {
    expect(localizeDomainMessage("nope", tJa)).toBe("nope");
    expect(localizeDomainError(new Error("nope"), tJa)).toBe("nope");
    expect(localizeDomainError("plain", tJa)).toBe("plain");
  });
});

describe("formatInventorySafetyIssue", () => {
  it("describes dangling equipment in plain words", () => {
    const issue = {
      details: ["Cloud Strife", "weapon materia slot 3", "0x1234"],
      message: "Cloud Strife's weapon materia slot 3 points at 0x1234, which no longer exists in the inventory. Re-equip that slot before saving.",
      severity: "error" as const,
      type: "dangling-equipment" as const,
    };
    const english = formatInventorySafetyIssue(issue, tEn);
    expect(english).toContain("Weapon Materia slot 3");
    expect(english).toContain("0x1234");
    expect(english).toContain("Cloud");
    expect(formatInventorySafetyIssue(issue, tJa)).toContain("クラウド");
  });
});
