import { useState } from "react";
import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import { Icons, SelectPopup } from "./ui";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "../i18n";
import { playSfx } from "../sfx";

/** `compact` renders an icon + language code for the top bar. */
export function LanguageSwitcher({ compact }: { compact?: boolean }) {
  const { i18n } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const currentLanguage: SupportedLanguage = i18n.language === "ja" ? "ja" : "en";

  const options = Object.entries(SUPPORTED_LANGUAGES).map(([code, lang]) => ({
    value: code as SupportedLanguage,
    label: `${lang.nativeName} (${lang.name})`,
  }));

  function handleLanguageChange(newLanguage: SupportedLanguage): void {
    const changed = newLanguage !== currentLanguage;
    i18n.changeLanguage(newLanguage);
    document.documentElement.dir = "ltr";
    document.documentElement.lang = newLanguage;
    if (changed) track("language_switch", { to: newLanguage });
  }

  return (
    <>
      <button
        type="button"
        className={compact ? "rb-langbtn" : "rb-btn rb-btn--ghost rb-btn--sm"}
        data-nav=""
        aria-label={`Language: ${SUPPORTED_LANGUAGES[currentLanguage].name}`}
        title={SUPPORTED_LANGUAGES[currentLanguage].nativeName}
        onClick={(event) => { playSfx("modal_open"); setAnchor(event.currentTarget); }}
      >
        <Icons.Languages size={16} strokeWidth={2.1} aria-hidden />
        {compact ? currentLanguage.toUpperCase() : SUPPORTED_LANGUAGES[currentLanguage].nativeName}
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
