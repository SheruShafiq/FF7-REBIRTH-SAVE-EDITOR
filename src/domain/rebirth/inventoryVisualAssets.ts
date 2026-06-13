import { assetPath } from "../../core/assets";
import { importedVisualAssetManifest } from "./importedVisualAssetManifest";
import { itemList, materiaList, weaponList } from "./resource";

export type ResourceVisualKind =
  | "accessory"
  | "armor"
  | "card"
  | "character"
  | "chip"
  | "chocobo"
  | "folio"
  | "item"
  | "key-item"
  | "material"
  | "materia"
  | "outfit"
  | "token"
  | "treasure"
  | "weapon";

export interface ResourceVisual {
  accent: string;
  kind: ResourceVisualKind;
  label: string;
  src: string;
  tone: string;
}

const EMPTY_VALUE = 0xffffffff;

const materiaTypeVisuals: Record<number, { accent: string; color: string; label: string }> = {
  0x0: { accent: "#58f56b", color: "green", label: "Magic Materia" },
  0x1: { accent: "#6eb8ff", color: "blue", label: "Support Materia" },
  0x2: { accent: "#ffe36a", color: "yellow", label: "Command Materia" },
  0x3: { accent: "#b57cff", color: "purple", label: "Complete Materia" },
  0x4: { accent: "#ff6159", color: "red", label: "Summon Materia" },
};

const characterIdsByIndex: Record<number, string> = {
  0x0: "cloud",
  0x1: "barret",
  0x2: "tifa",
  0x3: "aerith",
  0x4: "red-xiii",
  0x5: "yuffie",
  0x6: "cait-sith",
  0x7: "zack",
  0x8: "sephiroth",
  0xf: "cloud",
  0x10: "barret",
  0x11: "tifa",
  0x12: "aerith",
  0x13: "red-xiii",
  0x14: "yuffie",
  0x15: "cait-sith",
  0x16: "zack",
  0x17: "sephiroth",
  0x1e: "cloud",
  0x1f: "barret",
  0x20: "tifa",
  0x21: "aerith",
  0x22: "red-xiii",
  0x23: "yuffie",
  0x24: "cait-sith",
  0x25: "zack",
  0x26: "sephiroth",
  0x2d: "cloud",
  0x2e: "barret",
  0x2f: "tifa",
  0x30: "aerith",
  0x31: "red-xiii",
  0x32: "yuffie",
  0x33: "cait-sith",
  0x34: "zack",
  0x35: "sephiroth",
};

const itemIconByName: Record<string, string> = {
  "Potion": "potion.png",
  "Hi-Potion": "hi-potion.png",
  "Mega-Potion": "mega-potion.png",
  "Giga-Potion": "giga-potion.png",
  "X-Potion": "x-potion.png",
  "Mixed Potion": "mixed-potion.png",
  "Mixed Hi-Potion": "mixed-hi-potion.png",
  "Mist Potion": "mist-potion.png",
  "Mist Hi-Potion": "mist-hi-potion.png",
  "Mist Mega-Potion": "mist-mega-potion.png",
  "Mist Giga-Potion": "mist-giga-potion.png",
  "Ether": "ether.png",
  "Hi-Ether": "hi-ether.png",
  "Dry Ether": "dry-ether.png",
  "Turbo Ether": "turbo-ether.png",
  "Elixir": "elixir.png",
  "Phoenix Down": "phoenix-down.png",
  "Phoenix Draft": "phoenix-down.png",
  "Maiden's Kiss": "maidens-kiss.png",
  "Antidote": "antidote.png",
  "Smelling Salts": "smelling-salts.png",
  "Echo Mist": "echo-mist.png",
  "Gold Needle": "gold-needle.png",
  "Adrenaline": "adrenaline.png",
  "Sedative": "sedative.png",
  "Remedy": "remedy.png",
  "Celeris": "celeris.png",
  "Grenade": "grenade.png",
  "Armor-Piercing Grenade": "armor-piercing-grenade.png",
  "Hazardous Material": "hazardous-material.png",
  "Spiderweb": "spiderweb.png",
  "Molotov Cocktail": "molotov-cocktail.png",
  "Orb of Gravity": "orb-of-gravity.png",
  "Cushion": "cushion.png",
  "Black Materia": "black-materia.png",
  "Clear Materia": "clear-materia.png",
  "White Materia": "white-materia.png",
  "Item Transmuter": "item-transmuter.png",
  "Item Chocowhistle": "chocowhistle.png",
  "Gysahl Greens": "gysahl-greens.png",
  "Chocograss": "chocograss.png",
  "Shinra-8 Tournament Trophy": "queens-blood-trophy.png",
};

const materialIconByIndex = new Map<number, string>([
  ...rangeMap(0x12c, "material_grass", 5),
  ...rangeMap(0x141, "material_rock", 13),
  ...rangeMap(0x155, "material_wood", 11),
  ...rangeMap(0x169, "material_leather", 2),
  ...rangeMap(0x17d, "material_bone", 2),
  ...rangeMap(0x191, "material_other", 7),
  ...rangeMap(0x1a5, "material_jewelry", 3),
  ...rangeMap(0x1af, "material_enemy", 2),
  ...rangeMap(0x1eb, "material_senemy", 6),
  ...rangeMap(0x1f1, "material_senemy", 6, 101),
  ...rangeMap(0x1f7, "material_unique", 8, 1),
]);

const itemTypeVisuals: Record<number, { accent: string; fallback: string; kind: ResourceVisualKind; label: string; tone: string }> = {
  0x0: { accent: "#79d9ff", fallback: "item", kind: "item", label: "Item", tone: "item" },
  0x1: { accent: "#a9f7b0", fallback: "material", kind: "material", label: "Material", tone: "material" },
  0x2: { accent: "#f5dc8a", fallback: "keyItem", kind: "key-item", label: "Key Item", tone: "key-item" },
  0x4: { accent: "#86d8ff", fallback: "armor", kind: "armor", label: "Armor", tone: "armor" },
  0x5: { accent: "#d4b5ff", fallback: "accessory", kind: "accessory", label: "Accessory", tone: "accessory" },
  0x8: { accent: "#f4d777", fallback: "item", kind: "token", label: "Trading Token", tone: "token" },
  0x9: { accent: "#ff9dcc", fallback: "outfit", kind: "outfit", label: "Outfit", tone: "outfit" },
  0xa: { accent: "#9ef7ff", fallback: "keyItem", kind: "chip", label: "Transmuter Chip", tone: "chip" },
  0xb: { accent: "#b8f7ff", fallback: "folio", kind: "folio", label: "Folio", tone: "folio" },
  0xc: { accent: "#ffe18a", fallback: "chocoboGear", kind: "chocobo", label: "Chocobo Gear", tone: "chocobo" },
  0xd: { accent: "#c9a1ff", fallback: "card", kind: "card", label: "Queen's Blood", tone: "card" },
  0xe: { accent: "#ffe18a", fallback: "treasure", kind: "treasure", label: "Treasure Trove", tone: "treasure" },
};

export function getResourceVisual(resource: string | undefined, key: number, label?: string): ResourceVisual | undefined {
  if (!resource || key === EMPTY_VALUE || label === "-") {
    return undefined;
  }

  if (resource === "materias") {
    return getMateriaVisualByIndex(key);
  }

  if (resource === "weapons") {
    return getWeaponVisualByIndex(key);
  }

  if (resource === "items") {
    return getItemVisualByIndex(key);
  }

  if (resource === "partyCharacters" || resource.toLowerCase().includes("character")) {
    return getCharacterVisualByIndex(key);
  }

  if (resource.endsWith("Outfits")) {
    return getOutfitVisual(resource, key);
  }

  if (resource.toLowerCase().includes("weapon")) {
    return getWeaponVisualByLabel(label || "");
  }

  if (resource.toLowerCase().includes("materia") || resource === "summons") {
    return getMateriaVisualByLabel(label || "");
  }

  if (resource.toLowerCase().includes("item") || resource === "accessories" || resource === "armors") {
    return getItemVisualByLabel(label || "");
  }

  return undefined;
}

export function getMateriaVisualByIndex(index: number): ResourceVisual | undefined {
  const materia = materiaList.find((entry) => entry.index === index);

  if (!materia) {
    return undefined;
  }

  const visual = materiaTypeVisuals[materia.type];

  if (!visual) {
    return undefined;
  }

  const summon = importedVisualAssetManifest.summonMateriaByIndex[String(index)];

  if (summon) {
    return {
      accent: visual.accent,
      kind: "materia",
      label: visual.label,
      src: importedAssetPath(summon),
      tone: "summon",
    };
  }

  const imported = importedVisualAssetManifest.materiaByType[String(materia.type)];

  return {
    accent: visual.accent,
    kind: "materia",
    label: visual.label,
    src: imported ? importedAssetPath(imported) : assetPath(`game-assets/icons/materia/${visual.color}.png`),
    tone: visual.color,
  };
}

export function getMateriaVisualByLabel(label: string): ResourceVisual | undefined {
  const materiaName = cleanInventoryLabel(label);
  const materia = materiaList.find((entry) => entry.name === materiaName);

  return materia ? getMateriaVisualByIndex(materia.index) : undefined;
}

export function getItemVisualByIndex(index: number): ResourceVisual | undefined {
  const item = itemList.find((entry) => entry.index === index);

  if (!item) {
    return undefined;
  }

  const imported = importedVisualAssetManifest.itemsByIndex[String(item.index)];
  const fallback = itemTypeVisuals[item.type] || itemTypeVisuals[0x0];

  if (imported) {
    return visualFromImportedAsset(fallback, imported);
  }

  const directIcon = itemIconByName[item.name];

  if (directIcon) {
    return itemVisual(item.name, directIcon, "#d9f7ff", "named-item");
  }

  const materialIcon = materialIconByIndex.get(item.index);

  if (materialIcon) {
    return {
      accent: "#a9f7b0",
      kind: "material",
      label: "Material",
      src: assetPath(`game-assets/icons/materials/${materialIcon}`),
      tone: "material",
    };
  }

  const importedFallback = importedVisualAssetManifest.fallbacks[fallback.fallback];

  if (importedFallback) {
    return visualFromImportedAsset(fallback, importedFallback);
  }

  if (!fallback) {
    return itemVisual("Item", "item.png", "#79d9ff", "item");
  }

  return visualFromImportedAsset(fallback, importedVisualAssetManifest.fallbacks.item || "icons/items/item.png");
}

export function getItemVisualByLabel(label: string): ResourceVisual | undefined {
  const itemName = cleanInventoryLabel(label);
  const item = itemList.find((entry) => entry.name === itemName);

  return item ? getItemVisualByIndex(item.index) : undefined;
}

export function getWeaponVisualByIndex(index: number): ResourceVisual | undefined {
  const weapon = weaponList.find((entry) => entry.index === index);

  if (!weapon) {
    return undefined;
  }

  const imported = importedVisualAssetManifest.weaponsByIndex[String(weapon.index)] || importedVisualAssetManifest.fallbacks.weapon;

  return {
    accent: "#9bd5ff",
    kind: "weapon",
    label: "Weapon",
    src: importedAssetPath(imported || "icons/weapons/weapon.png"),
    tone: "weapon",
  };
}

export function getWeaponVisualByLabel(label: string): ResourceVisual | undefined {
  const weaponName = cleanInventoryLabel(label);
  const weapon = weaponList.find((entry) => entry.name === weaponName);

  return weapon ? getWeaponVisualByIndex(weapon.index) : undefined;
}

export function getCharacterVisualByIndex(index: number): ResourceVisual | undefined {
  const characterId = characterIdsByIndex[index];
  const character = characterId ? importedVisualAssetManifest.characters[characterId] : undefined;

  if (!character?.portrait) {
    return undefined;
  }

  return {
    accent: "#8ee9ff",
    kind: "character",
    label: "Character",
    src: importedAssetPath(character.portrait),
    tone: "character",
  };
}

/** Full-body character render (the standing art used in the menu scene). */
export function getCharacterRenderByIndex(index: number): ResourceVisual | undefined {
  const characterId = characterIdsByIndex[index];
  if (!characterId) return undefined;
  const character = importedVisualAssetManifest.characters[characterId];
  const src = character?.render
    ? importedAssetPath(character.render)
    : assetPath(`game-assets/characters/renders/${characterId}.png`);
  return { accent: "#8ee9ff", kind: "character", label: "Character", src, tone: "character" };
}

export function getOutfitVisual(resource: string, index: number): ResourceVisual | undefined {
  const imported = importedVisualAssetManifest.outfitResources[resource]?.[String(index)] || importedVisualAssetManifest.fallbacks.outfit;

  if (!imported) {
    return undefined;
  }

  return {
    accent: "#ff9dcc",
    kind: "outfit",
    label: "Outfit",
    src: importedAssetPath(imported),
    tone: "outfit",
  };
}

function itemVisual(label: string, file: string, accent: string, tone: string): ResourceVisual {
  return {
    accent,
    kind: "item",
    label,
    src: assetPath(`game-assets/icons/items/${file}`),
    tone,
  };
}

function visualFromImportedAsset(
  visual: { accent: string; kind: ResourceVisualKind; label: string; tone: string },
  path: string,
): ResourceVisual {
  return {
    accent: visual.accent,
    kind: visual.kind,
    label: visual.label,
    src: importedAssetPath(path),
    tone: visual.tone,
  };
}

function importedAssetPath(path: string): string {
  return assetPath(`game-assets/${path}`);
}

function cleanInventoryLabel(label: string): string {
  return label.replace(/\s+\([^)]+\)$/u, "").trim();
}

function rangeMap(startIndex: number, prefix: string, count: number, startSuffix = 1): [number, string][] {
  return Array.from({ length: count }, (_, index) => [
    startIndex + index,
    `${prefix}_${String(startSuffix + index).padStart(3, "0")}.png`,
  ]);
}
