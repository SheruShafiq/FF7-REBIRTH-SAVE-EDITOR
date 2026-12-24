/**
 * Compact data definitions used by getDashboardSummary().
 * All offset/bit pairs are derived directly from template.ts – no new save
 * semantics are introduced here.
 */

import { QUEENS_BLOOD_WINS_OFFSET } from "./saveLayout";

export interface FlagRef {
  offset: number;
  bit: number;
  label: string;
}

export interface WorldIntelRegion {
  label: string;
  sectionId: string;
  completedFlags: FlagRef[];
}

export interface ChocoboStopRegion {
  label: string;
  sectionId: string;
  discoveredFlags: FlagRef[];
  repairedFlags: FlagRef[];
}

// ─── World Intel "Completed" flags per region ─────────────────────────────────
// Source: template.ts, each region's "Completed" bitflags item.
// "Intel Entries" flags are intentionally omitted – many share placeholder offsets.

export const worldIntelRegions: WorldIntelRegion[] = [
  {
    label: "Grasslands",
    sectionId: "world-explorer",
    completedFlags: [
      { offset: 0x449b7, bit: 2, label: "Activation 1: Bill's Ranch Tower" },
      { offset: 0x449b7, bit: 7, label: "Activation 2: Eastern Seaboard Tower" },
      { offset: 0x449b8, bit: 4, label: "Activation 3: Swamplands Tower" },
      { offset: 0x449b9, bit: 1, label: "Activation 4: Plains Tower" },
      { offset: 0x449b9, bit: 6, label: "Activation 5: Kalm Outskirts Tower" },
      { offset: 0x449ba, bit: 3, label: "Activation 6: Wastelands Tower" },
      { offset: 0x449b7, bit: 6, label: "Chocobo: All-Rounders of the Grasslands" },
      { offset: 0x449b8, bit: 3, label: "Moogle: Prairie Moogle" },
      { offset: 0x449b7, bit: 4, label: "Expedition 1: Cragshade Lifespring" },
      { offset: 0x449b8, bit: 5, label: "Expedition 2: Wetlands Lifespring" },
      { offset: 0x449b9, bit: 0, label: "Expedition 3: Morass Lifespring" },
      { offset: 0x449b9, bit: 3, label: "Expedition 4: Grasswastes Lifespring" },
      { offset: 0x449ba, bit: 2, label: "Expedition 5: Mako Pipeline Lifespring" },
      { offset: 0x449ba, bit: 5, label: "Expedition 6: Cavern Lifespring" },
      { offset: 0x449b8, bit: 0, label: "Divine 1: Titan Sanctuary α" },
      { offset: 0x449b8, bit: 6, label: "Divine 2: Titan Sanctuary β" },
      { offset: 0x449ba, bit: 4, label: "Divine 3: Titan Sanctuary γ" },
      { offset: 0x449b9, bit: 4, label: "Excavation 1: Bygone Settlement" },
      { offset: 0x449ba, bit: 0, label: "Excavation 2: Pipeline Depository" },
      { offset: 0x449b7, bit: 3, label: "Fiend 1: Voracious and Venomous" },
      { offset: 0x449b8, bit: 2, label: "Fiend 2: Bearer of Grudges" },
      { offset: 0x449b8, bit: 7, label: "Fiend 3: Keepers of the Burrow" },
      { offset: 0x449b9, bit: 2, label: "Fiend 4: Wailing Weed" },
      { offset: 0x449ba, bit: 1, label: "Fiend 5: Picky Eater" },
      { offset: 0x449ba, bit: 6, label: "Fiend 6: Voltaic Canine" },
      { offset: 0x449bb, bit: 0, label: "Classified: Winged Lacertilian of Yore" },
      { offset: 0x449b8, bit: 1, label: "Phenomenon 1: Wild Bandit Chase" },
      { offset: 0x449b9, bit: 5, label: "Phenomenon 2: One Badass Barbecue" },
      { offset: 0x449ba, bit: 7, label: "Phenomenon 3: Diversionary Tactics" },
      { offset: 0x449b9, bit: 7, label: "Phenomenon 4: Taking Care of Business" },
    ],
  },
  {
    label: "Junon",
    sectionId: "world-explorer",
    completedFlags: [
      { offset: 0x449be, bit: 6, label: "Activation 1: Seabreeze Tower" },
      { offset: 0x449bf, bit: 3, label: "Activation 2: Buffeted Cape Tower" },
      { offset: 0x449c0, bit: 0, label: "Activation 3: Batteryhill Tower" },
      { offset: 0x449c0, bit: 5, label: "Activation 4: Piedmont Tower" },
      { offset: 0x449c1, bit: 2, label: "Activation 5: Prospect Tower" },
      { offset: 0x449be, bit: 7, label: "Chocobo: Birds of the Mountain" },
      { offset: 0x449c0, bit: 4, label: "Moogle: Mariner Moogle" },
      { offset: 0x449bf, bit: 0, label: "Expedition 1: Chocobluff Lifespring" },
      { offset: 0x449c0, bit: 3, label: "Expedition 2: Castaway Lifespring" },
      { offset: 0x449c1, bit: 0, label: "Expedition 3: Mountain Outpost Lifespring" },
      { offset: 0x449c1, bit: 5, label: "Expedition 4: Pharecape Lifespring" },
      { offset: 0x449bf, bit: 2, label: "Divine 1: Phoenix Sanctuary α" },
      { offset: 0x449c0, bit: 6, label: "Divine 2: Phoenix Sanctuary β" },
      { offset: 0x449c1, bit: 4, label: "Divine 3: Phoenix Sanctuary γ" },
      { offset: 0x449bf, bit: 7, label: "Excavation: The Scars of War" },
      { offset: 0x449bf, bit: 1, label: "Fiend 1: Cacophonic Corvid" },
      { offset: 0x449c0, bit: 2, label: "Fiend 2: Zemze Breakes" },
      { offset: 0x449c1, bit: 1, label: "Fiend 3: Scorched Earth" },
      { offset: 0x449c1, bit: 6, label: "Fiend 4: Weather the Storm" },
      { offset: 0x449c1, bit: 7, label: "Classified: The Whisperer in the Darkness" },
      { offset: 0x449bf, bit: 6, label: "Phenomenon 1: The World of Fort Condor" },
      { offset: 0x449c0, bit: 1, label: "Phenomenon 2: O Captain! My Captain!" },
      { offset: 0x449c1, bit: 3, label: "Phenomenon 3: Princess in Another Castle" },
      { offset: 0x449c0, bit: 7, label: "Phenomenon 4: Interdimensional Warlock" },
    ],
  },
  {
    label: "Corel",
    sectionId: "world-explorer",
    completedFlags: [
      { offset: 0x449c6, bit: 2, label: "Activation 1: Costa Port Tower" },
      { offset: 0x449c6, bit: 7, label: "Activation 2: Seashell Coast Tower" },
      { offset: 0x449c7, bit: 4, label: "Activation 3: Wasteland Tower" },
      { offset: 0x449c8, bit: 1, label: "Activation 4: Riverside Tower" },
      { offset: 0x449c8, bit: 6, label: "Activation 5: Stonearch Tower" },
      { offset: 0x449c9, bit: 3, label: "Activation 6: Ravine Tower" },
      { offset: 0x449c7, bit: 3, label: "Moogle 1: Tropical Moogle" },
      { offset: 0x449c9, bit: 7, label: "Moogle 2: Wasteland Moogle" },
      { offset: 0x449c6, bit: 4, label: "Expedition 1: Secluded Grotto Lifespring" },
      { offset: 0x449c7, bit: 1, label: "Expedition 2: Glencross Lifespring" },
      { offset: 0x449c7, bit: 6, label: "Expedition 3: Oasis Lifespring" },
      { offset: 0x449c8, bit: 3, label: "Expedition 4: Watermain Lifespring" },
      { offset: 0x449c9, bit: 0, label: "Expedition 5: Stonebowl Lifespring" },
      { offset: 0x449c9, bit: 5, label: "Expedition 6: Rockspout Lifespring" },
      { offset: 0x449c7, bit: 2, label: "Divine 1: Alexander Sanctuary α" },
      { offset: 0x449c8, bit: 5, label: "Divine 2: Alexander Sanctuary β" },
      { offset: 0x449c9, bit: 1, label: "Divine 3: Alexander Sanctuary γ" },
      { offset: 0x449c6, bit: 5, label: "Excavation 1: Valve Factory Ruins" },
      { offset: 0x449c8, bit: 4, label: "Excavation 2: Deserted Village" },
      { offset: 0x449c6, bit: 3, label: "Fiend 1: Hit the Squids" },
      { offset: 0x449c7, bit: 0, label: "Fiend 2: Seahorsing Around" },
      { offset: 0x449c7, bit: 5, label: "Fiend 3: Top of the Pecking Order" },
      { offset: 0x449c8, bit: 2, label: "Fiend 4: Death from Below" },
      { offset: 0x449c8, bit: 7, label: "Fiend 5: Fish out of Water" },
      { offset: 0x449c9, bit: 4, label: "Fiend 6: Unholy Union" },
      { offset: 0x449ca, bit: 0, label: "Classified: Heavy Lies the Crown" },
      { offset: 0x449c7, bit: 7, label: "Phenomenon 1: Treasure Protector G" },
      { offset: 0x449c9, bit: 2, label: "Phenomenon 2: Kid G's Trial" },
      { offset: 0x449c8, bit: 0, label: "Phenomenon 3: Enfriendly Competition" },
      { offset: 0x449c9, bit: 6, label: "Phenomenon 4: Bladesman of Legend" },
    ],
  },
  {
    label: "Gongaga",
    sectionId: "world-explorer",
    completedFlags: [
      { offset: 0x449cd, bit: 6, label: "Activation 1: Midriver Isle Tower" },
      { offset: 0x449ce, bit: 3, label: "Activation 2: Old Pipeline Tower" },
      { offset: 0x449cf, bit: 0, label: "Activation 3: Verdant Plateau Tower" },
      { offset: 0x449cf, bit: 5, label: "Activation 4: Gongaga Ruins Tower" },
      { offset: 0x449d0, bit: 2, label: "Activation 5: Fungi Forest Tower" },
      { offset: 0x449d0, bit: 6, label: "Moogle: Woodland Moogle" },
      { offset: 0x449cd, bit: 7, label: "Expedition 1: Clearwater Lifespring" },
      { offset: 0x449ce, bit: 4, label: "Expedition 2: Fallbasin Lifespring" },
      { offset: 0x449cf, bit: 1, label: "Expedition 3: Valefloor Lifespring" },
      { offset: 0x449cf, bit: 6, label: "Expedition 4: Grotto Lifespring" },
      { offset: 0x449d0, bit: 3, label: "Expedition 5: Holy Ruins Lifespring" },
      { offset: 0x449d2, bit: 2, label: "Expedition 6: Cavern Lake Lifespring" },
      { offset: 0x449ce, bit: 1, label: "Divine 1: Kujata Sanctuary α" },
      { offset: 0x449cf, bit: 4, label: "Divine 2: Kujata Sanctuary β" },
      { offset: 0x449d0, bit: 0, label: "Divine 3: Kujata Sanctuary γ" },
      { offset: 0x449ce, bit: 7, label: "Excavation 1: Mako-Laden Canyon" },
      { offset: 0x449d0, bit: 1, label: "Excavation 2: Wildgrove Ruins" },
      { offset: 0x449ce, bit: 0, label: "Fiend 1: A Croaking Chorus" },
      { offset: 0x449ce, bit: 5, label: "Fiend 2: Mean Green Mother" },
      { offset: 0x449cf, bit: 3, label: "Fiend 3: Shake the Earth" },
      { offset: 0x449cf, bit: 7, label: "Fiend 4: Maddened by Mako" },
      { offset: 0x449d0, bit: 5, label: "Fiend 5: A Two-Pronged Assault" },
      { offset: 0x449d2, bit: 3, label: "Fiend 6: Reactor Royalty" },
      { offset: 0x449d0, bit: 7, label: "Classified: The Sultan of Stench" },
      { offset: 0x449d0, bit: 4, label: "Phenomenon 1: Turks Training" },
      { offset: 0x449ce, bit: 6, label: "Phenomenon 2: Dissident Destruction" },
      { offset: 0x449ce, bit: 2, label: "Phenomenon 3: His Personal Escorts" },
      { offset: 0x449cf, bit: 2, label: "Phenomenon 4: The Deadliest Game" },
    ],
  },
  {
    label: "Cosmo Canyon",
    sectionId: "world-explorer",
    completedFlags: [
      { offset: 0x449d5, bit: 2, label: "Activation 1: Kamaria's Ranch Tower" },
      { offset: 0x449d5, bit: 5, label: "Activation 2: Crimson Earth Tower" },
      { offset: 0x449d6, bit: 4, label: "Activation 3: Dried Oasis Tower" },
      { offset: 0x449d6, bit: 7, label: "Activation 4: Gliding Range Tower" },
      { offset: 0x449d7, bit: 4, label: "Activation 5: Spiritwastes Tower" },
      { offset: 0x449d8, bit: 1, label: "Activation 6: Ancient Capital Tower" },
      { offset: 0x449d7, bit: 2, label: "Moogle: Highlands Moogle" },
      { offset: 0x449d5, bit: 3, label: "Chocobo: Cosmo Canyon's Soaring Birds" },
      { offset: 0x449d5, bit: 4, label: "Expedition 1: Gulch Lifespring" },
      { offset: 0x449d5, bit: 6, label: "Expedition 2: Templeway Lifespring" },
      { offset: 0x449d6, bit: 5, label: "Expedition 3: Dawnvale Lifespring" },
      { offset: 0x449d7, bit: 0, label: "Expedition 4: Blustercave Lifespring" },
      { offset: 0x449d7, bit: 5, label: "Expedition 5: Shrouded Ruins Lifespring" },
      { offset: 0x449d8, bit: 2, label: "Expedition 6: Plateau Ruins Lifespring" },
      { offset: 0x449d6, bit: 2, label: "Divine 1: Bahamut Arisen Sanctuary α" },
      { offset: 0x449d8, bit: 0, label: "Divine 2: Bahamut Arisen Sanctuary β" },
      { offset: 0x449d8, bit: 5, label: "Divine 3: Bahamut Arisen Sanctuary γ" },
      { offset: 0x449d7, bit: 3, label: "Excavation 1: Dilapidated Ship" },
      { offset: 0x449d8, bit: 6, label: "Excavation 2: Cosmo Range Ruins" },
      { offset: 0x449d6, bit: 1, label: "Fiend 1: Wizards of the Waste" },
      { offset: 0x449d6, bit: 0, label: "Fiend 2: Fury Takes Flight" },
      { offset: 0x449d6, bit: 6, label: "Fiend 3: Guardian of Gold" },
      { offset: 0x449d7, bit: 1, label: "Fiend 4: Too Hot to Handle" },
      { offset: 0x449d7, bit: 6, label: "Fiend 5: The Shapeless Assassin" },
      { offset: 0x449d8, bit: 3, label: "Fiend 6: Forgotten Toys" },
      { offset: 0x449d8, bit: 7, label: "Classified: The Wyvern Awoken" },
      { offset: 0x449d5, bit: 7, label: "Phenomenon 1: Avalanche HQ" },
      { offset: 0x449d7, bit: 7, label: "Phenomenon 2: Left Behind" },
      { offset: 0x449d8, bit: 4, label: "Phenomenon 3: Memories of the Fallen" },
      { offset: 0x449d6, bit: 3, label: "Phenomenon 4: The River of Lights" },
    ],
  },
  {
    label: "Nibel",
    sectionId: "world-explorer",
    completedFlags: [
      { offset: 0x449dc, bit: 6, label: "Activation 1: Airstrip Tower" },
      { offset: 0x449dd, bit: 4, label: "Activation 2: Gull Bridge Tower" },
      { offset: 0x449de, bit: 2, label: "Activation 3: Beacon Hill Tower" },
      { offset: 0x449de, bit: 7, label: "Activation 4: Whitecap Reef Tower" },
      { offset: 0x449dc, bit: 7, label: "Chocobo: Feathered Waverunners" },
      { offset: 0x449de, bit: 1, label: "Moogle: Highland Moogle" },
      { offset: 0x449dd, bit: 0, label: "Expedition 1: Estuary Bluff Lifespring" },
      { offset: 0x449dd, bit: 5, label: "Expedition 2: Gunnthra Terrace Lifespring" },
      { offset: 0x449de, bit: 3, label: "Expedition 3: Coastal Lifespring" },
      { offset: 0x449df, bit: 0, label: "Expedition 4: Delta Island Lifespring" },
      { offset: 0x449dd, bit: 3, label: "Divine 1: Odin Sanctuary α" },
      { offset: 0x449de, bit: 6, label: "Divine 2: Odin Sanctuary β" },
      { offset: 0x449df, bit: 3, label: "Divine 3: Odin Sanctuary γ" },
      { offset: 0x449df, bit: 2, label: "Excavation: Island Base" },
      { offset: 0x449dd, bit: 1, label: "Fiend 1: Roaring Flames" },
      { offset: 0x449dd, bit: 7, label: "Fiend 2: Gluttonous Devourer" },
      { offset: 0x449de, bit: 5, label: "Fiend 3: Mako-Cursed Abomination" },
      { offset: 0x449df, bit: 1, label: "Fiend 4: Stone-Cold Spitter" },
      { offset: 0x449df, bit: 6, label: "Classified: Avian Tyrant" },
      { offset: 0x449dd, bit: 6, label: "Phenomenon 1: Testing the Waters" },
      { offset: 0x449df, bit: 4, label: "Phenomenon 2: Disquiet on the Docks" },
      { offset: 0x449de, bit: 4, label: "Phenomenon 3: Cursed Confidant" },
      { offset: 0x449df, bit: 5, label: "Phenomenon 4: Wayward Soul" },
    ],
  },
  {
    label: "Meridian Ocean",
    sectionId: "world-explorer",
    completedFlags: [
      { offset: 0x449e4, bit: 5, label: "Phenomenon 1: Fare Thee Well, Gilgamesh" },
      { offset: 0x449e4, bit: 2, label: "Phenomenon 2: The Bladesman of Legend" },
      { offset: 0x449e4, bit: 3, label: "Phenomenon 3: The Genji Armaments" },
      { offset: 0x449e4, bit: 4, label: "Phenomenon 4: Isle Out of Space-time" },
    ],
  },
];

// ─── World Intel categories ───────────────────────────────────────────────────
// Every "Completed" flag label is prefixed with its intel category (e.g.
// "Expedition 1: …", "Excavation 2: …"). Resets behave very differently per
// category, so the category is derived from that prefix.

export type WorldIntelCategory =
  | "activation"
  | "chocobo"
  | "moogle"
  | "expedition"
  | "divine"
  | "excavation"
  | "fiend"
  | "classified"
  | "phenomenon";

const WORLD_INTEL_CATEGORY_TOKENS = new Set<WorldIntelCategory>([
  "activation",
  "chocobo",
  "moogle",
  "expedition",
  "divine",
  "excavation",
  "fiend",
  "classified",
  "phenomenon",
]);

/** Category prefix of a World Intel flag label, or undefined if unrecognised. */
export function worldIntelCategory(label: string): WorldIntelCategory | undefined {
  const token = label.trim().toLowerCase().split(/[\s:]/, 1)[0] as WorldIntelCategory;
  return WORLD_INTEL_CATEGORY_TOKENS.has(token) ? token : undefined;
}

// Categories the blanket per-region World Intel reset is allowed to clear.
// Excluded on purpose:
//  • phenomenon  – the Protorelic quest chains (scene-actor state, softlocks)
//  • expedition  – Lifespring intel (scene-actor state, softlocks on replay)
//  • chocobo     – chocobo-capture intel (scene-actor state, softlocks)
//  • excavation  – handled by the dedicated Excavation reset that also frees the
//                  dug Transmuter Chips (see EXCAVATION_CHIP_DROPS)
export const RESETTABLE_WORLD_INTEL_CATEGORIES: readonly WorldIntelCategory[] = [
  "activation",
  "moogle",
  "divine",
  "fiend",
  "classified",
];

// ─── Excavation Intel → Transmuter Chips ──────────────────────────────────────
// The game hides an excavation site's dig icons while the player still owns the
// chips buried there, so a flag-only reset never respawns the site. Clearing the
// completed flag AND removing these chips is what lets a site be re-dug.
//
// Keyed by the exact "Completed" flag label. Values are resource.ts item indices
// (all item type 0xa, "Transmuter Chips"). Verified against the Game8 and
// PowerPyx excavation dig-site guides, 2026-07. Gongaga's Mako-Laden Canyon has
// only two chips; every other site has three.
export const EXCAVATION_CHIP_ITEM_TYPE = 0xa;

export const EXCAVATION_CHIP_DROPS: Record<string, number[]> = {
  // Grasslands
  "Excavation 1: Bygone Settlement": [0x4e37, 0x4e20, 0x4e36], // Windmill Gear, Armor Upgrades 1, Cushion
  "Excavation 2: Pipeline Depository": [0x4e30, 0x4e2c, 0x4e21], // Camaraderie Earrings, Basic Accessories, Armor Upgrades 2
  // Junon
  "Excavation: The Scars of War": [0x4e31, 0x4e22, 0x4e23], // Psychic's Charm, Armor Upgrades 3, Armor Upgrades 4
  // Corel
  "Excavation 1: Valve Factory Ruins": [0x4e24, 0x4e2d, 0x4e38], // Armor Upgrades 5, Advanced Accessories, Boiler Valve
  "Excavation 2: Deserted Village": [0x4e32, 0x4e39, 0x4e25], // Karmic Cowl, Bird Trap, Armor Upgrades 6
  // Gongaga
  "Excavation 1: Mako-Laden Canyon": [0x4e26, 0x4e3b], // Armor Upgrades 7, Supreme Accessories
  "Excavation 2: Wildgrove Ruins": [0x4e33, 0x4e3c, 0x4e27], // Malboro Orb, Immunity Accessories, Armor Upgrades 8
  // Cosmo Canyon
  "Excavation 1: Dilapidated Ship": [0x4e28, 0x4e3d, 0x4e2f], // Armor Upgrades 9, Healing Carcanet, Advanced Items
  "Excavation 2: Cosmo Range Ruins": [0x4e34, 0x4e29, 0x4e3e], // Draconic Ring, Armor Upgrades 10, Safety Bit
  // Nibel
  "Excavation: Island Base": [0x4e2a, 0x4e2b, 0x4e35], // Armor Upgrades 11, Armor Upgrades 12, Expeditionary Medal
};

// ─── Chocobo Stops per region ─────────────────────────────────────────────────

export const chocoboStopRegions: ChocoboStopRegion[] = [
  {
    label: "Grasslands",
    sectionId: "world-explorer",
    discoveredFlags: [
      { offset: 0x44d9e, bit: 0, label: "Stop 1" },
      { offset: 0x44d9e, bit: 1, label: "Stop 2" },
      { offset: 0x44d9e, bit: 2, label: "Stop 3" },
      { offset: 0x44d9e, bit: 3, label: "Stop 4" },
      { offset: 0x44d9e, bit: 4, label: "Stop 5" },
      { offset: 0x44d9e, bit: 5, label: "Stop 6" },
      { offset: 0x44d9e, bit: 6, label: "Stop 7" },
      { offset: 0x44d9e, bit: 7, label: "Stop 8" },
    ],
    repairedFlags: [
      { offset: 0x449bb, bit: 1, label: "Stop 1" },
      { offset: 0x449bb, bit: 2, label: "Stop 2" },
      { offset: 0x449bb, bit: 3, label: "Stop 3" },
      { offset: 0x449bb, bit: 4, label: "Stop 4" },
      { offset: 0x449bb, bit: 5, label: "Stop 5" },
      { offset: 0x449bb, bit: 6, label: "Stop 6" },
      { offset: 0x449bb, bit: 7, label: "Stop 7" },
      { offset: 0x449bc, bit: 0, label: "Stop 8" },
    ],
  },
  {
    label: "Junon",
    sectionId: "world-explorer",
    discoveredFlags: [
      { offset: 0x44ddc, bit: 5, label: "Stop 1" },
      { offset: 0x44ddc, bit: 7, label: "Stop 2" },
      { offset: 0x44ddd, bit: 1, label: "Stop 3" },
      { offset: 0x44ddd, bit: 2, label: "Stop 4" },
      { offset: 0x44ddd, bit: 3, label: "Stop 5" },
      { offset: 0x44ddd, bit: 4, label: "Stop 6" },
      { offset: 0x44ddd, bit: 5, label: "Stop 7" },
      { offset: 0x44ddd, bit: 7, label: "Stop 8" },
    ],
    repairedFlags: [
      { offset: 0x449c2, bit: 1, label: "Stop 1" },
      { offset: 0x449c2, bit: 3, label: "Stop 2" },
      { offset: 0x449c2, bit: 5, label: "Stop 3" },
      { offset: 0x449c2, bit: 6, label: "Stop 4" },
      { offset: 0x449c2, bit: 7, label: "Stop 5" },
      { offset: 0x449c3, bit: 0, label: "Stop 6" },
      { offset: 0x449c3, bit: 1, label: "Stop 7" },
      { offset: 0x449c3, bit: 3, label: "Stop 8" },
    ],
  },
  {
    label: "Corel",
    sectionId: "world-explorer",
    discoveredFlags: [
      { offset: 0x44e1b, bit: 0, label: "Stop 1" },
      { offset: 0x44e1b, bit: 1, label: "Stop 2" },
      { offset: 0x44e1b, bit: 2, label: "Stop 3" },
      { offset: 0x44e1b, bit: 3, label: "Stop 4" },
      { offset: 0x44e1b, bit: 4, label: "Stop 5" },
      { offset: 0x44e1b, bit: 5, label: "Stop 6" },
      { offset: 0x44e1b, bit: 6, label: "Stop 7" },
      { offset: 0x44e1b, bit: 7, label: "Stop 8" },
    ],
    repairedFlags: [
      { offset: 0x449ca, bit: 1, label: "Stop 1" },
      { offset: 0x449ca, bit: 2, label: "Stop 2" },
      { offset: 0x449ca, bit: 3, label: "Stop 3" },
      { offset: 0x449ca, bit: 4, label: "Stop 4" },
      { offset: 0x449ca, bit: 5, label: "Stop 5" },
      { offset: 0x449ca, bit: 6, label: "Stop 6" },
      { offset: 0x449ca, bit: 7, label: "Stop 7" },
      { offset: 0x449cb, bit: 0, label: "Stop 8" },
    ],
  },
  {
    label: "Gongaga",
    sectionId: "world-explorer",
    discoveredFlags: [
      { offset: 0x44e59, bit: 4, label: "Stop 1" },
      { offset: 0x44e59, bit: 5, label: "Stop 2" },
      { offset: 0x44e59, bit: 6, label: "Stop 3" },
      { offset: 0x44e59, bit: 7, label: "Stop 4" },
      { offset: 0x44e5a, bit: 0, label: "Stop 5" },
      { offset: 0x44e5a, bit: 1, label: "Stop 6" },
      { offset: 0x44e5a, bit: 2, label: "Stop 7" },
      { offset: 0x44e5a, bit: 3, label: "Stop 8" },
    ],
    repairedFlags: [
      { offset: 0x449d1, bit: 0, label: "Stop 1" },
      { offset: 0x449d1, bit: 1, label: "Stop 2" },
      { offset: 0x449d1, bit: 2, label: "Stop 3" },
      { offset: 0x449d1, bit: 3, label: "Stop 4" },
      { offset: 0x449d1, bit: 4, label: "Stop 5" },
      { offset: 0x449d1, bit: 5, label: "Stop 6" },
      { offset: 0x449d1, bit: 6, label: "Stop 7" },
      { offset: 0x449d1, bit: 7, label: "Stop 8" },
    ],
  },
  {
    label: "Cosmo Canyon",
    sectionId: "world-explorer",
    discoveredFlags: [
      { offset: 0x44e98, bit: 0, label: "Stop 1" },
      { offset: 0x44e98, bit: 1, label: "Stop 2" },
      { offset: 0x44e98, bit: 2, label: "Stop 3" },
      { offset: 0x44e98, bit: 3, label: "Stop 4" },
      { offset: 0x44e98, bit: 4, label: "Stop 5" },
      { offset: 0x44e98, bit: 5, label: "Stop 6" },
      { offset: 0x44e98, bit: 6, label: "Stop 7" },
      { offset: 0x44e98, bit: 7, label: "Stop 8" },
    ],
    repairedFlags: [
      { offset: 0x449d9, bit: 1, label: "Stop 1" },
      { offset: 0x449d9, bit: 2, label: "Stop 2" },
      { offset: 0x449d9, bit: 3, label: "Stop 3" },
      { offset: 0x449d9, bit: 4, label: "Stop 4" },
      { offset: 0x449d9, bit: 5, label: "Stop 5" },
      { offset: 0x449d9, bit: 6, label: "Stop 6" },
      { offset: 0x449d9, bit: 7, label: "Stop 7" },
      { offset: 0x449da, bit: 0, label: "Stop 8" },
    ],
  },
  {
    label: "Nibel",
    sectionId: "world-explorer",
    discoveredFlags: [
      { offset: 0x44ed6, bit: 4, label: "Stop 1" },
      { offset: 0x44ed6, bit: 5, label: "Stop 2" },
      { offset: 0x44ed6, bit: 6, label: "Stop 3" },
      { offset: 0x44ed6, bit: 7, label: "Stop 4" },
      { offset: 0x44ed7, bit: 0, label: "Stop 5" },
      { offset: 0x44ed7, bit: 1, label: "Stop 6" },
      { offset: 0x44ed7, bit: 2, label: "Stop 7" },
      { offset: 0x44ed7, bit: 3, label: "Stop 8" },
    ],
    repairedFlags: [
      { offset: 0x449df, bit: 7, label: "Stop 1" },
      { offset: 0x449e0, bit: 0, label: "Stop 2" },
      { offset: 0x449e0, bit: 1, label: "Stop 3" },
      { offset: 0x449e0, bit: 2, label: "Stop 4" },
      { offset: 0x449e0, bit: 3, label: "Stop 5" },
      { offset: 0x449e0, bit: 4, label: "Stop 6" },
      { offset: 0x449e0, bit: 5, label: "Stop 7" },
      { offset: 0x449e0, bit: 6, label: "Stop 8" },
    ],
  },
];

// ─── Queen's Blood player flags ───────────────────────────────────────────────
// Offset 0x32b18 = defeated players counter (uint32)
// These flags track each named player having been defeated.

export const QUEENS_BLOOD_DEFEATED_OFFSET = QUEENS_BLOOD_WINS_OFFSET;

export const queensBloodPlayerFlags: FlagRef[] = [
  // Grasslands – Kalm
  { offset: 0x44fc4, bit: 1, label: "Ned" },
  { offset: 0x44fc4, bit: 2, label: "Nene" },
  { offset: 0x44fc4, bit: 3, label: "Zahira" },
  // Junon – Under Junon
  { offset: 0x44fc4, bit: 4, label: "Isabelle" },
  { offset: 0x44fc4, bit: 5, label: "The Moore Twins" },
  { offset: 0x44fc4, bit: 6, label: "Zogan" },
  // Junon – Crow's Nest
  { offset: 0x44fc4, bit: 7, label: "Michaela" },
  { offset: 0x44fc5, bit: 0, label: "Cameron" },
  { offset: 0x44fc5, bit: 1, label: "Neil" },
  // Corel – Costa Del Sol
  { offset: 0x44fc5, bit: 2, label: "Dokaccha" },
  { offset: 0x44fc5, bit: 3, label: "Maahir" },
  { offset: 0x44fc5, bit: 4, label: "Riana" },
  // Corel – North Corel
  { offset: 0x44fc5, bit: 5, label: "Navalan" },
  { offset: 0x44fc5, bit: 6, label: "Rolf" },
  { offset: 0x44fc5, bit: 7, label: "Biff" },
  // Corel – Gold Saucer
  { offset: 0x44fc6, bit: 0, label: "Specter of the Cards" },
  // Corel – Dustbowl
  { offset: 0x44fc6, bit: 1, label: "Dax" },
  { offset: 0x44fc6, bit: 2, label: "Pietro" },
  { offset: 0x44fc6, bit: 3, label: "Mary" },
  { offset: 0x44fc6, bit: 4, label: "Wize 3.0 Ver.2.0" },
  // Gongaga
  { offset: 0x44fc6, bit: 5, label: "Regina" },
  { offset: 0x44fc6, bit: 6, label: "Zhijun" },
  { offset: 0x44fc6, bit: 7, label: "Oscar" },
  // Gongaga Ruins
  { offset: 0x44fc7, bit: 6, label: "Shadowblood Queen" },
  // Cosmo Canyon
  { offset: 0x44fc7, bit: 0, label: "Robin" },
  { offset: 0x44fc7, bit: 1, label: "Ka'dina" },
  { offset: 0x44fc7, bit: 2, label: "Bernard" },
  // Nibel – Nibelheim
  { offset: 0x44fc7, bit: 4, label: "Dale" },
  { offset: 0x44fc7, bit: 5, label: "Turner" },
  // Nibel – Shinra Manor
  { offset: 0x44fc7, bit: 3, label: "Vincent" },
];

// ─── World Intel entries stored away from their region ───────────────────────
// Excavation, Classified and some Protorelic entries of all regions share the bytes
// 0x44a1a-0x44a27, so an import copies them bit by bit.

export const separateEntryFlags: Record<string, FlagRef[]> = {
  Grasslands: [
    { offset: 0x44a1b, bit: 5, label: "Excavation 1: Bygone Settlement" },
    { offset: 0x44a1b, bit: 6, label: "Excavation 2: Pipeline Depository" },
    { offset: 0x44a1a, bit: 1, label: "Classified: Winged Lacertilian of Yore" },
    { offset: 0x44a1b, bit: 2, label: "Phenomenon 4: The Hideout" },
  ],
  Junon: [
    { offset: 0x44a1d, bit: 7, label: "Excavation: The Scars of War" },
    { offset: 0x44a1c, bit: 5, label: "Classified: The Whisperer in the Darkness" },
    { offset: 0x44a1d, bit: 6, label: "Phenomenon 1: Wrack and Ruin" },
  ],
  Corel: [
    { offset: 0x44a20, bit: 5, label: "Excavation 1: Valve Factory Ruins" },
    { offset: 0x44a20, bit: 6, label: "Excavation 2: Deserted Village" },
    { offset: 0x44a1f, bit: 1, label: "Classified: Heavy Lies the Crown" },
    { offset: 0x44a20, bit: 2, label: "Phenomenon 1: Modular Reactor 1" },
  ],
  Gongaga: [
    { offset: 0x44a22, bit: 7, label: "Excavation 1: Mako-Laden Canyon" },
    { offset: 0x44a23, bit: 0, label: "Excavation 2: Wildgrove Ruins" },
    { offset: 0x44a21, bit: 5, label: "Classified: The Sultan of Stench" },
    { offset: 0x44a22, bit: 6, label: "Phenomenon 1: Training Facility V-B" },
  ],
  "Cosmo Canyon": [
    { offset: 0x44a25, bit: 3, label: "Excavation 1: Dilapidated Ship" },
    { offset: 0x44a25, bit: 4, label: "Excavation 2: Cosmo Range Ruins" },
    { offset: 0x44a24, bit: 1, label: "Classified: The Wyvern Awoken" },
  ],
  Nibel: [
    { offset: 0x44a27, bit: 7, label: "Excavation: Island Base" },
    { offset: 0x44a26, bit: 5, label: "Classified: Avian Tyrant" },
  ],
};

// ─── Section transfer byte ranges (Phase 4) ───────────────────────────────────
// Only "safe" sections are listed – those containing purely flag data with no
// ownership IDs, inventory indices, or linked cross-system state.

export interface TransferableSection {
  id: string;
  label: string;
  risk: "safe" | "guarded";
  description: string;
  /** Byte ranges `[start, end)` this section owns (safe sections only). */
  byteRanges: { start: number; end: number }[];
  /**
   * The section's own flag definitions. Where a byte is shared with another
   * section (e.g. 0x449bb: Grasslands Classified intel bit 0, Chocobo Stop
   * repaired bits 1-7) only these bits are copied; see getTransferableSectionMasks.
   */
  flags?: readonly FlagRef[];
  /** Flags outside `byteRanges`, in bytes that hold other data too; copied bit by bit. */
  separateFlags?: readonly FlagRef[];
}

function regionCompletedFlags(label: string): FlagRef[] {
  return worldIntelRegions.find((region) => region.label === label)?.completedFlags ?? [];
}

export const transferableSections: TransferableSection[] = [
  {
    id: "world-intel-grasslands",
    label: "World Intel – Grasslands",
    risk: "safe",
    description: "Copies all Grasslands World Intel completion, discovered, and entry flags.",
    flags: regionCompletedFlags("Grasslands"),
    separateFlags: separateEntryFlags.Grasslands,
    byteRanges: [
      { start: 0x449b6, end: 0x449bb + 1 },
      { start: 0x44dbd, end: 0x44dc1 + 1 },
    ],
  },
  {
    id: "world-intel-junon",
    label: "World Intel – Junon",
    risk: "safe",
    description: "Copies all Junon World Intel flags.",
    flags: regionCompletedFlags("Junon"),
    separateFlags: separateEntryFlags.Junon,
    byteRanges: [
      { start: 0x449bd, end: 0x449c1 + 1 },
      { start: 0x44df9, end: 0x44dfc + 1 },
    ],
  },
  {
    id: "world-intel-corel",
    label: "World Intel – Corel",
    risk: "safe",
    description: "Copies all Corel World Intel flags.",
    flags: regionCompletedFlags("Corel"),
    separateFlags: separateEntryFlags.Corel,
    byteRanges: [
      { start: 0x449c5, end: 0x449ca + 1 },
      { start: 0x44e3a, end: 0x44e3e + 1 },
    ],
  },
  {
    id: "world-intel-gongaga",
    label: "World Intel – Gongaga",
    risk: "safe",
    description: "Copies all Gongaga World Intel flags.",
    flags: regionCompletedFlags("Gongaga"),
    separateFlags: separateEntryFlags.Gongaga,
    byteRanges: [
      { start: 0x449cc, end: 0x449d2 + 1 },
      { start: 0x44e77, end: 0x44e7b + 1 },
    ],
  },
  {
    id: "world-intel-cosmo-canyon",
    label: "World Intel – Cosmo Canyon",
    risk: "safe",
    description: "Copies all Cosmo Canyon World Intel flags.",
    flags: regionCompletedFlags("Cosmo Canyon"),
    separateFlags: separateEntryFlags["Cosmo Canyon"],
    byteRanges: [
      { start: 0x449d4, end: 0x449d8 + 1 },
      { start: 0x44eb7, end: 0x44ebb + 1 },
    ],
  },
  {
    id: "world-intel-nibel",
    label: "World Intel – Nibel",
    risk: "safe",
    description: "Copies all Nibel World Intel flags.",
    flags: regionCompletedFlags("Nibel"),
    separateFlags: separateEntryFlags.Nibel,
    byteRanges: [
      { start: 0x449db, end: 0x449df + 1 },
      { start: 0x44ef2, end: 0x44ef5 + 1 },
    ],
  },
  {
    id: "chocobo-stops",
    label: "Chocobo Stops (All Regions)",
    risk: "safe",
    description: "Copies all Chocobo Stop discovered and repaired flags across every region.",
    flags: chocoboStopRegions.flatMap((region) => [...region.discoveredFlags, ...region.repairedFlags]),
    byteRanges: [
      { start: 0x449bb, end: 0x449bc + 1 },
      { start: 0x449c2, end: 0x449c3 + 1 },
      { start: 0x449ca, end: 0x449cb + 1 },
      { start: 0x449d1, end: 0x449d1 + 1 },
      { start: 0x449d9, end: 0x449da + 1 },
      { start: 0x449df, end: 0x449e0 + 1 },
      { start: 0x44d9e, end: 0x44d9e + 1 },
      { start: 0x44ddc, end: 0x44ddd + 1 },
      { start: 0x44e1b, end: 0x44e1b + 1 },
      { start: 0x44e59, end: 0x44e5a + 1 },
      { start: 0x44e98, end: 0x44e98 + 1 },
      { start: 0x44ed6, end: 0x44ed7 + 1 },
    ],
  },
  {
    id: "piano",
    label: "Piano Completion",
    risk: "safe",
    description: "Copies all piano piece ranks, scores, rewards, and completion flags.",
    byteRanges: [
      { start: 0x45066, end: 0x45069 + 1 },
      { start: 0xe12c5, end: 0xe12c5 + 8 * 0x10 },
    ],
  },
  {
    id: "queens-blood-flags",
    label: "Queen's Blood Player Flags",
    risk: "safe",
    description: "Copies which opponents are defeated and sets the win counter to match.",
    flags: queensBloodPlayerFlags,
    byteRanges: [{ start: 0x44fc4, end: 0x44fc7 + 1 }],
  },
];

/**
 * Per-byte copy masks for a section import.
 *
 * - A byte that only this section's ranges cover is copied whole (0xff), as
 *   before: those ranges were chosen as pure flag storage for the section.
 * - A byte that several sections cover (0x449bb, 0x449ca, 0x449d1, 0x449df) is
 *   copied only for the bits named by this section's own flag definitions, so
 *   importing World Intel never rewrites Chocobo Stop bits and vice versa.
 *
 * Throws for malformed ranges (negative, reversed, or empty).
 */
export function getTransferableSectionMasks(section: TransferableSection): Map<number, number> {
  assertValidByteRanges(section.byteRanges);

  const masks = new Map<number, number>();

  for (const range of section.byteRanges) {
    for (let offset = range.start; offset < range.end; offset += 1) {
      masks.set(offset, sharedByteOwners(offset).length > 1 ? ownFlagMask(section, offset) : 0xff);
    }
  }

  for (const flag of section.separateFlags ?? []) {
    masks.set(flag.offset, (masks.get(flag.offset) ?? 0) | (1 << flag.bit));
  }

  return masks;
}

/** Validates `[start, end)` ranges; optionally also against a buffer length. */
export function assertValidByteRanges(ranges: readonly { end: number; start: number }[], byteLength?: number): void {
  for (const range of ranges) {
    if (!Number.isInteger(range.start) || !Number.isInteger(range.end) || range.start < 0 || range.end <= range.start) {
      throw new RangeError(`Invalid byte range ${range.start}-${range.end}: ranges must be non-negative with end > start.`);
    }

    if (byteLength !== undefined && range.end > byteLength) {
      throw new RangeError(`Byte range 0x${range.start.toString(16)}-0x${range.end.toString(16)} is outside the save (${byteLength} bytes).`);
    }
  }
}

/** Finds the transferable section whose ranges equal `ranges` (same reference or same values). */
export function findTransferableSectionByRanges(ranges: readonly { end: number; start: number }[]): TransferableSection | undefined {
  return transferableSections.find((section) => (
    section.byteRanges === ranges
    || (section.byteRanges.length === ranges.length
      && section.byteRanges.every((range, index) => range.start === ranges[index].start && range.end === ranges[index].end))
  ));
}

function sharedByteOwners(offset: number): TransferableSection[] {
  return transferableSections.filter((section) => section.byteRanges.some((range) => offset >= range.start && offset < range.end));
}

function ownFlagMask(section: TransferableSection, offset: number): number {
  return (section.flags ?? [])
    .filter((flag) => flag.offset === offset)
    .reduce((mask, flag) => mask | (1 << flag.bit), 0);
}
