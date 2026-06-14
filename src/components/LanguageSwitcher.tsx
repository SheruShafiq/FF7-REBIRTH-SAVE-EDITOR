import { useState } from "react";
import { useTranslation } from "react-i18next";

import { SelectPopup } from "./ui";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "../i18n";
import { playSfx } from "../sfx";

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const currentLanguage: SupportedLanguage = i18n.language === "ja" ? "ja" : "en";

  const options = Object.entries(SUPPORTED_LANGUAGES).map(([code, lang]) => ({
    value: code as SupportedLanguage,
    label: `${lang.nativeName} (${lang.name})`,
  }));

  function handleLanguageChange(newLanguage: SupportedLanguage): void {
    i18n.changeLanguage(newLanguage);
    document.documentElement.dir = "ltr";
    document.documentElement.lang = newLanguage;
  }

  return (
    <>
      <button
        type="button"
        className="rb-btn rb-btn--ghost rb-btn--sm"
        data-nav=""
        aria-label="Language"
        onClick={(event) => { playSfx("modal_open"); setAnchor(event.currentTarget); }}
      >
        <span aria-hidden>🌐</span>
        {SUPPORTED_LANGUAGES[currentLanguage].nativeName}
      </button>
      {anchor && (
        <SelectPopup
          anchor={anchor}
          options={options}
          selectedIndex={options.findIndex((option) => option.value === currentLanguage)}
          onSelect={(option) => {
            setAnchor(null);
            playSfx("select");
            handleLanguageChange(option.value);
          }}
          onClose={() => { playSfx("modal_close"); setAnchor(null); }}
        />
      )}
    </>
  );
}
