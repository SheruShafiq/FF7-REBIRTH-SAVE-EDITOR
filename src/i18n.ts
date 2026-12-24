import i18next from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import en from "./locales/en.json";
import es from "./locales/es.json";
import ja from "./locales/ja.json";

// Supported languages
export const SUPPORTED_LANGUAGES = {
  en: { name: "English", nativeName: "English" },
  ja: { name: "Japanese", nativeName: "日本語" },
  es: { name: "Spanish", nativeName: "Español" },
} as const;

export type SupportedLanguage = keyof typeof SUPPORTED_LANGUAGES;

const resources = {
  en: { translation: en },
  ja: { translation: ja },
  es: { translation: es },
};

export function currentLanguage(): SupportedLanguage {
  const language = i18next.resolvedLanguage;
  return language === "ja" || language === "es" ? language : "en";
}

/** Tells browsers and screen readers which language the page is in. */
function markPageLanguage(): void {
  document.documentElement.dir = "ltr";
  document.documentElement.lang = currentLanguage();
}

i18next.on("initialized", markPageLanguage);
i18next.on("languageChanged", markPageLanguage);

void i18next
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: "en",
    // "ja-JP" is Japanese, "es-CL" is Spanish and "en-GB" is English.
    supportedLngs: Object.keys(SUPPORTED_LANGUAGES),
    nonExplicitSupportedLngs: true,
    load: "languageOnly",
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
    },
  });

export default i18next;
