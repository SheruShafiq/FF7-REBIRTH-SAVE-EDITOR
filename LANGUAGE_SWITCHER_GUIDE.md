# 🌐 Language Switcher Location & Usage

## Where to Find the Language Switcher

```
┌─────────────────────────────────────┐
│  FF7 Rebirth Save Editor            │
├──────────┬──────────────────────────┤
│          │ File | Save | Presets... │
│  Navigation                         │
│  Drawer   │                         │
│           │  [Editor Content Area]  │
│  • Dashboard                        │
│  • General                          │
│  • Materia Loadouts                │
│  • Active Party                    │
│  • Party                           │
│  • Characters                      │
│  • Inventory                       │
│  • Materia                         │
│  • Weapons                         │
│  ...                               │
│           │                         │
│  ┌─────────────────────────────┐    │
│  │ 🌍 [Dropdown ▼]             │  ← Language Switcher
│  │    English (English)        │    (appears when drawer
│  │    日本語 (Japanese)        │     is not collapsed)
│  │    العربية (Arabic)         │
│  └─────────────────────────────┘    │
│                                     │
│  ─────────────────────────────────  │
│  © Built by Sheru                  │
│  [GitHub]                          │
└─────────────────────────────────────┘
```

---

## How to Use

### Step 1: Toggle Drawer (if collapsed)
Click the menu icon (≡) at the top-left to expand the navigation drawer

### Step 2: Find Language Selector
Scroll to the bottom of the navigation drawer (just above the "Built by Sheru" credit)

### Step 3: Select Language
Click the dropdown to see available languages:

| Icon | Language | Shows As |
|------|----------|----------|
| 🌍 | English | English (English) |
| 🌍 | Japanese | 日本語 (Japanese) |
| 🌍 | Arabic | العربية (Arabic) |

### Step 4: Done!
The interface switches to your selected language **instantly**

---

## Visual Example: Language Switcher Dropdown

```
┌────────────────────────────────┐
│ 🌍 English ▼                   │
├────────────────────────────────┤
│ English (English)              │
│ 日本語 (Japanese)              │  ← Click to select
│ العربية (Arabic)               │
└────────────────────────────────┘
         ↓ (click one)
              UI Language Changes
```

---

## What Changes When You Switch Languages

✅ **All Button Labels**
- "Save" → "保存" → "حفظ"
- "Open" → "開く" → "فتح"
- "Cancel" → "キャンセル" → "إلغاء"

✅ **All Menu Items**
- "Weapons" → "武器" → "الأسلحة"
- "Materia" → "マテリア" → "ماتيريا"
- "Inventory" → "インベントリ" → "المخزون"

✅ **All Tooltips**
- Hover over icons to see translated tooltips

✅ **Dialog Labels & Messages**
- All user-facing text updates instantly

✅ **Layout**
- Arabic automatically switches to right-to-left (RTL) layout

✅ **Language Preference Saved**
- Your choice is remembered when you reload

---

## Browser Support

| Browser | Support |
|---------|---------|
| Chrome/Chromium | ✅ Full |
| Firefox | ✅ Full |
| Safari | ✅ Full |
| Edge | ✅ Full |

---

## Tips & Tricks

### 💡 Auto-Detection
On **first visit**, the app tries to detect your browser language:
- If your browser is set to Japanese → Loads in Japanese
- If your browser is set to Arabic → Loads in Arabic
- Otherwise → Defaults to English

### 💡 Manual Override
You can always manually select a language from the dropdown - this overrides auto-detection

### 💡 Persistent Selection
Your language choice is saved to browser storage:
- Reload page → Same language persists
- Clear localStorage → Auto-detection runs again

### 💡 Share Preference
Language preference is **not** shared between browsers/devices - each has its own setting

---

## Troubleshooting

### Language Switcher Not Visible?
1. **Drawer is collapsed** → Click menu icon (≡) to expand
2. **Scroll down** in the drawer to find the language selector

### Language Not Changing?
1. Ensure you've released the dropdown (click on language)
2. Check browser console (F12) for any errors
3. Try refreshing the page

### Text Not Translated?
- Some in-game text (from game data) may not be translatable
- UI elements that come from translation files will all be translated
- If you find missing translations, add them to the language files

---

## For Developers: Add Language Support to Your Component

### 1. Import useTranslation
```tsx
import { useTranslation } from "react-i18next";
```

### 2. Use the Hook
```tsx
export function MyComponent() {
  const { t } = useTranslation();

  return (
    <Button>
      {t("section.key")}
    </Button>
  );
}
```

### 3. Reference Docs
- See `TRANSLATION_EXAMPLES.tsx` for more examples
- See `MULTI_LANGUAGE_GUIDE.md` for detailed documentation

---

## File Locations

```
Drawer
└── Located: src/components/shell/NavigationDrawer.tsx
    │
    └── Language Switcher Component
        └── Located: src/components/LanguageSwitcher.tsx

Language Data
└── src/locales/
    ├── en.json (English)
    ├── ja.json (Japanese)
    └── ar.json (Arabic)

Configuration
└── src/i18n.ts
```

---

## Next Steps

1. **Try It**: Launch the app and switch between languages
2. **Explore**: Look at how translations are used in `App.tsx`
3. **Extend**: Add translations to other components using examples
4. **Translate**: Help translate more content if needed

---

## 📞 Need Help?

Check these files for guidance:
- `LANGUAGE_SUPPORT_README.md` - Quick reference
- `MULTI_LANGUAGE_GUIDE.md` - Full documentation
- `TRANSLATION_EXAMPLES.tsx` - Code examples

Happy localizing! 🌍
