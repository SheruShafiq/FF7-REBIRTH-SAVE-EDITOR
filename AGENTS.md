## Save Editing Notes

- Treat unknown save data as hypotheses until backed by controlled before/after
  captures and at least one in-game load/resave probe.
- Prefer small domain-level writers that update verified structures only. Avoid
  broad pattern scans or copying whole state blocks from another player's save.
- Do not trust cache-like or display-only structures just because they change in
  diffs; verify what the game actually reloads and preserves.
- Keep unverified or partially verified writes in experimental UI, with clear
  preview/backup behavior, until they survive load, gameplay, and resave checks.
- Preserve user-specific inventory, rewards, settings, and counters unless the
  capture evidence proves they are part of the requested feature.
- When fixture saves may be replaced by the user, fingerprint or skip fixture
  tests cleanly instead of failing with misleading offset assertions.
