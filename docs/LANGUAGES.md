# Languages

The editor is available in English, Japanese and Spanish. All texts of the interface are
in `src/locales/en.json`, `src/locales/ja.json` and `src/locales/es.json`. Names of items, materia,
weapons and enemies come from the data tables in `src/domain/rebirth/` and are
English only.

## Add or change a text

1. Put the key in **all** files, next to related keys.
2. Use it: `const { t } = useTranslation();` and `t("weapons.usage")`. Values go
   in as `t("weapons.row", { row: 1, name })` and are written `{{row}}` in the text.
   For counts, add `key_one` and `key_other` and pass `count`.
3. Run `npx vitest run --configLoader native src/locales`. It fails when a key is
   missing in one file, when the `{{values}}` differ, or when the source asks for
   a key that is in neither file.

Do not guess the official Japanese name of something in the game. Look it up, or
leave it in English.

## Add a language

1. Copy `src/locales/en.json` to a new file, for example `de.json`, and translate it.
2. Add it to `SUPPORTED_LANGUAGES`, `resources` and `currentLanguage()` in `src/i18n.ts`.
3. Add the file to `src/locales/locales.test.ts`.
4. Check that the font has all letters (`src/main.tsx` loads M PLUS 1p).

The first visit uses the language of the browser (`ja-JP` counts as Japanese, `es-CL` as Spanish).
After that the choice in the top bar is remembered on the device.
