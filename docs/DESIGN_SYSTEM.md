# UI design system

The editor's look is inspired by the FF7 Rebirth menus: a dark navy glass UI,
the game's selection blue, cyan values, gold section labels and a left-hand
menu column. These rules keep every page consistent.

## Tokens (`src/components/ui/tokens.css`)
Use tokens, never literal values:
- Surfaces: `--surface-1` (panels), `--surface-2` (inputs, buttons), `--surface-3`,
  `--surface-solid` (dialogs, menus), `--surface-sunken` (wells, tracks).
- Lines: `--line-1` (default borders), `--line-2`, `--line-3` (emphasis).
- Text: `--text-1` (primary), `--text-2` (secondary), `--text-3` (hints, meta).
- Accents: `--accent` (selection blue), `--value` (editable values),
  `--gold` (section titles), `--success`, `--warning`, `--danger`, `--info`,
  `--labs`, each with a `*-soft` background.
- Spacing: `--sp-1`…`--sp-8` (4px grid). Type: `--fs-xs`…`--fs-2xl`.
- Radii: `--radius-sm`, `--radius`, `--radius-lg`, `--radius-pill`.

## Page anatomy
```tsx
<div className="rb-page">                       // max-width container
  <PageHeader title badges description meta actions />
  <Toolbar end={...}><SearchField/>…</Toolbar>   // optional
  <Panel title="…" aside="12 / 30" actions={…}>  // content cards
    <div className="rb-rows">…rows…</div>
  </Panel>
</div>
```
- One `PageHeader` per page. Status goes in `badges`, counts in `meta`,
  page-level buttons in `actions`.
- `Panel` is the only card surface. Use `tone="featured" | "warning" |
  "danger" | "labs"` instead of custom borders. Don't nest panels.
- `SectionTitle` separates groups of rows inside a panel or page.
- Layout helpers instead of inline styles: `rb-stack` (`--sm`, `--lg`),
  `rb-cluster` (`--end`, `--between`), `rb-grid` (`--sm`, `--stats`),
  `rb-split` (list | detail), `rb-note` (`--warning`, `--danger`, `--info`),
  `rb-callout-box` (`--warning`, `--danger`, `--info`).

## Components (`src/components/ui`)
- `GameButton`: `variant="primary"` for the one main action in an area,
  default (outline) for secondary, `ghost` for tertiary, `warn`/`danger` for
  risky actions. Pass `icon={Icons.X}`. Use `size="sm"` in panel headers and rows.
- `IconButton`: icon-only with a required `label`.
- `Badge`: `tone` = neutral | info | success | warning | danger | gold | labs.
  Verified → success, preview/guarded → warning, experimental → labs.
- `Stat`: number tiles (label, value, optional total + bar) in `rb-grid--stats`.
- `EmptyState`: icon, title, body and an optional action, for empty lists.
- Rows: `NumberRow`, `ToggleRow`, `SelectRow`, `RowShell`. Labels on the left,
  values right-aligned in a fixed column so they line up across a page.
- Lists: `ListRow` inside `rb-list`, `VirtualList` for long lists.
- Tabs: `rb-tabs` / `rb-tab` with `aria-selected`.
- Icons: `Icons.*` (lucide), never emoji or text glyphs like ◇ ✓ ↗ ✕.
- Forms: `rb-field` + `rb-field__label` + `rb-input`.
- Popups and pickers that use `position: fixed` must render through
  `createPortal(…, document.body)`: panels use `backdrop-filter`, which
  creates a containing block and would clip or misplace them.

## Don'ts
- No inline `style={{…}}` for spacing, color or type. Add a class instead
  (inline styles are fine for computed values like widths and CSS variables).
- No new colors or font sizes outside tokens.
- No `PillHeader`, `SubHeader` or `Chip` in new code (they're legacy aliases).
