# FF7 Rebirth Save Editor

A save editor for **Final Fantasy VII Rebirth** (Steam and Epic Games Store, PC). Edit your party, materia, weapons, inventory, and completion flags in a menu styled after the game's own, with a view of everything you changed and automatic backups you can restore.

Available as a **Windows desktop app** and as a **web version** that runs in your browser.

> **Back up your saves first.** Save editing can break a save. Before you edit anything, copy your `ff7rebirthNNN.sav` files to a folder outside the game directory. See [Backups and safety](#backups-and-safety).

## Features

**Getting around**
- **Overview**: after you load a save, the Overview page shows playtime, gil, and your party, with every tool as a card.
- **Main menu**: the menu column on the left is always visible, so you can jump between sections from anywhere. On small screens, open it with the ☰ button.
- **Command palette** (Ctrl+K) and **Global Search** across all sections and fields.
- **Keyboard and controller**: arrow keys or the D-pad move the cursor, and Esc or B goes back.

**Party and characters**
- **Active Party**: choose who loads into your party, who leads, and the reserve order. Guests such as Zack and Sephiroth, custom leaders, and short parties are supported.
- **Characters & Gear**: per-character levels, stats, equipment, and ability flags.
- **Materia**: materia inventory, AP, levels, summon levels, and ownership.
- **Materia Loadouts**: capture, edit, preview, and apply builds, with a conflict review before anything is written. Profiles can be imported and exported as JSON or CSV.
- **Weapons**: weapon inventory slots, ownership, and weapon levels.

**Inventory**
- **Inventory**: owned items, outfit items, and quantities.
- **Inventory Manager**: add or delete a single item, materia, or weapon.
- **Bulk Inventory**: fill a whole category at once, with an optional duplicate count.
- **Item Transmuter**: transmuter chips and crafting unlocks.

**Completion and world**
- **Completion Dashboard**: a summary of mapped World Intel, Queen's Blood, piano, challenges, and Enemy Intel.
- **Enemy Intel**: unlock and assess enemy records, and edit combat-note flags.
- **Challenges**: combat simulator records and completion flags.
- **Mini-Games**: piano progress and reward flags.
- **Events & World**: raw story and world flags, including World Intel and Queen's Blood.
- **General**: gil, playtime, menu settings, outfits, chapters, and broad save flags.

**Operations**
- **Presets / Quick Apply**: safe presets apply immediately. Guarded presets ask for confirmation first.
- **Save Diff / Snapshot**: compare your current edits against a snapshot before you save. By default the snapshot is the file as you opened it.
- **Import from Another Save**: copy selected sections from a second save file. Only the flags that belong to the chosen sections are copied.

**Experimental (use with care)**
- **Gilgamesh Rebattle**: replay Gilgamesh Island. Two actions are verified in game: *Redo Full Gauntlet* and *Re-fight Gilgamesh*. Other phases are not exposed. The editor detects the current phase, shows how many bytes will change, and asks you to confirm. It warns you if the phase can't be detected.
- **Reset Operations (Experimental)**: Queen's Blood reset and per-region World Intel resets, including Excavation Intel resets. These clear progress flags so you can replay content. Some of them are not verified in game yet. Expedition, Chocobo, and Protorelic intel resets are intentionally disabled, because clearing their flags alone can softlock the game.
- **Labs / Experimental**: Gilgamesh tools, diagnostics, and unverified candidate fields.

Experimental features are labeled in the UI. Treat them as unverified and back up first.

**Not supported yet**: changing max HP and MP, unlearning weapon abilities, and repairing Chocograss rewards. Bulk-adding Treasure Trove trophies is blocked.

## Download and use

### Windows desktop app (recommended)

1. Go to the [Releases page](https://github.com/SheruShafiq/FF7-REBIRTH-SAVE-EDITOR/releases).
2. Download the latest `FF7-Rebirth-Save-Editor-<version>-x64-Setup.exe`.
3. Run the installer. You can choose the install folder. It adds desktop and Start menu shortcuts.

The installer is not signed, so Windows SmartScreen may show "Windows protected your PC" the first time. Choose **More info**, then **Run anyway**. Each release lists the SHA-256 of its installer, and [`SECURITY.md`](SECURITY.md) explains how to check where it was built.

The start screen lists the saves it finds on your PC, newest first. You can also drop a save anywhere on the window.

The desktop app checks GitHub Releases for new versions. When a new version is out, it offers to download it and then restart to install. If you have unsaved changes, it asks what to do with them first.

### Web version

Open the web version in a modern browser, then load your save by clicking **Select Save File** or dropping a `.sav` file anywhere on the page. Saving downloads the edited file; copy it back to your save folder yourself. The desktop app saves in place and adds automatic backups, the list of saves on your PC, and its own updater.

When a new web version is available, the page shows an update prompt. If it still shows an old version, press **Ctrl+Shift+R**.

### Languages

The menus and messages are available in **English**, **Japanese** and **Spanish**. Names of items, enemies and save fields are in English in all of them. Switch languages from the language selector.

## Where your saves are

Save files are typically at:

```
Steam:       Documents\My Games\FINAL FANTASY VII REBIRTH\Steam\<steam id>\ff7rebirthNNN.sav
Epic Games:  Documents\My Games\FINAL FANTASY VII REBIRTH\EOS\<account id>\ff7rebirthNNN.sav
```

The folder name in `<...>` is long. Check that the path matches your machine before you edit, because it can vary.

Save files must be named `ff7rebirthNNN.sav`, where `NNN` is a number (for example, `ff7rebirth001.sav`). The editor rejects files with other names, and also rejects files that are truncated, too large, or not Rebirth saves.

## Backups and safety

**Back up your saves first.** Copy the whole `Steam\<steam id>` folder somewhere safe before you start, and keep the copy until you have confirmed the edited save loads in game.

The editor includes these safety features:

- **Automatic backups (desktop)**: every time the editor replaces a save with different contents, it first copies the old one to a `.bak` file next to it, such as `ff7rebirth001.sav.2026-12-22_18-30-05.bak` (your PC's time). Backups that contain a version saved by the editor itself end in `.edited.bak`. The oldest backup of a slot is always kept, together with the newest 10 others and the newest 5 edited ones.
- **Restore Backup (desktop)**: the clock button in the top bar, or next to a save on the start screen, lists the backups with date, playtime and Gil and puts one back. The current file is backed up first.
- **The game saved in the meantime (desktop)**: if the file on disk changed since you opened it, the editor writes nothing and asks: save to another slot, open the newer file, or replace it after a backup.
- **Backup button**: writes a timestamped copy of the file *as you opened it*, not your edited version.
- **Save As**: write your edits to a new file and leave the original untouched.
- **Atomic saving (desktop)**: the file is written to a temporary file first and then swapped in, so an interrupted save can't leave a half-written file.
- **All-or-nothing edits**: multi-step changes (presets, bulk add, party changes, loadouts, section import, Gilgamesh, Enemy Intel) either apply completely or not at all.
- **Unsaved changes**: opening another file or ejecting the save asks before discarding your edits. The desktop app also asks when you close it, sign out of Windows, or install an update. If a page crashes, a **Download current save** button lets you keep your work.
- **Value limits**: numbers are capped at the field's maximum instead of wrapping around.
- **Pre-save check**: before saving, the editor checks for problems such as equipment pointing at items that don't exist. Deleting gear that a character has equipped is blocked.
- **Diff before export**: Save Diff shows exactly which fields and flags changed against a snapshot.
- **Confirmations**: guarded presets, resets, and bulk changes show the exact changes in a preview and ask you to confirm. Risky inventory changes get a warning.
- **Experimental labels**: unverified features are marked in the UI and grouped separately.

**Steam Cloud**: close the game before you save here. If Steam then reports a conflict between your PC and the cloud, choose the files on your PC, or your edits are replaced by the cloud version.

**The log (desktop)**: Help > Open Log Folder shows a small text log for bug reports. It contains no save data, and your Windows user name and Steam ID are left out.

Even with these safeguards, edited saves can behave unexpectedly in game. Load an edited save and check it before you rely on it.

## Development

### Prerequisites

- **Node.js 24** (CI uses Node 24)
- npm (comes with Node)
- Windows is the target platform for the desktop installer (`dist:win`); building it elsewhere is untested

### Setup and commands

```bash
npm ci                 # install dependencies (use the lockfile)
npm run dev            # run the web version in Vite (dev server)
npm run dev:electron   # run the desktop app in development
npm test               # run the Vitest test suite
npm run test:e2e       # test the website in a browser (once: npx playwright install chromium)
npm run test:electron  # test the real desktop app
npm run lint           # run ESLint
npx tsc -b             # type-check the project
npm run build:web      # production build of the web version
npm run dist:win       # build the Windows NSIS installer (output in release/)
npm run smoke:packaged # start the packaged app once
```

CI runs all of these except the last two on every push and pull request. After adding a package that the app itself uses, run `npm run generate:notices`.

To release: raise the version in `package.json`, add a section for it to `CHANGELOG.md`, and run the **Desktop Release** workflow on `main`. It becomes public only in the last step, so a failed run can be started again.

### Repository layout

| Path | What is in it |
| --- | --- |
| `src/core/` | Save file parsing and byte helpers, asset path helpers |
| `src/domain/rebirth/` | Save semantics: field templates, writers, presets, party and Gilgamesh logic |
| `src/pages/` | Route-level pages (Home, Load, Party, Operations, Experimental, and so on) |
| `src/components/` | Reusable UI panels and dialogs |
| `src/app/routes.ts` | App navigation: every route, its group, and its badge |
| `src/locales/` | English (`en.json`), Japanese (`ja.json`) and Spanish (`es.json`) strings |
| `electron/` | The desktop app: window, menu, updater (`main.ts`), and everything that touches save files (`saveStore.ts`) |
| `scripts/` | Build and asset scripts (`buildDesktop.mjs`, asset generators) |
| `tools/research/` | Save-research scripts and probes used to map save offsets |
| `tools/asset-import/` | Report of the last texture import |
| `tests/` | End-to-end and Electron tests |
| `docs/` | Project docs: the roadmap (`BACKLOG.md`), feature ideas (`IDEAS.md`), descriptions of the private test saves (`SAVE_CAPTURES.md`), older release notes (`releases/`), and the Nexus Mods description (`nexus-description.bbcode`) |

### Save data rules

- **Never commit save captures.** `saves/` and `output/` are gitignored and hold personal save files. Keep them out of commits and pull requests.
- Read [`AGENTS.md`](AGENTS.md) before changing any save-editing logic. It covers how new save fields must be verified before they are exposed in the UI.
- See [`docs/BACKLOG.md`](docs/BACKLOG.md) for the roadmap, the verified and experimental feature status, and open tickets.

## Credits

The save format comes largely from [game-tools-collection](https://github.com/RyudoSynbios/game-tools-collection) by RyudoSynbios (MIT licence). The licences of all code this app is built on are in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Found a security problem? See [`SECURITY.md`](SECURITY.md).

## Disclaimer

This is an **unofficial fan project**. It is not affiliated with, endorsed by, or sponsored by Square Enix. It is not affiliated with Valve or Epic Games either. FINAL FANTASY is a trademark of Square Enix. All game names, characters, and assets belong to their respective owners.

This software modifies save files and comes with no warranty. **Use it at your own risk.** Keep backups of every save you care about.
