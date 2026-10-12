# Feature ideas

New ideas that build on what the editor already does. Each one notes what it reuses
so it's clear how much is new work. Roughly ordered by value for effort.

## 1. Save vault (desktop)
Watch the Steam save folder and keep a rolling, timestamped history of every
`ff7rebirthNNN.sav` the game writes (e.g. last 20 per slot, plus one pinned per day).
Restoring is one click, with a diff against the current file.
- Reuses: atomic writes and the `.bak` rotation in `electron/main.ts`, Save Diff.
- Why: the most common support request for save editors is "I broke my save",
  and most people never take backups themselves.

## 2. Save doctor
A "health check" page that scans a save for things that can softlock or confuse
the game. Examples: equipment pointing at deleted items, materia equipped twice,
quantities beyond the in-game cap, and flags known to be unsafe (the
Expedition/Chocobo/Protorelic resets already flagged in the code). It offers
one-click fixes, each with a preview.
- Reuses: `inventorySafety.ts` (already extended to equip references), the
  guarded preset confirm/preview flow.

## 3. Shareable build codes
Encode a materia loadout (or a whole party build) as a short code or QR image
that someone can paste into their own save. The existing apply review shows what
they own, what's missing, and what conflicts.
- Reuses: loadout profiles, JSON/CSV import/export, the apply-review dialog and
  the new `gearConflicts` check, `public/qrcode.png` style assets.

## 4. "What changed" story between two saves
Turn a byte diff into readable events: "Reached chapter 9", "Cloud learned
Infinity's End", "+3 materia mastered", "Queen's Blood: beat Regina". This is
useful for checking an edit before loading it, and fun for comparing
before/after a play session.
- Reuses: `diffAgainstBuffer`, schema/field names, dashboard definitions.

## 5. Completion planner
Turn the Completion Dashboard into a to-do list: missing World Intel, Queen's
Blood opponents, piano pieces, combat simulator records and Enemy Intel entries,
grouped by region and chapter, with a checklist export (Markdown/CSV).
- Reuses: completion/challenge/enemy-intel readers already in `RebirthSaveEditor`.

## 6. Steam Deck / Linux build
The app is already gamepad-first and even uses Deck UI sounds. Ship an AppImage
(or Flatpak) target and a "couch mode" with larger hit targets so Deck users can
edit saves without a mouse.
- Reuses: electron-builder (add `linux` targets), InputProvider gamepad support.

## 7. Challenge-run presets
Opt-in presets for self-imposed runs, e.g. "Hard-mode fresh start" (strip
materia/gear back to basics, low gil), a "No summons" lock, or a "Random party"
generator. All are previewed and fully reversible from a snapshot.
- Reuses: guarded presets, party formation writer, bulk inventory, snapshots.

## 8. Undo / redo history
A session timeline of every edit (Ctrl+Z / Ctrl+Y and a list view) instead of
only manual snapshots.
- Reuses: the new transactional write path in `RebirthSaveEditor` (each
  transaction can record its before/after bytes for the touched ranges).

## 9. Declarative "save patches"
A small JSON format describing a set of field/flag writes plus a fingerprint of
the save structures it was verified against. Research findings from
`tools/research/` could ship as patches, and the community could share fixes
(e.g. a chocograss reward repair) without new app releases. Patches that don't
match the fingerprint are refused.
- Reuses: template field paths, bitflag writers, section import masks.

## 10. Stats page
Charts for playtime, materia AP progress, weapon levels, party usage and
completion percentage over time (combined with the save vault, this becomes a
history of the playthrough).
