/**
 * The font for Latin text loads with the page. The Japanese one needs hundreds
 * of @font-face rules (200 KB of CSS), so only Japanese readers load it.
 */
import "@fontsource/m-plus-1p/latin-400.css";
import "@fontsource/m-plus-1p/latin-500.css";
import "@fontsource/m-plus-1p/latin-700.css";

import i18next from "./i18n";

function loadJapaneseFont(): void {
  if (i18next.resolvedLanguage?.startsWith("ja")) {
    // Offline or blocked: Japanese text falls back to a system font.
    import("./japaneseFont").catch(() => undefined);
  }
}

loadJapaneseFont();
i18next.on("languageChanged", loadJapaneseFont);
