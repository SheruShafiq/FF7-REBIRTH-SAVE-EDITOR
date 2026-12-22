# FF7 Rebirth Save Editor

A save editor for **Final Fantasy VII Rebirth** (Steam / PC). Edit your party, materia, weapons, inventory, and completion flags in a menu styled after the game's own, with a diff view and automatic backups so you can see and undo what changed.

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

The desktop app checks GitHub Releases for new versions. When a new version is out, it offers to download it and then restart to install.

### Web version

Open the web version in a modern browser, then load your save by clicking **Select Save File** or dragging a `.sav` file onto the page. Most features work the same as in the desktop app. The desktop app adds automatic `.bak` backups, atomic saving, and its own updater.

When a new web version is available, the page shows an update prompt. If it still shows an old version, press **Ctrl+Shift+R**.

### Languages

The app is available in **English** and **Japanese**. Switch languages from the language selector.

## Where your saves are

On Steam PC, save files are typically at:

```
Documents\My Games\FINAL FANTASY VII REBIRTH\Steam\<steam id>\ff7rebirthNNN.sav
```

Your Steam ID folder name is a long number. Check that the path matches your machine before you edit, because it can vary.

Save files must be named `ff7rebirthNNN.sav`, where `NNN` is a number (for example, `ff7rebirth001.sav`). The editor rejects files with other names, and also rejects files that are truncated, too large, or not Rebirth saves.

## Backups and safety

**Back up your saves first.** Copy the whole `Steam\<steam id>` folder somewhere safe before you start, and keep the copy until you have confirmed the edited save loads in game.

The editor includes these safety features:

- **Automatic backups (desktop)**: the first time you save over a file in a session, the editor copies the original to a timestamped `.bak` file next to it, such as `ff7rebirth001.sav.20261013-142501.bak`. The newest 5 backups per save are kept. To restore one, rename it back to `ff7rebirthNNN.sav`.
- **Backup button**: writes a timestamped copy of the file *as you opened it*, not your edited version.
- **Save As**: write your edits to a new file and leave the original untouched.
- **Atomic saving (desktop)**: the file is written to a temporary file first and then swapped in, so an interrupted save can't leave a half-written file.
- **All-or-nothing edits**: multi-step changes (presets, bulk add, party changes, loadouts, section import, Gilgamesh, Enemy Intel) either apply completely or not at all.
- **Unsaved changes**: opening another file or ejecting the save asks before discarding your edits. If a page crashes, a **Download current save** button lets you keep your work.
- **Value limits**: numbers are capped at the field's maximum instead of wrapping around.
- **Pre-save check**: before saving, the editor checks for problems such as equipment pointing at items that don't exist. Deleting gear that a character has equipped is blocked.
- **Diff before export**: Save Diff shows exactly which fields and flags changed against a snapshot.
- **Confirmations**: guarded presets, resets, and bulk changes show the exact changes in a preview and ask you to confirm. Risky inventory changes get a warning.
- **Experimental labels**: unverified features are marked in the UI and grouped separately.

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
npm run lint           # run ESLint
npx tsc -b             # type-check the project
npm run build:web      # production build of the web version
npm run dist:win       # build the Windows NSIS installer (output in release/)
```

### Repository layout

| Path | What is in it |
| --- | --- |
| `src/core/` | Save file parsing and byte helpers, asset path helpers |
| `src/domain/rebirth/` | Save semantics: field templates, writers, presets, party and Gilgamesh logic |
| `src/pages/` | Route-level pages (Home, Load, Party, Operations, Experimental, and so on) |
| `src/components/` | Reusable UI panels and dialogs |
| `src/app/routes.ts` | App navigation: every route, its group, and its badge |
| `src/locales/` | English (`en.json`) and Japanese (`ja.json`) strings |
| `electron/` | Electron main and preload code for the desktop app and its updater |
| `scripts/` | Build and asset scripts (`buildDesktop.mjs`, asset generators) |
| `tools/research/` | Save-research scripts and probes used to map save offsets |
| `tests/` | End-to-end and Electron tests |
| `docs/` | Project docs: the roadmap (`BACKLOG.md`), feature ideas (`IDEAS.md`), release notes (`releases/`), and the Nexus Mods description (`nexus-description.bbcode`) |

### Save data rules

- **Never commit save captures.** `saves/` and `output/` are gitignored and hold personal save files. Keep them out of commits and pull requests.
- Read [`AGENTS.md`](AGENTS.md) before changing any save-editing logic. It covers how new save fields must be verified before they are exposed in the UI.
- See [`docs/BACKLOG.md`](docs/BACKLOG.md) for the roadmap, the verified and experimental feature status, and open tickets.

## Disclaimer

This is an **unofficial fan project**. It is not affiliated with, endorsed by, or sponsored by Square Enix. FINAL FANTASY is a trademark of Square Enix. All game names, characters, and assets belong to their respective owners.

This software modifies save files and comes with no warranty. **Use it at your own risk.** Keep backups of every save you care about.
