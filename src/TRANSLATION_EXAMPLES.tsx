/**
 * Example: How to Use Translations in Your Components
 *
 * This example shows how to add translations to any component in the app.
 */

import { useTranslation } from "react-i18next";
import { Button, TextField, Tooltip } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";

// ============================================================================
// EXAMPLE 1: Simple Button Translation
// ============================================================================
export function ExampleSimpleButton() {
  const { t } = useTranslation();

  return (
    <Button variant="contained">
      {t("common.save")}  {/* Displays: "Save" / "保存" / "حفظ" */}
    </Button>
  );
}

// ============================================================================
// EXAMPLE 2: Tooltip Translation
// ============================================================================
export function ExampleTooltip() {
  const { t } = useTranslation();

  return (
    <Tooltip title={t("file.globalSearch")}>
      <Button startIcon={<SearchIcon />}>
        {t("common.search")}
      </Button>
    </Tooltip>
  );
}

// ============================================================================
// EXAMPLE 3: TextField with Placeholder Translation
// ============================================================================
export function ExampleTextField() {
  const { t } = useTranslation();

  return (
    <TextField
      placeholder={t("weapons.filter")}  // "Filter by weapon name…"
      label={t("weapons.title")}          // "Weapons"
    />
  );
}

// ============================================================================
// EXAMPLE 4: Conditional Text Based on Language
// ============================================================================
export function ExampleConditional() {
  const { i18n } = useTranslation();

  return (
    <div>
      Current Language: {i18n.language}
      {i18n.language === "ar" && (
        <div>This content only shows for Arabic</div>
      )}
      {i18n.language === "ja" && (
        <div>この内容は日本語の場合のみ表示されます</div>
      )}
    </div>
  );
}

// ============================================================================
// EXAMPLE 5: Translation with Interpolation (Variables)
// ============================================================================
// In your JSON file:
// "messages": {
//   "welcome": "Welcome, {{userName}}"
// }

export function ExampleInterpolation() {
  const { t } = useTranslation();

  return (
    <div>
      {t("messages.welcome", { userName: "Cloud" })}
      {/* Displays: "Welcome, Cloud" / "ようこそ、Cloud" / "أهلا بك Cloud" */}
    </div>
  );
}

// ============================================================================
// EXAMPLE 6: Array of Items with Translations
// ============================================================================
export function ExampleList() {
  const { t } = useTranslation();

  const items = [
    { id: "weapons", label: t("navigation.weapons") },
    { id: "materia", label: t("navigation.materia") },
    { id: "inventory", label: t("navigation.inventory") },
  ];

  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>{item.label}</li>
      ))}
    </ul>
  );
}

// ============================================================================
// BEST PRACTICES
// ============================================================================

/*
1. ALWAYS call useTranslation() at the top of your component:
   const { t } = useTranslation();

2. Use the `t()` function for all user-facing strings:
   ❌ <Button>Open</Button>
   ✅ <Button>{t("file.openFile")}</Button>

3. Keep translation keys organized by feature:
   ✅ t("weapons.title")
   ✅ t("navigation.weapons")
   ❌ t("open_file_dialog")

4. For tooltips and aria-labels, always use translations:
   <Tooltip title={t("file.openFile")} />

5. If you add a new UI string, add it to ALL three language files:
   - src/locales/en.json
   - src/locales/ja.json
   - src/locales/ar.json

6. For RTL (Arabic) layouts, use flexDirection or direction CSS:
   // This automatically works with i18n direction
   <Stack direction={i18n.language === "ar" ? "row-reverse" : "row"} />
*/
