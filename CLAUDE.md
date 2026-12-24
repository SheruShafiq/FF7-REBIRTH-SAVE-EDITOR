# FF7 Rebirth Save Editor

React 19 + Vite web app, also packaged as a Windows Electron app (`electron/`).
There is no backend; all save editing happens client-side. The web build has optional,
consent-gated analytics in `src/analytics/` (off until `GA_MEASUREMENT_ID` is set and the user
agrees; the desktop build has none, and no save data, file names or error text is ever sent).

- `src/core/` – byte-level read/write primitives and the template-driven editor context.
- `src/domain/rebirth/` – Rebirth-specific editor, save layout, presets and data tables.
- `src/analytics/` – `events.ts` is the only place event names and parameters are defined;
  add events there and call `track()` from shared code (it is a no-op on desktop).
- `src/pages/`, `src/components/` – UI. `src/locales/{en,ja,es}.json` – translations (keep all in sync).
- `electron/saveStore.ts` – the only code that reads or writes save files on disk. Keep it that way: it ties Save to the
  opened file, notices changes on disk and backs up every version it replaces. `electron/main.ts` is the window, menu and updater.
- `scripts/` – build/asset scripts used by `package.json`. `tools/research/` – one-off save
  reverse-engineering scripts (not part of the app).

Checks: `npm run lint`, `npx tsc -b`, `npm test`, `npm run test:e2e` (website in a browser), `npm run test:electron` (real
desktop app). CI runs them all. Player-facing changes go into `CHANGELOG.md`, which is also the text of the GitHub release.

See AGENTS.md for the save-editing rules (verify writes in game before promoting them).
