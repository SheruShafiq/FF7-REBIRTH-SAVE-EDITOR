import { afterAll, describe, expect, it } from "vitest";

import i18next, { currentLanguage } from "./i18n";

afterAll(() => i18next.changeLanguage("en"));

describe("language", () => {
  it.each([
    ["ja-JP", "ja", "閉じる"],
    ["en-GB", "en", "Close"],
    ["ja", "ja", "閉じる"],
    ["es-CL", "es", "Cerrar"],
    ["es", "es", "Cerrar"],
    ["de", "en", "Close"],
  ])("a browser set to %s gets %s", async (browser, language, close) => {
    await i18next.changeLanguage(browser);
    expect(currentLanguage()).toBe(language);
    expect(document.documentElement.lang).toBe(language);
    expect(i18next.t("common.close")).toBe(close);
  });
});
