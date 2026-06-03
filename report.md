# Party Editor Investigation Notes

Last updated: 2026-06-03 Europe/Berlin

## Current Status

The Active Party editor is still not reliable in normal-mode saves. The latest probe,
`output/party-editor-world-current-repair-from-006.sav`, still loaded in-game as a
two-member party:

- Slot 1: Cloud
- Slot 2: Aerith
- Slot 3: Empty

This means the current known writes are still not reaching the game's final authority
for the active party in this save state.

## Key Evidence

Known evidence pair:

- `saves/ff7rebirth006.sav`: editor-generated output before game load.
- `saves/ff7rebirth005.sav`: same save after the game loaded it and saved it back.

Important observed values in `006` before the game rewrote it:

- Slot map at `0x122ef8`: Cloud / Red XIII / Barret.
- Preset/context blocks at `0xe0000`, `0xe05c0`, `0xe0b80`: Cloud / Sephiroth / Zack.
- Scene rows at `0x8512c5` and `0x851885`: Cloud / Yuffie / Tifa.

Important observed values in `005` after the game rewrote it:

- Slot map at `0x122ef8`: Cloud / Aerith / Empty.
- Preset/context blocks stayed Cloud / Sephiroth / Zack.
- Scene rows stayed Cloud / Yuffie / Tifa.

Inference: the game is not simply trusting the slot map, the three known preset
contexts, or the `0x8512c5` / `0x851885` scene rows. It likely rebuilds active party
from another structured source or from a combination of selected preset, party size,
story availability, and actor/runtime state.

## Attempts That Failed

These probes did not fix the party:

- `output/party-editor-preset2-repair-from-006.sav`
  - Wrote slot map and Preset 2 to Cloud / Red XIII / Barret.
  - Still collapsed in-game to Cloud / Aerith / Empty.
- `output/party-editor-preset2-scene-repair-from-006.sav`
  - Wrote slot map, Preset 2, and scene rows `0x8512c5` / `0x851885`.
  - Still collapsed in-game to Cloud / Aerith / Empty.
- `output/party-editor-world-current-repair-from-006.sav`
  - Wrote slot map, Preset 2, scene rows, and seven candidate world/current rows.
  - Still collapsed in-game to Cloud / Aerith / Empty.

Do not promote the seven world/current rows into `partyFormation.ts` unless a later
test proves they matter:

- `0x830d67`
- `0x830da7`
- `0x830e47`
- `0x8314c7`
- `0x8319e7`
- `0x832147`
- `0x8321a7`

## Current Code State

Current party writer behavior in `src/domain/rebirth/partyFormation.ts`:

- Writes the slot map at `0x122ef8`.
- Treats `0xe0000`, `0xe05c0`, and `0xe0b80` as Preset 1 / Preset 2 / Preset 3.
- Preserves unrelated presets.
- If no preset matches the slot-map party, writes the selected/default Preset 2
  (`context-1`) as fallback.
- Guard-writes scene rows `0x8512c5` and `0x851885` only when they match the parsed
  active member set.

This is safer than clobbering all presets, but still insufficient.

## Next Investigation

The next useful test is not another simple party triplet patch. Search for a more
structured or non-contiguous authority source:

- Find selected preset index / active party preset byte by toggling party preset 1/2/3
  in-game only, saving after each toggle, and comparing.
- Find party-size or member-count fields by comparing trio vs duo vs solo-like game
  outputs.
- Search around `0x830xxx` for records, not just contiguous 3-byte character rows.
  The final source may contain character IDs plus actor IDs, availability flags,
  row counts, or per-slot enabled flags.
- Compare a clean in-game Cloud / Red XIII / Barret save against the failed editor
  output if one can be produced naturally.
- Keep each probe's game-resaved output under a distinct save number so byte diffs
  can be tied to the exact probe.

## Future Feature Note

Intentional short-party editing would be a good feature later: solo Cloud, solo Tifa,
duo runs, etc. Do not expose this until the authoritative party structures are known,
or users will not be able to tell the difference between intentional short party and
broken party writes.
