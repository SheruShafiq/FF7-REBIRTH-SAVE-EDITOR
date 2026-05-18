# Final Fantasy VII Rebirth Save Editor

Personal React/Vite save editor for Steam `ff7rebirth{xxx}.sav` files. The app keeps parsing and editing local in the browser and is structured so the file adapter can later be replaced by an Electron preload bridge.

## Commands

```bash
npm install
npm run dev
npm test
npm run test:e2e
npm run lint
npm run build
```

## Notes

- UI: React, TypeScript, MUI/Emotion.
- Save core: framework-independent `DataView` parser/editor logic under `src/core` and `src/domain/rebirth`.
- Fixture coverage uses `src/test/fixtures/ff7rebirth001.sav`.
- Upstream offsets/resources are adapted from RyudoSynbios/game-tools-collection under the MIT License; see `THIRD_PARTY_NOTICES.md`.
