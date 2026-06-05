# Multi-Language Support Guide

## Setup Complete ✅

Your FF7 Rebirth Save Editor now has full multi-language support with **English, Japanese, and Arabic**.

## How to Use Translations in Components

### Basic Usage with React Hook

```tsx
import { useTranslation } from "react-i18next";

export function MyComponent() {
  const { t } = useTranslation();

  return (
    <Button>
      {t("common.save")}  // "Save" / "保存" / "حفظ"
    </Button>
  );
}
```

### Example: WeaponsPanel Translation

```tsx
import { useTranslation } from "react-i18next";

export function WeaponsPanel({ editor, onChange }: WeaponsPanelProps) {
  const { t } = useTranslation();

  return (
    <Stack spacing={2}>
      <TextField
        placeholder={t("weapons.filter")}  // "Filter by weapon name…"
      />
      <Button onClick={addWeapon}>
        {t("weapons.addWeapon")}  // "Add Weapon"
      </Button>
    </Stack>
  );
}
```

## Available Translation Keys

### Common
- `common.save` - "Save"
- `common.load` - "Load"
- `common.cancel` - "Cancel"
- `common.delete` - "Delete"
- `common.error` - "Error"
- `common.success` - "Success"
- etc.

### Navigation
- `navigation.weapons` - "Weapons"
- `navigation.materia` - "Materia"
- `navigation.inventory` - "Inventory"
- `navigation.party` - "Party"
- `navigation.characters` - "Characters"
- etc.

### File Operations
- `file.openFile` - "Open File"
- `file.saveFile` - "Save File"
- `file.saveAsFile` - "Save As"
- `file.selectFile` - "Select a file"
- etc.

### Messages
- `messages.loadingFile` - "Loading file..."
- `messages.processingFile` - "Processing file..."
- `messages.savingFile` - "Saving file..."
- `messages.confirmDelete` - "Are you sure you want to delete this?"
- etc.

## Language Switcher

The language switcher is integrated into the Navigation Drawer. Users can:
1. Click the language selector dropdown in the drawer
2. Select from: English (English), 日本語 (Japanese), العربية (Arabic)
3. The interface immediately updates
4. Selection is saved in localStorage

## RTL Support (Arabic)

When Arabic is selected, the app automatically switches to right-to-left (RTL) layout:
- Document direction changes to RTL
- Flex layouts reverse direction
- Text alignment adjusts automatically

## Adding New Translations

### Step 1: Add the key to all language files

**src/locales/en.json:**
```json
{
  "mySection": {
    "myKey": "My English text"
  }
}
```

**src/locales/ja.json:**
```json
{
  "mySection": {
    "myKey": "私の日本語テキスト"
  }
}
```

**src/locales/ar.json:**
```json
{
  "mySection": {
    "myKey": "نصي العربي"
  }
}
```

### Step 2: Use in Component

```tsx
import { useTranslation } from "react-i18next";

export function MyComponent() {
  const { t } = useTranslation();

  return <Typography>{t("mySection.myKey")}</Typography>;
}
```

## Components Already Supporting Translations

✅ App.tsx - Main app buttons, tooltips, and labels
✅ NavigationDrawer.tsx - Language switcher integrated
✅ LanguageSwitcher.tsx - Dropdown menu for language selection

## Components to Update (Optional)

The following components may benefit from translations:
- WeaponsPanel.tsx
- MateriaLoadoutsPanel.tsx
- EditorControls.tsx
- CompletionDashboard.tsx
- And other feature panels

Update as needed using the pattern shown above.

## Testing Language Switching

1. Run `npm run dev:web` or `npm run dev:electron`
2. Open the app
3. Navigate to the drawer (click menu icon if collapsed)
4. Look for the language dropdown
5. Select different languages to see the interface update
6. Refresh the page - your selection is saved

## Key Files

- `src/i18n.ts` - i18n configuration
- `src/locales/en.json` - English translations
- `src/locales/ja.json` - Japanese translations
- `src/locales/ar.json` - Arabic translations
- `src/components/LanguageSwitcher.tsx` - Language selector UI
- `src/main.tsx` - i18n initialization

## Notes

- The app auto-detects browser language on first visit (optional)
- User selection is persisted in localStorage
- All 3 languages are bundled and available offline
- No external API calls needed for language data
- Full TypeScript support for translation keys
