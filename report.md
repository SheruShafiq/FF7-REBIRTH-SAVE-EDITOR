# Party Editor Investigation Notes

Last updated: 2026-06-12 Europe/Berlin

## Status: VERIFIED IN GAME (2026-06-12)

All four probe saves passed in-game verification, including combat:

- probe-a: normal mode Cloud / Red XIII / Barret — the historical failing
  target — loaded correctly on preset 1.
- probe-b: normal mode Cloud / Zack / Sephiroth — loaded AND fought.
- probe-c: hard mode Tifa / Yuffie two-member party — loaded AND fought.
- probe-d: hard mode Sephiroth-led Sephiroth / Zack / Tifa — loaded AND
  fought with Sephiroth as field leader.

The party editor writes are therefore promoted to verified. Remaining nicety:
diffing a game-resaved copy of a probe would confirm the game does not
normalize anything we write (no symptom of that was observed in play).

The 2026-06 controlled captures (`saves/ff7rebirth001-009.sav`, see README ticket 1
for what each save contains) plus the community Zack/Sephiroth saves cracked the
party model. The previous approach failed because it wrote the wrong structures;
every "preset/context active list" it relied on can go stale, and the scene rows
it chased are constant per playthrough (not party data at all).

## The Verified Model

All offsets byte-verified across 9 controlled captures + 5 community saves
(`scripts/partyModelVerify2026.mjs` — prints ALL CHECKS PASSED).

Global structures:

| Offset | Size | Meaning |
| --- | --- | --- |
| `0x10e21c` | 9 | **Per-character status array** (index = char id): `00` not in roster, `01` active party, `03` story-locked, `05` reserve. This is what the game trusts. |
| `0x122ef8` | 9 | Active slot map: char id → active slot (0xff = none). Gives slot order. |
| `0x122f08` | 9 | Reserve bench map: char id → bench slot (0xff = none). |
| `0x450c0` | u32 | Party leader id. |
| `0x10e58` | u8 | Active party preset index, 0-based. |
| `0x10e21b` | u8 | Protagonist/controlled character. Vanilla saves keep 0 (Cloud) even when Tifa/Barret lead; the community saves set 8 when Cloud is absent from the roster. |

Preset blocks (presets 1/2/3) at `0xe0000` / `0xe05c0` / `0xe0b80`:

| Offset in block | Size | Meaning |
| --- | --- | --- |
| `+0x184` | 1 | Preset leader id. |
| `+0x186` | 9 | Per-character status array — **authoritative preset content**. |
| `+0x195` | ≤15 | Active list in slot order (display/order cache; can be stale). |
| `+0x1a4` | ≤12 | Reserve list in bench order (can be stale). |

Character ids: 0 Cloud, 1 Barret, 2 Tifa, 3 Aerith, 4 Red XIII, 5 Yuffie,
6 Cait Sith, 7 Zack, 8 Sephiroth. `0x10` = empty slot in lists.

Key evidence that the status arrays are the authority:

- Save 1 plays as Cloud/Tifa/Yuffie although ctx0's *list* still contains
  Cloud/Sephiroth/Zack residue from an old probe — ctx0's *status array* says
  Cloud/Tifa/Yuffie.
- Save 4 deploys preset 2 as Cloud/Barret/Aerith although ctx1's *list* says
  Cloud/Red/Barret (more probe residue) — ctx1's *status array* says
  Cloud/Barret/Aerith.
- The community saves make Zack/Sephiroth playable purely by setting status
  `01` for them (plus slot map / leader / protagonist edits). The solo
  Sephiroth save proves party size 1 loads.

Noise classification: all remaining diff bytes between captures are explained
by playtime counters, repeated (counter, checksum) words (e.g. `0x48ff0`,
`0x1574ad8` + n×`0x2450`), and drifting world-actor float records
(`scripts/partyDiffClassify2026.mjs` shows 0 unexplained party-relevant runs).

## Current Code State

`src/domain/rebirth/partyFormation.ts` was rewritten to this model on
2026-06-12:

- Read: global status array + slot maps + leader + preset index; preset
  content from each block's status array (ordered by its list when coherent).
- Write: global status (members→01, displaced members→05, locked/absent
  untouched unless requested), both slot maps, leader u32, and a full sync of
  the ACTIVE preset block (primary/status/lists). Protagonist byte is only
  rewritten when the current protagonist left the roster (community-save
  pattern). Other presets untouched. Scene rows and the old pattern-scanning
  writer were removed entirely.
- `src/domain/rebirth/partyFormation.test.ts` replays saves 1→2, 2→3, 5→6,
  6→7, 7→8 through the writer and asserts byte-exact equality with the
  game-written target saves for status/slot-map/leader/preset-context.

## Probe Saves (verification artifacts)

`output/party-probes/` (built by `scripts/buildPartyProbes2026.entry.ts`)
contains the four probe saves listed in the status section. All passed
in-game on 2026-06-12.

## Known Open Questions

- Whether the game ever normalizes the written structures on resave (no
  in-play symptom; a game-resaved probe diff would close this).
- What the `03` (story-locked) status does if forced to `01` in sections that
  script characters out entirely (guests worked in the probed sections).
- Whether the game recomputes the reserve bench order on load (cosmetic only).
- The `0x10e226` flag seen set in one community save ("Sephiroth With Party")
  — unknown, not needed so far.

## Rejected/Historical Leads (do not rediscover)

- `0x44700` uint32 triplet: no in-game effect (legacy false lead).
- Scene rows `0x8512c5` / `0x851885`: constant per playthrough; not party data.
- Preset *lists* at ctx+`0x195` as authority: stale-prone display caches.
- The seven `0x830xxx` "world/current rows" from the old probes: never proven.
