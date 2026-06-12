import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { SelectPopup } from "./ui";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "../i18n";
import { playSfx } from "../sfx";

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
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
        ref={anchorRef}
        type="button"
        className="rb-btn rb-btn--ghost rb-btn--sm"
        data-nav=""
        aria-label="Language"
        onClick={() => { playSfx("modal_open"); setOpen(true); }}
      >
        <span aria-hidden>🌐</span>
        {SUPPORTED_LANGUAGES[currentLanguage].nativeName}
      </button>
      {open && (
        <SelectPopup
          anchor={anchorRef.current}
          options={options}
          selectedIndex={options.findIndex((option) => option.value === currentLanguage)}
          onSelect={(option) => {
            setOpen(false);
            playSfx("select");
            handleLanguageChange(option.value);
          }}
          onClose={() => { playSfx("modal_close"); setOpen(false); }}
        />
      )}
    </>
  );
}
