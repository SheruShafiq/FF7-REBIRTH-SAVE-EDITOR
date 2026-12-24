# FF7 Rebirth Save Editor Backlog

Last updated: 2026-12-22

This README is currently a handoff backlog for the next implementation pass. Tickets
are sorted from hardest to easiest, based on save-file risk, amount of unknown data,
and how much in-game verification is needed.

## Current State

- Materia Loadouts and Enemy Intel have already had the most visible UI cleanup.
- Gilgamesh replay (`gilgameshPhases.ts`) restores a captured phase. It never writes the
  Enemy Intel table, the Party Level or the inventory. The older reset has been removed.
- The Active Party editor writes the verified party structures (global status
  array + slot maps + leader + active preset block) and passed in-game probes
  on 2026-06-12, including Zack/Sephiroth guests, custom leaders, and
  two-member parties.
- Completion Dashboard already reads World Intel, Queen's Blood, chocobo stops,
  piano, challenges, and Enemy Intel summaries.
- 2026-06-15 parser/UI audit: core Enemy Intel and Challenges offsets still match
  the original game-tools-collection reference editor. Challenge completion must
  read both the old headline progression bit and the per-record difficulty/time
  block; completed records can exist with stale headline flags (observed on UPA
  record `0x5e`). Enemy Intel remains entry bit + assessed bit; do not remap the
  assessed count to Play Log semantics without controlled before/after captures.
- 2026-06-15 Chadley follow-up: Events / World Intel is still a raw flag surface,
  not a verified PS5-to-PC completion transfer. Region completed flags do not
  automatically write Chadley Materia Development levels, combat simulator
  prerequisite records, quest completion, discovery/entry flags, rewards, or
  summon materia inventory levels. Summon levels are also stored on the summon
  materia inventory rows (`materiaLevel`), so Divine Intel flags alone may not
  make Titan/Phoenix/etc. display as upgraded.
- 2026-06-15 UI fix: `SchemaEditor` must call `prepareItem()` before rendering
  sections. Character ability blocks depend on that hook to hide non-selected
  characters; without it, Yuffie-only entries such as `Hunter's Precision` can
  appear while another character is selected.
- 2026-06-15 Events-tab toggle fix: Operations presets write raw bitflags directly,
  while individual Events toggles also run the `hiddenEvents` after-write hook.
  That hook must treat paired hidden POI flags as optional; unpaired event rows
  should simply write their own bit and not throw before the UI refresh/export path.
- Materia loadouts are stored locally in browser storage or Electron user data.
  Profiles can now be deleted from the profile list (with confirmation).
- Arabic localization has been removed; the app is English/Japanese only.
- The Presets panel now has a separate "Reset Operations (Experimental)" group with
  Queen's Blood and per-region World Intel resets, including an exact-change preview
  in the confirm dialog. These writes use the mapped flag surfaces but have NOT yet
  been verified in game.

## User Requests Being Tracked

- Reset Queen's Blood and World Intel missions on a completed save. Chapter Select
  does not reset these permanent overworld objectives.
  STATUS: Implemented as guarded reset operations in the Presets panel (see ticket 5).
  Needs an in-game verification pass on a completed save before promoting out of
  the experimental group.
- Add a delete function for saved materia loadouts.
  STATUS: Done. Each saved profile has a delete button with confirmation.
- Prevent, undo, or control learned weapon abilities.
- Make HP and MP edits actually persist in game. A user reported raising HP from
  8000 to 9000 had no effect after loading the save.
- Reset chocograss discovery/reward state for a save that has 50 chocograss but did
  not receive rewards.
- Freely change party members, including Zack and Sephiroth.
  STATUS: Done and verified in game 2026-06-12 (ticket 1). The Active Party
  editor can set any members, including Zack/Sephiroth guests.
- Support Hard Mode style party changes, including removing Cloud from the active
  party when the game would normally allow it.
  STATUS: Done and verified in game 2026-06-12. Cloud can be benched or removed,
  any leader works, and two-member (or solo) parties load and fight.

## Tickets, Hardest First

### 1. Reliable Party Editor, Guests, and Party Size

Difficulty: 5/5

STATUS (2026-06-12): DONE — VERIFIED IN GAME. All four probes passed,
including combat: normal-mode arbitrary party (Cloud/Red XIII/Barret),
normal-mode Zack+Sephiroth guests, hard-mode two-member party, and a
Sephiroth-led party. The Active Party editor now writes the verified
structures and is no longer experimental.

- The 2026-06 controlled captures (saves 1-9) + community Zack/Sephiroth saves
  revealed the real model: a global per-character status array at `0x10e21c`
  (00 absent / 01 active / 03 locked / 05 reserve), an active slot map at
  `0x122ef8`, a reserve bench map at `0x122f08`, leader u32 at `0x450c0`,
  preset index u8 at `0x10e58`, and per-preset status arrays at
  ctx+`0x186` (ctx bases 0xe0000/0xe05c0/0xe0b80 = presets 1/2/3).
- The old writer failed because it wrote stale-prone *lists* and never touched
  the status arrays. Scene rows were a false lead (constant per playthrough).
- `partyFormation.ts` rewritten; `partyFormation.test.ts` replays the user's
  own in-game edits (1→2, 2→3, 5→6, 6→7, 7→8) byte-exactly through the writer.
- Verification scripts: `scripts/partyModelVerify2026.mjs`,
  `scripts/partyDiffClassify2026.mjs`, `scripts/partyAnalysis2026.mjs`.
- Verified 2026-06-12: all four probes in `output/party-probes/` loaded and
  fought correctly in game (arbitrary normal-mode party, Zack+Sephiroth
  guests, two-member party, Sephiroth as leader).
- Optional follow-up: diff a game-resaved probe to confirm the game never
  normalizes the written structures (no in-play symptom observed).

Goal: Make party edits survive game load/save cycles, support Zack and Sephiroth when
the save state can safely support them, and eventually support smaller/larger party
layouts if verified.

Maintenance notes:

- Keep the verified party writer and fixture-replay tests as the source of truth
  for future party work.
- Do not revive legacy party triplet/scene-row candidates without a new positive
  in-game probe.
- If new guest/party-size behavior is added, prove it with the same
  capture -> writer -> probe -> game-resave loop used for ticket 1.

Relevant files:

- `src/domain/rebirth/partyFormation.ts`
- `src/components/ActivePartyPanel.tsx`
- `src/domain/rebirth/experimentalProgress.ts`
- `src/domain/rebirth/RebirthSaveEditor.ts`
- `src/domain/rebirth/template.ts`
- `scripts/findPartyFormation.mjs`
- `scripts/findActiveParty.mjs`
- `scripts/findPartySlots.mjs`
- `scripts/findPartySlots2.mjs`
- `scripts/findParty32.mjs`
- `scripts/checkParty44700.mjs`
- `saves/Zack And Sephiroth save files/`

Suggested chunks:

1. Preserve the existing verified model unless new controlled captures contradict
   it.
2. Add new capture-replay tests before changing writer semantics.
3. Keep guest characters and party-size behavior in normal UI only while in-game
   probes continue to pass.

Acceptance criteria:

- Edited party survives load, combat transition, menu reopen, and game-resave.
- Historical failed saves do not collapse to the old broken party state.
- Guest and custom-size parties remain clearly labeled as verified behavior.

### 2. Materia Loadouts On The Fly Via Memory Editing

Difficulty: 5/5

Goal: Apply materia loadouts to the running game process without exporting and
reloading a save.

Known context:

- Current loadouts are save-file based.
- There is no memory editing layer in the repo yet.
- The existing loadout logic is useful, but runtime memory will need its own process
  attach, address discovery, safety checks, and rollback story.

Relevant files:

- `src/domain/rebirth/materiaLoadouts.ts`
- `src/components/MateriaLoadoutsPanel.tsx`
- `src/adapters/materiaLoadoutStore.ts`
- `electron/main.ts`
- `electron/preload.ts`
- `src/desktop/desktopBridge.ts`

Suggested chunks:

1. Decide whether this is Electron-only. Browser builds cannot safely do this.
2. Build a read-only process attach prototype first.
3. Locate runtime materia/equipment structures from known save data or pointer scans.
4. Add a dry-run validator that compares in-memory equipment against the loaded save.
5. Only then implement writes with backup/export prompts and obvious "experimental"
   labeling.

Acceptance criteria:

- The app refuses runtime editing when the game process is missing or version checks
  fail.
- Dry-run can show the current in-game loadout before any write occurs.
- Applying a loadout changes the running game without corrupting inventory or
  creating duplicate materia.

### 3. Rebattle Legendary Bosses and Story Bosses

Difficulty: 5/5

STATUS (2026-06-12): DONE for Gilgamesh Island — VERIFIED IN GAME.

Probe results: probe-e (completed -> gauntlet unlocked) and probe-f
(completed -> before Gilgamesh) worked flawlessly; probe-h (forward jump)
also worked. Probe-g (revert backwards past the gate to "arrival") FAILED —
the gauntlet initiation prompts never appear, so backwards-past-the-gate
reverts stay internal-only. The UI exposes exactly two verified actions:
"Redo Full Gauntlet" and "Re-fight Gilgamesh"
(`GILGAMESH_VERIFIED_TARGETS`). Other bosses remain future work and can
reuse the same capture -> generate -> probe pipeline.

- Captures: `saves/Gilgamesh Saves/ff7rebirth012-018.sav` = arrival / gauntlet
  unlocked / fight 1 done / fight 2 done / fight 3 done / before Gilgamesh /
  completed (see the chat breakdown; party swap + "Always Max Damage" noise in
  save 13 was identified via the verified party model and excluded).
- Engine: `src/domain/rebirth/gilgameshPhases.ts` +
  `gilgameshPhaseData.ts` (generated by
  `scripts/generateGilgameshPhaseData.mjs`). 444 masked patch points restore
  island-local quest flags, actor-state words, discovered markers, gate
  checkpoints, and spawn records; 3 global accumulators (0x4104, 0x4144,
  0x32b24) are delta-adjusted relative to the detected current phase
  (18 quest-flag detection points; all 7 phases pairwise distinguishable).
- Never touched: party, inventory/materia (protorelics, rewards, AP),
  bestiary/codex records, settings. Documented in the UI.
- UI: the Experimental panel's Gilgamesh card is now a phase selector with
  detected-phase display and preview. The older `applyGilgameshResetCandidate`
  was removed in 1.4: it wrote to the Party Level and to an inventory quantity.
- Tests: `gilgameshPhases.test.ts` runs the full 42-pair revert matrix across
  the captures byte-exactly, plus detection/idempotence/protected-region
  checks.
- The actor-presence discovery (Chadley vs Gilgamesh) is covered: the actor
  state words at 0x629dc4-0x62a25x are part of the patch surface.
- KNOWN LIMITATION: reverting to "arrival" (pre-gate) does not restore the
  gauntlet initiation prompts (probe-g). Transient gate-cutscene/objective
  state is not captured; do not expose arrival reverts without new captures
  isolating that state.

Goal: Let users replay major bosses and story bosses without starting a new save.

Known context:

- Gilgamesh is the only active implementation area.
- `applyGilgameshPhaseRevert` replays the island from a captured phase.
- Full Gilgamesh gauntlet reset is disabled in `RebirthSaveEditor` because testing
  reached the arrival cutscene but left fights completed and the dojo door closed.
- `scanGilgameshGauntletDiagnostics()` already reports suspect groups for fight
  availability and door state.

Relevant files:

- `src/domain/rebirth/experimentalProgress.ts`
- `src/components/ExperimentalProgressPanel.tsx`
- `src/domain/rebirth/RebirthSaveEditor.ts`
- `scripts/diffSaves.mjs`
- `scripts/chadleyDebug.mjs`
- `scripts/analyseIsland.mjs`
- `scripts/gauntletDiff.mjs`
- `scripts/patchSave.mjs`
- `scripts/islandDiff.mjs`
- `scripts/islandFullDiff.mjs`
- `scripts/s20vs21diff.mjs`
- `scripts/targetedInspect.mjs`

Suggested chunks:

1. Finish Gilgamesh gauntlet diagnostics before adding more bosses.
2. Capture known-good saves for every phase: before discovery, after discovery,
   pre-fight, defeated, game-resaved after editor patch.
3. Separate quest flags, scene actor state, world object state, reward state, and
   encounter records.
4. Promote only the smallest verified patch set for one boss at a time.
5. Build a reusable boss-reset patch model after two bosses are proven.

Acceptance criteria:

- Reset boss appears in world or simulator as expected.
- Rewards and completion records behave intentionally, with no accidental duplicate
  or missing key rewards.
- Save remains stable after winning the reset fight and saving again.

### 4. Physical Coordinates Modifier

Difficulty: 4/5

Goal: Let users set spawn/location coordinates so a save loads at a chosen map
position.

Known context:

- No UI or domain implementation exists yet.
- `scripts/s20vs21diff.mjs` marks low save ranges and transform ranges as volatile,
  including `0x003c30-0x003dff`, `0x0048ff`, `0x10e200-0x10e3e7`, and
  `0x0621c0-0x0621ff`.
- The current note says "Physical Coordinates Modifier", but the authoritative
  coordinate, region/map ID, rotation, and spawn context fields still need proof.

Relevant files:

- `src/domain/rebirth/template.ts`
- `src/core/byteOps.ts`
- `src/components/EditorControls.tsx`
- `scripts/s20vs21diff.mjs`

Suggested chunks:

1. Capture two saves in the same map with slightly different positions.
2. Capture two saves in different maps to separate coordinates from map/area IDs.
3. Identify float32 triplets and rotation fields that change predictably.
4. Add a read-only coordinate diagnostics panel first.
5. Implement write controls only after loading a patched save proves the fields are
   authoritative.

Acceptance criteria:

- Edited save loads at the requested position in the expected area.
- Bad coordinates can be reset or clamped.
- The UI warns users before writing unverified map or transform data.

### 5. Reset Queen's Blood, World Intel, and Other Permanent Overworld Objectives

Difficulty: 4/5

STATUS (2026-06-11): Implemented, pending in-game verification.

- `presets.ts` now has a "reset" preset category: `qb-reset-all` (clears all 30
  defeated-player flags and zeroes the `0x32b18` counter) and one
  `world-intel-reset-<region>` per region (clears only the mapped "completed"
  flags; discovery/entry flags and rewards untouched).
- The Presets panel renders these in a separate "Reset Operations (Experimental)"
  group; the confirm dialog shows an exact preview of every flag/counter that will
  change (`preview()` on the preset). No global reset-everything exists.
- Unit tests cover flag clearing, counter reset, region isolation, and preview
  accuracy (`src/domain/rebirth/presets.test.ts`).

STATUS (2026-07-01): First in-game verification pass came back (user feedback).
Region World Intel reset was too blunt — clearing certain intel categories by
flag alone breaks them because they carry scene-actor / event-sequence state a
save edit cannot restore. Findings and fixes:

- Expedition & Chocobo intel: replaying after a flag reset SOFTLOCKS (Cloud
  frozen after the prompt / after mounting the chocobo, no map, forced quit).
  Same failure class as the Gilgamesh gauntlet reset. Both categories are now
  EXCLUDED from the blanket region reset (`RESETTABLE_WORLD_INTEL_CATEGORIES` in
  `dashboardDefinitions.ts`).
- Phenomenon (Protorelic) intel: only the Gilgamesh gauntlet (its own dedicated
  feature) is replayable; the six regional Protorelic chains are not — they need
  active scene-actor editing, not flag toggles. Now EXCLUDED from the region
  reset for every region. Meridian Ocean is Protorelic-only, so it no longer
  gets a region reset preset at all.
- Excavation intel: a flag reset alone never respawns the dig sites because the
  game hides them while the player still owns the dug Transmuter Chips. Added
  dedicated per-region `world-intel-excavation-reset-<region>` presets that clear
  the excavation completed flags AND remove the mapped chips (shown in the
  preview). Chip map verified against Game8 + PowerPyx dig-site guides and the
  `resource.ts` item indices (`EXCAVATION_CHIP_DROPS`, block `0x4e20-0x4e3e`).
- The blanket region reset now only clears Activation, Moogle, Divine, Fiend, and
  Classified completed flags. An Operations-page note explains why the others are
  disabled (`presets.resetDisabledNote`).
- REMAINING: (a) in-game confirm that Excavation sites respawn after the chip
  removal + re-dig, and that the remaining resettable categories are safe; (b)
  map the Expedition / Chocobo / Protorelic scene-actor state before those can be
  re-enabled (probe-save workflow). Group stays labeled experimental.

Goal: Let completed saves replay permanent overworld content that Chapter Select
does not reset.

Known context:

- User specifically asked for Queen's Blood and World Intel resets.
- Completion Dashboard already reads many relevant flags.
- World Intel completed flags and Queen's Blood player defeated flags are mapped in
  `dashboardDefinitions.ts`.
- `transferableSections` already defines safe copy ranges for World Intel by region,
  all chocobo stops, piano, and Queen's Blood player flags. This is not the same as
  a reset feature, but it gives known ranges.
- Queen's Blood has a defeated player counter at `0x32b18` plus per-player flags at
  `0x44fc4-0x44fc7`.

Relevant files:

- `src/domain/rebirth/dashboardDefinitions.ts`
- `src/domain/rebirth/presets.ts`
- `src/domain/rebirth/RebirthSaveEditor.ts`
- `src/components/CompletionDashboard.tsx`
- `src/components/SectionImportPanel.tsx`
- `src/components/PresetsPanel.tsx`
- `src/locales/en.json`
- `src/locales/ja.json`

Suggested chunks:

1. Add reset operations separately from "mark complete" presets.
2. Start with Queen's Blood player flags and counter because the mapped surface is
   compact.
3. For World Intel, reset one region at a time and compare map icons, cutscenes,
   Chadley dialogue, rewards, and completion counters.
4. Avoid one global "reset everything" button until region-specific resets are
   verified.
5. Add preview text showing exactly which flags/counters will change.

Acceptance criteria:

- Queen's Blood opponents become replayable and counters update consistently.
- A reset World Intel objective appears on the map and can be completed again.
- Region reset does not break unrelated regions, protorelic chains, or rewards.

### 6. Cloud Saves for Materia Loadouts

Difficulty: 3/5

Goal: Sync materia loadout profiles through a simple account, with Convex.

Known context:

- Local persistence already exists.
- Electron stores `materia-loadouts.json` under app user data.
- Browser stores the same serialized profile JSON in local storage.
- Import/export JSON and CSV already exist.

Relevant files:

- `src/adapters/materiaLoadoutStore.ts`
- `src/components/MateriaLoadoutsPanel.tsx`
- `electron/main.ts`
- `electron/preload.ts`
- `src/desktop/desktopBridge.ts`
- `src/core/model.ts`

Suggested chunks:

1. Define the server profile schema and versioning.
2. Add account/session UI that does not block local loadout usage.
3. Implement pull, push, conflict resolution, and last-write metadata.
4. Keep JSON import/export as the manual backup path.

Acceptance criteria:

- User can sign in, sync profiles, sign out, and keep local profiles intact.
- Conflicting edits do not silently overwrite newer profiles.
- Cloud sync failure does not break local save editing.

### 7. HP and MP Edits That Persist

Difficulty: 3/5

Goal: Make HP/MP editing match how the game derives character stats.

Known context:

- `template.ts` exposes character HP and MP groups around character offsets:
  - HP current: `0x40`
  - HP max: `0x44`, currently disabled
  - MP current: `0x48`
  - MP max: `0x4c`, currently disabled
- A user reported raising HP from 8000 to 9000 did not affect the loaded game.
- Max HP/MP may be derived from level, equipment, materia, folio flags, or another
  recalculated stat block.

Relevant files:

- `src/domain/rebirth/template.ts`
- `src/domain/rebirth/hooks.ts`
- `src/domain/rebirth/RebirthSaveEditor.ts`
- `src/components/EditorControls.tsx`

Suggested chunks:

1. Confirm whether current HP/MP edits work when max HP/MP is not raised.
2. Diff before/after saves where the game naturally changes max HP/MP.
3. Identify whether the disabled max fields are authoritative or overwritten.
4. If stats are derived, expose a safer "set current to max" or "stat bonus" editor
   instead of raw max writes.

Acceptance criteria:

- User can make a documented HP/MP change and see it after loading the save.
- UI labels explain whether values are current, max, derived, or experimental.
- Invalid values are clamped and cannot produce broken character state.

### 8. Prevent or Unlearn Weapon Abilities

Difficulty: 3/5

Goal: Let users control learned weapon abilities so weapon choice stays situational.

Known context:

- No confirmed weapon-ability learned flag map is documented in the repo.
- `template.ts` contains many folio and weapon-ability-related labels, but those are
  not proof that weapon mastery flags are mapped.
- User intent: prevent automatic permanent learning, or undo learned abilities.

Relevant files:

- `src/domain/rebirth/template.ts`
- `src/domain/rebirth/resource.ts`
- `src/domain/rebirth/hooks.ts`
- `src/components/WeaponsPanel.tsx`

Suggested chunks:

1. Capture a save before and after mastering one weapon ability.
2. Diff the save and isolate ability learned flags from AP/proficiency counters.
3. Build a read-only "weapon ability mastery" diagnostics table.
4. Add unlock/lock writes only after in-game menu and combat tests pass.

Acceptance criteria:

- The game treats the ability as unlearned after edit.
- Weapon equipment, proficiency progress, and menu display stay consistent.
- Bulk actions include clear warnings about experimental state.

### 9. Performance Pass on Laggy Screens

Difficulty: 3/5

STATUS (2026-06-11): First pass done; profile with a real save to find remaining
offenders.

- Schema search query is now deferred (`useDeferredValue`) before it reaches
  `EditorControls` and `EnemyIntelPanel`, so typing no longer synchronously
  re-walks the whole item tree per keystroke.
- Global Search filtering is deferred the same way.
- Enemy Intel rows are memoized with a stable select callback; selecting a row
  re-renders 2 rows instead of the whole list, and the selection-sync effect was
  replaced with a derived value (this also fixed a pre-existing
  react-hooks/set-state-in-effect lint error).
- REMAINING: runtime profiling with a large save to confirm which screens still
  lag (the original report did not name them).

Goal: Reduce lag on expensive screens without changing save behavior.

Known context:

- User note: "some screens lag ALOT".
- Large screens include inventory, schema sections, Materia Loadouts, Enemy Intel,
  dashboard, search, and diff views.
- The project already uses React, MUI, lazy panels, and `@tanstack/react-virtual`.

Relevant files:

- `src/App.tsx`
- `src/components/EditorControls.tsx`
- `src/components/MateriaLoadoutsPanel.tsx`
- `src/components/EnemyIntelPanel.tsx`
- `src/components/BulkInventoryPanel.tsx`
- `src/components/GlobalSearchPanel.tsx`
- `src/components/SaveDiffPanel.tsx`

Suggested chunks:

1. Profile which panels lag with a real save loaded.
2. Memoize expensive derived data and avoid recreating full option lists on every
   keystroke.
3. Virtualize long lists where not already virtualized.
4. Debounce global search and heavy filters.
5. Add regression tests only where behavior could change.

Acceptance criteria:

- Navigation and typing stay responsive on large saves.
- Heavy panels do not recompute unrelated data after every edit.
- No save data changes from performance-only work.

### 10. Chocograss Discovery and Reward Reset

Difficulty: 2/5

Goal: Fix saves where chocograss count/rewards are out of sync.

Known context:

- User report: they have 50 chocograss, but the game is not giving the rewards.
- No confirmed chocograss offsets were found in the current repo search.
- This is probably a smaller flag/counter mismatch, but it needs save evidence.

Relevant files:

- `src/domain/rebirth/template.ts`
- `src/domain/rebirth/dashboardDefinitions.ts`
- `src/domain/rebirth/presets.ts`
- `scripts/diffSaves.mjs`

Suggested chunks:

1. Get a broken user save and, if possible, a nearby working save.
2. Search template/resource labels for the item/reward names once the exact in-game
   wording is known.
3. Diff count, discovery flags, and reward-claimed flags.
4. Add a focused repair action rather than a broad reset.

Acceptance criteria:

- Broken save can claim or receive the missing chocograss rewards.
- Repair does not reduce collected chocograss unless explicitly requested.
- UI names the exact state being repaired.

### 11. UI Improvements

Difficulty: 2/5

Goal: Continue making the app easier to scan and safer to use.

Known context:

- Materia Loadouts and Enemy Intel have already been improved.
- Remaining broad areas likely include schema-heavy sections, presets, completion
  tools, experimental progress, bulk inventory, and navigation density.

Relevant files:

- `src/App.tsx`
- `src/theme/rebirthTheme.ts`
- `src/components/EditorControls.tsx`
- `src/components/shell/NavigationDrawer.tsx`
- `src/components/CompletionDashboard.tsx`
- `src/components/PresetsPanel.tsx`
- `src/components/ExperimentalProgressPanel.tsx`
- `src/components/BulkInventoryPanel.tsx`

Suggested chunks:

1. Pick one screen per pass.
2. Preserve existing visual direction from the improved Materia Loadouts and Enemy
   Intel screens.
3. Add clearer empty, dirty, risky, and experimental states.
4. Keep cards and nested panels restrained so data remains scannable.

Acceptance criteria:

- One target workflow is faster and clearer.
- Mobile and desktop layouts do not overlap or clip text.
- No unrelated feature behavior changes.

### 12. Fix Images Missing in Windows Build

Difficulty: 2/5

STATUS (2026-06-11): Smoke test added; build verified up to `dist/`. Installed
NSIS build still needs a manual check.

- New test `src/domain/rebirth/assetReferences.test.ts` scans every static
  `assetPath()`/`assetCssUrl()` string literal in `src/` and asserts the file
  exists in `public/`, resolves a visual for every item/materia/weapon resource
  entry, and checks all section art + character portraits. Missing assets now
  fail `npm test` loudly.
- `npm run build:renderer:desktop` verified: all 844 `public/game-assets` files
  are copied into `dist/game-assets`, and logo/background/QR exist in `dist/`.
- `npm run build:web` verified to still pass.
- REMAINING: run `npm run dist:win`, install the NSIS build, and confirm images
  render from the ASAR package (path verification covers `dist/` only).

Goal: Ensure packaged Windows/Electron builds can load all public game assets,
portraits, icons, section images, backgrounds, and QR/image assets.

Known context:

- This bug was present in an older README TODO.
- The app uses `assetPath()` and `assetCssUrl()` to build paths from
  `import.meta.env.BASE_URL`.
- `vite.config.ts` uses `base: './'` for desktop builds and `base: '/'` for web
  builds.
- Electron packaging includes `dist/**/*`, `dist-electron/**/*`, and
  `package.json`; public assets should be copied into `dist` by Vite.

Relevant files:

- `src/core/assets.ts`
- `vite.config.ts`
- `package.json`
- `electron/main.ts`
- `src/App.tsx`
- `src/domain/rebirth/visualAssets.ts`
- `src/domain/rebirth/inventoryVisualAssets.ts`
- `public/game-assets/`

Suggested chunks:

1. Build the desktop renderer with `npm run build:renderer:desktop`.
2. Inspect `dist/game-assets/` and confirm referenced images exist.
3. Package with `npm run dist:win` and test the installed app, not just Vite dev.
4. Check whether missing images are path issues, ASAR packaging issues, or uncopied
   public assets.
5. Add a smoke test or script that verifies every `assetPath("game-assets/...")`
   reference has a matching file in `public/`.

Acceptance criteria:

- Installed Windows build displays logo, backgrounds, character portraits, inventory
  icons, and section art.
- Web build asset paths still work.
- Missing assets fail loudly in tests or build diagnostics.

### 13. Multi-Language Cleanup and Remove Arabic

Difficulty: 2/5

STATUS (2026-06-11): Done. `src/locales/ar.json` deleted (i18n registration and
the language switcher already only listed en/ja), all four language docs updated
to English/Japanese only, build and tests pass.

Goal: Keep supported languages maintainable and remove Arabic support for now.

Known context:

- Translation files exist under `src/locales/`.
- `src/locales/ar.json` exists and should be removed.
- Docs still mention three-language support.

Relevant files:

- `src/i18n.ts`
- `src/i18nUtils.ts`
- `src/components/LanguageSwitcher.tsx`
- `src/locales/en.json`
- `src/locales/ja.json`

Suggested chunks:

1. Remove Arabic from i18n registration and language switcher choices.
2. Delete `src/locales/ar.json` if no imports remain.
3. Update language docs to English/Japanese only.
4. Run build/tests to catch stale imports.

Acceptance criteria:

- Arabic is no longer selectable.
- English and Japanese still work.
- No missing translation import errors.

### 14. Delete Materia Loadout Profiles

Difficulty: 1/5

STATUS (2026-06-11): Done. Each profile row in `MateriaLoadoutsPanel` has a
delete icon with a confirmation dialog. Deleting the active profile selects the
next available profile (or clears the editor state), and the existing
auto-persist effect makes the deletion stick across reloads. en/ja translation
keys added.

Goal: Let users delete saved materia loadout profiles.

Known context:

- Profiles are listed in `MateriaLoadoutsPanel`, but there is no visible delete
  action in the profile list.
- Profile persistence already rewrites the whole profile array, so deletion is just
  a filtered save plus UI state cleanup.

Relevant files:

- `src/components/MateriaLoadoutsPanel.tsx`
- `src/adapters/materiaLoadoutStore.ts`
- `src/locales/en.json`
- `src/locales/ja.json`

Suggested chunks:

1. Add a trash/delete icon button beside each saved profile.
2. Confirm deletion before removing the profile.
3. If the active profile is deleted, select the next available profile or clear the
   editor state.
4. Add translation keys and a small component test if practical.

Acceptance criteria:

- User can delete one saved loadout.
- The deleted loadout stays deleted after reload.
- Deleting the active profile does not crash the panel.

## Tickets From The 2026-08-11 Feedback Round

### 15. Loadouts Must Transfer Accessory, Armor, and Weapon

Difficulty: 4/5

STATUS: IMPLEMENTED FOR 1.4, NOT YET TRIED IN THE GAME. Do not call it done before the
checks below have been made on a real save.

Goal: a saved loadout carries the whole build (accessory, armor, weapon) the way it
already carried summon and materia, also into another save.

How it works now:

- Equipment fields and materia slots hold save-local row numbers. The same number exists
  in every save and can be another item there, so recipes also store the item type
  (`*Index`, `materiaIndex`), and applying only trusts a row whose type matches.
- Loadouts from 1.3.0 and older know only the row number of gear. They are reported
  (`needs-recapture`) and never guessed.
- `planGearAssignments` counts what everybody wears, so a stack is never worn more often
  than it is owned. Weapons stay with their character; weapon and armor are never taken off.
- Gear that one other character wears can be swapped when the user asks for it.
- The review shows a trial run on a copy: every change for every character.

Acceptance criteria:

- [x] A profile captured in save A equips the same *items* in save B, or reports a clear
  conflict when there is no copy.
- [x] Summon behavior is unchanged, and its owner mark stays right (1.3.0 wiped it).
- [x] Applying to several characters cannot duplicate a single item.
- [x] Old stored profiles never write a stale row number.
- [ ] In-game check: transferred accessory, armor and weapon survive loading and a new
  save made by the game.
- [ ] In-game check: swapping the equipped weapon leaves its level, cores and skills alone.
- [ ] In-game check: swapped armor, accessory and summon behave normally.

### 16. Equipment Capacity Lookup Passes Instance IDs Where Type Indices Are Expected

Difficulty: 2/5

STATUS: DONE. Capacity is looked up by item type for the gear a character will really wear.

Acceptance criteria:

- [x] Overflow is detected for a recipe captured from a real save.
- [x] Materia beyond the known number of slots is never written, whatever is chosen, and
  nothing already there is touched unless the gear changes.
- [x] The "number of slots not certain" warning appears only for unmapped gear and for
  weapons below level 9.
- [x] A test fails if instance and type ids are confused again.

### 17. Show Real Materia Slot Capacity Instead of a Flat 8 Slots

Difficulty: 2/5

STATUS: DONE FOR ARMOR; WEAPONS NEED NUMBERS FROM THE GAME.

Background: the game shows only the slots the gear has. Materia in a slot beyond them is
equipped but invisible, and can only be taken out with an editor.

Acceptance criteria:

- [x] Slots the equipped gear does not have are hidden (Characters) or inactive (loadouts).
- [x] Stranded materia is reported, stays visible until it is taken out, and can be freed
  with one click.
- [x] Changing armor through a loadout frees what no longer fits, and the review names it.
- Seen in the game on 2026-12-24: weapons at weapon level 7 and 8 show 6 slots; the Buster Sword
  shows 5 at level 7 and 6 at level 9.
- [ ] Weapon slots per weapon level. The table describes level 9; the numbers for lower
  levels, and for Warmage's Armband, Shinra Bangle Mk. II and
  Masamune, have to be read in the game.

### 18. Affinity: Surface the Existing Score, Then Investigate Event Flags

Difficulty: 3/5 — Open. "Affinity Score" at character offset `0xa8` is already editable in Party → Status; surface it more clearly before considering risky event-flag replays.

### 19. Explain Why Derived Stats Are Read-Only

Difficulty: 1/5 — Open. Add an inline section note explaining that the game recalculates derived stats (and max HP/MP) on load instead of relying on hover/focus hints.

### 20. Per-Field "Revert to Original" Control

Difficulty: 2/5 — Open. `originalBytes` is already retained at load; add per-field / section revert affordances that respect write hooks.

### 21. Scene-Actor Reset for Expedition, Chocobo, and Protorelic Intel

Difficulty: 5/5 — Open. Requires phase-capture reverse engineering like Gilgamesh Island before re-enabling those excluded World Intel reset categories.

## In-Game Checks

Done on 2026-12-24 with saves made by 1.4.0 and 1.4.1, in the game without mods. After each
check the game saved, and that file was compared with the editor's:

- Repair of saves that 1.3.0 damaged: owners are right in the materia menu, a summon can be moved
  and taken off, and a repaired Ifrit was summoned in a fight. (The summon gauge only appears after
  an enemy is staggered.)
- Loadout with swap, party change in both directions, and Bulk Add of weapons and materia.
- Gilgamesh: "Re-fight" was won with its reward. "Redo Full Gauntlet": all three summon pairs were
  beaten and the gate opened. Party Level was unchanged and each boss count went up by one.
- Presets: World Intel, Chocobo Stops and Challenges match the Play Log. It counts Gus's Party and the
  UPA Challenge by a second flag in the quest data (`challengeQuestFlag`), and Classified hunts only
  once their entry is unlocked. Queen's Blood: an open rival disappeared from the map.

Still to do. These are tested on save bytes only. Make a backup, change one thing at a time,
load, play a little, save in the game, and compare with Save Diff.

1. Active Party: a story part where the group is split keeps the saved preset; a guest who
   leaves the party gets the old status back.
2. Loadouts: armor with fewer slots (tickets 15 and 17).
3. A weapon added into a row that held another weapon starts without ability and skills.
4. Changing a materia type keeps AP within the new type's table.
5. Presets: piano top rank at a piano, and a talk with a beaten Queen's Blood player.
6. Queen's Blood card 013 is Crystalline Crab.

## Rules Learned From Real Saves (2026-12-22)

Checked on 31 saves the game wrote. `equipmentChecks.ts` turns them into the check before
saving, and tests hold them:

- Worn materia and summons carry their wearer's id at data row +0x11; unworn ones 0x10.
- Every materia sits in one slot. Unused rows are byte-identical (materia level 1, not 0).
- The item table has 2,048 rows and the materia table 1,024.
- The Queen's Blood counter equals the number of defeat flags.
- Outfits, chips, folios, chocobo gear and cards never have a quantity above 1.
- Status 0x02 in the party array means that the story has split the group.

## Shared Save-Research Workflow

Use this workflow for any feature that edits unknown save data:

1. Capture a before save and an after save where exactly one in-game action changed.
2. Keep every probe output and every game-resaved output under distinct filenames.
3. Diff the saves with the existing scripts and the in-app Save Diff panel.
4. Classify changes as known schema fields, volatile runtime state, counters,
   bitflags, reward records, actor state, or unknown.
5. Implement the smallest write that explains the observed in-game behavior.
6. Verify in game, then save again and diff the game-resaved file.
7. Only promote fields to normal UI after at least one successful game-resaved test.

## Useful Commands

```powershell
npm run lint
npm test
npm run build
npm run dev
npm run dev:electron
```

## Handoff Notes for Another LLM

- Treat save-editing features as capture-driven reverse engineering, not offset
  guessing. Keep the smallest verified write surface and prove it in game.
- Do not reintroduce the legacy `0x44700` party triplet as a fix.
- Do not expose unverified Gilgamesh phase targets; only targets listed in
  `GILGAMESH_VERIFIED_TARGETS` are user-facing.
- Prefer domain-level functions under `src/domain/rebirth/` for save semantics, then
  call them from panels.
- Keep dangerous or unverified writes in the Experimental section until tested in
  game.
- Back up saves before any unknown write. The app should make this obvious to users.

## Context I Could Not Recover From This Session

I do not have access to earlier chat history beyond the files in this repo and the
notes currently in this README. If more context exists, add it here:

- Which screens are currently the worst performance offenders?
- Which bosses, besides Gilgamesh, should be prioritized first?
- What exact chocograss reward state is missing: item reward, quest flag, trophy,
  dialogue, or collection counter?
- Should Convex cloud sync be required, or is another backend acceptable?
