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

## Desktop Updates

Packaged desktop builds check for updates on startup and every 4 hours while the app is open. If the GitHub release contains Electron updater metadata, users can download the update in-app and restart to install it. If the metadata is missing, the app falls back to GitHub's latest release endpoint and prompts users to open the latest release page manually.

For automatic download/restart updates, publish releases with the Windows installer, its blockmap, and `latest.yml`. The existing `npm run dist:win` command is configured for GitHub Releases; run it with a GitHub token that can create releases and upload assets.

## Notes

- UI: React, TypeScript, MUI/Emotion.
- Save core: framework-independent `DataView` parser/editor logic under `src/core` and `src/domain/rebirth`.
- Desktop: Electron wraps the same web build, uses native Windows save dialogs through a preload bridge, and checks GitHub Releases for prompted updates.
- Web: Vercel/Netlify configs serve the static Vite build and cache `/game-assets/**` aggressively; the service worker caches image assets after first load.
- Fixture coverage uses `src/test/fixtures/ff7rebirth001.sav`.
- Upstream offsets/resources are adapted from RyudoSynbios/game-tools-collection under the MIT License; see `THIRD_PARTY_NOTICES.md`.


TODO:
Analyzing your answers...

Here is a comprehensive, functionality-focused plan you can feed to an LLM to begin implementing these features into the `rebirthSaveEditor` codebase.

***

### 🎯 Overview & Context
We are expanding the functionality of the `rebirthSaveEditor` app (a save editor for Final Fantasy VII Rebirth). The core hex parsing, bitflag reading/writing (`byteOps.ts`), UI logic, and template engine (template.ts) are already highly robust. The goal is strictly to expand the functionality by adding new supported values into the existing parsing structures.

Please rely heavily on template.ts for adding structural definitions, and hooks.ts if conditional logic is needed. UI modifications should be minimal, utilizing the project's existing dynamic rendering.

### 📋 Task 1: "Safe Mode" & Experimental Progress Toggle (QoL)
**Objective:** Protect users from soft-locking by preventing writes to low-confidence memory regions.
*   **File:** experimentalProgress.ts
*   **Implementation Steps:**
    1.  Update the `writeExperimentalCandidate` function to accept a `strictMode` boolean.
    2.  If `strictMode === true` and `candidate.confidence === 'low'` (or unmapped region), throw an error or early return before interacting with `dataView`.
    3.  Define a new top-level toggle in template.ts (under `General` -> `Settings` or similar) mapped to a frontend state that dictates this `strictMode`.

### 📋 Task 2: Gold Saucer Affinity Editor Expansion
**Objective:** Leverage the existing affinity offset structure to create forced "Intimate Date" presets.
*   **Files:** template.ts and potentially hooks.ts.
*   **Implementation Steps:**
    1.  In template.ts, locate the `relationship-%index%` block (approx line 375).
    2.  The raw value is already mapped (`dataType: "uint32"`, `offset: 0xa8`).
    3.  Create an overarching "Gold Saucer Presets" section. You can implement this as a new `group` type, or as a set of virtual bits/flags.
    4.  *Logic:* Create a hook in hooks.ts that intercepts the preset selection. When a user clicks "Aerith Intimate Date," the hook should force the `uint32` at `offset: 0xa8` for Aerith to `>= 50%` of max value (exact bounds TBD by save dumping), and optionally zero out the others.
    5.  *Stretch:* Map the 1-star, 2-star, and 3-star dialogue choice flags inside the `0x448c0` to `0x45080` region (Regional Event Flags).

### 📋 Task 3: Chadley 100% Completion (World Intel)
**Objective:** Create a master toggle to mass-edit World Intel bitflags.
*   **File:** template.ts
*   **Implementation Steps:**
    1.  Numerous bitflags for regions (Grasslands, Junon, etc.) already exist. 
    2.  Create a new `Chadley World Intel` section in the template.
    3.  Map the known missing bitflags for Towers, Fiend Hunts, Lifesprings, and Protorelics. 
    4.  *Implementation strategy:* Use the existing `bitflags` array structure so the UI dynamically generates checkboxes that write via `byteOps.ts`. You do not need to create a custom UI; just populate the JSON template correctly.

### 📋 Task 4: Minigame High-Score Spoofing & Domination
**Objective:** Add editability for Minigame scores alongside Queen's Blood.
*   **Files:** template.ts
*   **Implementation Steps:**
    1.  In template.ts near the `Queen's Blood` definition (approx line 4600), create a new section called `Minigames`.
    2.  Add definition blocks for the high scores of specific minigames (3D Brawler, G-Bike, Fort Condor, Desert Rush, Glide de Chocobo).
    3.  These will be standard `variable` types (likely `uint32` or `uint16`). Leave the `offset` values blank or marked with a standard internal `#TODO` comment for the moment, as securing the exact hex offsets requires manual save diffing. 
    4.  Add a `Chocobo Racing` block for Chocobo gear and stats. (If Chocobo stats are dynamically derived from gear, focus entirely on generating the inventory/bitflags to unlock all Chocobo Gear).

### 📋 Task 5: Progression Expansion (SP / Weapon Proficiency)
**Objective:** Add missing character progression stats.
*   **Files:** template.ts, hooks.ts.
*   **Implementation Steps:**
    1.  Near the `characterExperience` and `HP/MP` block in template.ts, define an entry for `Skill Points (SP)`.
    2.  Define an entry for `Weapon Proficiency` (likely an array of variables). 
    3.  Like the Minigame scores, define the schema and utilize a placeholder for the exact hex offset. SP is highly likely located near `0x50` to `0xA8` in the character struct block.
    4.  Ensure hooks.ts restricts these fields properly per character, similarly to how `overrideParseItem` currently handles relationships.
