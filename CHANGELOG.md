# Changelog

What changed for players, newest version first. The section of a version is also the text of its release on GitHub.

## Unreleased

- **Spanish.** The menus and messages are now also available in Spanish (Español). Pick it in the language selector, or it is used automatically when your browser is set to Spanish.
## 1.4.1 — Presets the Play Log agrees with

Checked in the game itself: the World Intel, Chocobo Stop and challenge presets, the summon repair and both Gilgamesh modes.

- **"All Challenges" now counts completely in the Play Log.** Five fights of Gus's Party and the UPA Challenge were missing, so Beast Battleground stopped at 6/11 and the Musclehead Colosseum at 32/33. If you used the preset in 1.4.0, apply it once more.
- **The World Intel presets leave out Classified hunts you have not unlocked yet.** Completing them early did not count, and could cost you their reward.

## 1.4.0 — Your progress comes first

If you use the Windows app, please update: this version fixes problems that could cost you a save.

### Fixed: problems that could lose progress

- **Save now always writes to the save you see on screen.** Before, after opening one save, ejecting it and dropping another one on the window, Save could overwrite the first file.
- **Progress the game made in the meantime is no longer overwritten.** If the game (or cloud sync) changed the file after you opened it, the editor writes nothing and asks you: save to another slot, open the newer file, or replace it after a backup.
- **Every version that gets replaced is backed up**, not only the first one of a session. The very first backup of a slot is never deleted.
- **Ctrl+S includes the number you are still typing.** It used to say "Saved" and leave that number out.
- **Loadouts no longer damage summon materia.** Version 1.3.0 marked worn summons as worn by nobody each time you applied a loadout. The editor finds saves with this damage and offers to repair them.
- Closing the Windows app, signing out of Windows or installing an update with unsaved changes now asks first. Closing used to do nothing at all.
- An edit made while the file is still being written stays marked as unsaved.

### New in the Windows app

- **The start screen lists the saves on your PC**, newest first, with playtime and Gil.
- **Restore Backup** lists all backups of a save with date, playtime and Gil, and puts one back. Your current file is backed up first.
- "Later" in the update window works, and "Restart to update" waits in the top bar until you are ready.
- Clear messages when another program is using the save file, instead of a Windows error code.
- Zoom in and out from the View menu, and a window that fits on small screens.
- The app shows its own name and icon in Windows instead of "Electron".
- If the editor ever crashes, it offers to reload. Help > Open Log Folder shows a log you can add to a bug report; it contains no save data.
- Runs on a current version of its browser engine, with all security fixes.

### New everywhere

- **Drop a save anywhere in the editor** to open it, not only on the start screen.
- **Loadouts carry weapons, armor, accessories and summons**, and the review lists every change for every character before you apply it.
- Party, weapons, bulk add and presets show what they will change first. Deleting a weapon asks first.
- Dropdowns, number fields and the search window work with the keyboard and a controller. Esc cancels a number you are typing.
- Active Party tells you when a save has more than three members (party mods), before a change moves the others to the reserve.
- Item limits, stacks and equipment rules of the game are kept, so a normal edit can no longer make a save that contradicts itself.
- Better on phones and small windows, clearer text, and more complete Japanese.
- The website starts faster: English readers no longer download the Japanese font.

### Good to know

- Your language, sound setting and loadouts are kept when you update.
- Backups have easier names now, in your own time zone, such as `ff7rebirth001.sav.2026-12-22_18-30-05.bak`. Old ones still show up in Restore Backup.

## 1.3.0 — Save Safety & Rebirth UI

See [docs/releases/v1.3.0.md](docs/releases/v1.3.0.md). Older versions are on the
[Releases page](https://github.com/SheruShafiq/FF7-REBIRTH-SAVE-EDITOR/releases).
