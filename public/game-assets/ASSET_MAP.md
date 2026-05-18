# Game Asset Map

Base source:

`C:\Users\Sheru\Downloads\Final Fantasy VII Rebirth HUD Common`

Several shell-facing assets are generated original placeholders by
`scripts/generateVisualAssets.mjs` so the public web/Electron builds do not rely on
cropped atlas fragments for primary UI art.

## App Shell

- `rebirth-logo.png` - existing app logo.
- `backgrounds/menu-bg.png` - generated menu backdrop.
- `rebirth-background.png` - generated fallback backdrop.
- `ui/atlases/start-menu.png` - raw start menu/logo atlas.
- `ui/atlases/common.png` - raw common HUD/minigame atlas.
- `ui/atlases/resident.png` - raw resident HUD atlas.

## Characters

Generated original stylized placeholders.

- `characters/portraits/cloud.png`
- `characters/portraits/aerith.png`
- `characters/portraits/tifa.png`
- `characters/portraits/barret.png`
- `characters/portraits/red-xiii.png`
- `characters/portraits/yuffie.png`
- `characters/portraits/cait-sith.png`
- `characters/portraits/zack.png`
- `characters/portraits/sephiroth.png`
- matching files under `characters/renders/`

## Section Art

Generated original section art:

- `sections/general.png`
- `sections/party.png`
- `sections/materia.png`
- `sections/weapons.png`
- `sections/inventory.png`
- `sections/item-transmuter.png`
- `sections/enemy-intel.png`
- `sections/challenges.png`
- `sections/mini-games.png`
- `sections/events.png`
- `sections/experimental-progress.png`
- `section-icons/{section}.png` - square navigation icons matched to the section art.

## Domain Asset Libraries

- `icons/materia/` - materia color icons.
- `icons/items/` - notable item/key item art using short kebab-case names
  such as `potion.png`, `ether.png`, `black-materia.png`, and
  `item-transmuter.png`.
- `icons/materials/` - material/resource art.
- `queens-blood/cards/` - Queen's Blood card art.
- `queens-blood/tokens/` - Queen's Blood token art.
- `queens-blood/ui/` - Queen's Blood board/card-back/base art.
- `mini-games/` - mini-game UI atlases.
- `chocobo-race/maps/` - Chocobo race map thumbnails.
- `chocobo-race/race-images/` - Chocobo race image thumbnails.
