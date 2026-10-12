import type { TFunction } from "i18next";

import type { BulkAddCategory, LoadoutMateriaContainer } from "./core/model";

function tx(t: TFunction, key: string, defaultValue: string, options: Record<string, unknown> = {}): string {
  return t(key, { defaultValue, ...options });
}

const sectionKeys: Record<string, string> = {
  "active-party": "activeParty",
  challenges: "challenges",
  characters: "characters",
  "completion-dashboard": "completionDashboard",
  "enemy-intel": "enemyIntel",
  equipment: "equipment",
  events: "events",
  "experimental-progress": "experimentalProgress",
  general: "general",
  inventory: "inventory",
  "item-transmuter": "itemTransmuter",
  materia: "materia",
  "materia-loadouts": "materiaLoadouts",
  "mini-games": "miniGames",
  party: "party",
  "queens-blood": "queensBlood",
  weapons: "weapons",
  "world-explorer": "worldExplorer",
  "world-intel": "worldIntel",
};

const characterKeys: Record<number, string> = {
  0: "cloud",
  1: "barret",
  2: "tifa",
  3: "aerith",
  4: "redXIII",
  5: "yuffie",
  6: "caitSith",
  7: "zack",
  8: "sephiroth",
};

const characterVisualKeys: Record<string, string> = {
  aerith: "aerith",
  barret: "barret",
  "cait-sith": "caitSith",
  cloud: "cloud",
  "red-xiii": "redXIII",
  sephiroth: "sephiroth",
  tifa: "tifa",
  yuffie: "yuffie",
  zack: "zack",
};

const bulkCategoryKeys: Record<BulkAddCategory, string> = {
  accessories: "accessories",
  armor: "armor",
  chocoboGear: "chocoboGear",
  foliosManuscripts: "foliosManuscripts",
  items: "items",
  keyItems: "keyItems",
  materials: "materials",
  materia: "materia",
  outfits: "outfits",
  queensBloodCards: "queensBloodCards",
  tradingTokens: "tradingTokens",
  transmuterChips: "transmuterChips",
  treasureTrove: "treasureTrove",
  weapons: "weapons",
};

const dashboardRegionKeys: Record<string, string> = {
  "Cosmo Canyon": "cosmoCanyon",
  Corel: "corel",
  Discovered: "discovered",
  "Gilgamesh Island": "gilgameshIsland",
  Gongaga: "gongaga",
  Grasslands: "grasslands",
  Junon: "junon",
  "Meridian Ocean": "meridianOcean",
  Nibel: "nibel",
  Repaired: "repaired",
};

export function localizeSectionLabel(t: TFunction, id: string, fallback: string): string {
  const key = sectionKeys[id];
  return key ? tx(t, `sections.${key}`, fallback) : fallback;
}

export function localizeCharacterName(t: TFunction, characterId: number, fallback?: string): string {
  if (characterId === 0x10) {
    return tx(t, "common.empty", fallback || "Empty");
  }

  const key = characterKeys[characterId];
  return key ? tx(t, `character.${key}`, fallback || `Character ${characterId}`) : fallback || tx(t, "common.characterWithId", "Character {{id}}", { id: characterId });
}

const characterEnglishNamePrefixes: Array<[prefix: string, id: number]> = [
  ["Cloud", 0], ["Barret", 1], ["Tifa", 2], ["Aerith", 3], ["Red XIII", 4],
  ["Yuffie", 5], ["Cait Sith", 6], ["Zack", 7], ["Sephiroth", 8],
];

/** Localizes a character from the domain's English display name (e.g. "Cloud Strife"); unknown names pass through. */
export function localizeCharacterNameByEnglishName(t: TFunction, name: string): string {
  const match = characterEnglishNamePrefixes.find(([prefix]) => name.startsWith(prefix));
  return match ? localizeCharacterName(t, match[1], name) : name;
}

export function localizeCharacterVisualId(t: TFunction, characterId: string, fallback: string): string {
  const key = characterVisualKeys[characterId];
  return key ? tx(t, `character.${key}`, fallback) : fallback;
}

export function localizeBulkCategoryLabel(t: TFunction, id: BulkAddCategory, fallback: string): string {
  return tx(t, `bulkInventory.categories.${bulkCategoryKeys[id]}`, fallback);
}

export function localizeDashboardLabel(t: TFunction, label: string): string {
  const key = dashboardRegionKeys[label];
  return key ? tx(t, `dashboard.labels.${key}`, label) : label;
}

export function localizeContainer(t: TFunction, container: LoadoutMateriaContainer): string {
  return tx(t, `materiaLoadouts.container.${container}`, container);
}

export function localizeRisk(t: TFunction, risk: "blocked" | "guarded" | "safe"): string {
  return tx(t, `common.risk.${risk}`, risk);
}

export function localizeValue(t: TFunction, value: boolean | number): string {
  if (typeof value === "boolean") {
    return value ? tx(t, "common.on", "On") : tx(t, "common.off", "Off");
  }

  return String(value);
}
