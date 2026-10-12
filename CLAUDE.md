# FF7 Rebirth Save Editor

React 19 + Vite web app, also packaged as a Windows Electron app (`electron/`).
There is no backend; all save editing happens client-side.

- `src/core/` – byte-level read/write primitives and the template-driven editor context.
- `src/domain/rebirth/` – Rebirth-specific editor, save layout, presets and data tables.
- `src/pages/`, `src/components/` – UI. `src/locales/{en,ja}.json` – translations (keep both in sync).
- `scripts/` – build/asset scripts used by `package.json`. `tools/research/` – one-off save
  reverse-engineering scripts (not part of the app).

Checks: `npm run lint`, `npx tsc -b`, `npm test`, `npm run build:web`.

See AGENTS.md for the save-editing rules (verify writes in game before promoting them).
