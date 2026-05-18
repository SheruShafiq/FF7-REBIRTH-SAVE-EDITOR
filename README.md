# Final Fantasy VII Rebirth Save Editor

Personal React/Vite save editor for Steam `ff7rebirth{xxx}.sav` files. The app keeps parsing and editing local, runs as a static website, and can also be packaged as an Electron desktop app with native Windows file dialogs.

## Commands

```bash
npm install
npm run dev
npm run dev:electron
npm test
npm run test:e2e
npm run lint
npm run build
npm run build:desktop
```

## Notes

- UI: React, TypeScript, MUI/Emotion.
- Save core: framework-independent `DataView` parser/editor logic under `src/core` and `src/domain/rebirth`.
- Desktop: Electron wraps the same web build, uses native Windows save dialogs through a preload bridge, and checks GitHub Releases for prompted updates.
- Web: Vercel/Netlify configs serve the static Vite build and cache `/game-assets/**` aggressively; the service worker caches image assets after first load.
- Fixture coverage uses `src/test/fixtures/ff7rebirth001.sav`.
- Upstream offsets/resources are adapted from RyudoSynbios/game-tools-collection under the MIT License; see `THIRD_PARTY_NOTICES.md`.
