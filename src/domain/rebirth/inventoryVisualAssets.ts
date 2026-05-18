import { assetPath } from "../../core/assets";
import { itemList, materiaList } from "./resource";

export interface ResourceVisual {
  accent: string;
  kind: "item" | "materia";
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

const itemTypeVisuals: Record<number, { accent: string; file: string; label: string; tone: string }> = {
  0x0: { accent: "#79d9ff", file: "item.png", label: "Item", tone: "item" },
  0x2: { accent: "#f5dc8a", file: "item-transmuter.png", label: "Key Item", tone: "key-item" },
  0x4: { accent: "#86d8ff", file: "item.png", label: "Armor", tone: "armor" },
  0x5: { accent: "#d4b5ff", file: "item.png", label: "Accessory", tone: "accessory" },
  0x8: { accent: "#f4d777", file: "item.png", label: "Trading Token", tone: "token" },
  0x9: { accent: "#ff9dcc", file: "item.png", label: "Outfit", tone: "outfit" },
  0xa: { accent: "#9ef7ff", file: "item-transmuter.png", label: "Transmuter Chip", tone: "chip" },
  0xb: { accent: "#b8f7ff", file: "item.png", label: "Folio", tone: "folio" },
  0xc: { accent: "#ffe18a", file: "gysahl-greens.png", label: "Chocobo Gear", tone: "chocobo" },
  0xd: { accent: "#c9a1ff", file: "queens-blood-trophy.png", label: "Queen's Blood", tone: "card" },
  0xe: { accent: "#ffe18a", file: "item.png", label: "Treasure Trove", tone: "treasure" },
};

export function getResourceVisual(resource: string | undefined, key: number, label?: string): ResourceVisual | undefined {
  if (!resource || key === EMPTY_VALUE || label === "-") {
    return undefined;
  }

  if (resource === "materias") {
    return getMateriaVisualByIndex(key);
  }

  if (resource === "items") {
    return getItemVisualByIndex(key);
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

  return {
    accent: visual.accent,
    kind: "materia",
    label: visual.label,
    src: assetPath(`game-assets/icons/materia/${visual.color}.png`),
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

  const directIcon = itemIconByName[item.name];

  if (directIcon) {
    return itemVisual(item.name, directIcon, "#d9f7ff", "named-item");
  }

  const materialIcon = materialIconByIndex.get(item.index);

  if (materialIcon) {
    return {
      accent: "#a9f7b0",
      kind: "item",
      label: "Material",
      src: assetPath(`game-assets/icons/materials/${materialIcon}`),
      tone: "material",
    };
  }

  const fallback = itemTypeVisuals[item.type];

  if (!fallback) {
    return itemVisual("Item", "item.png", "#79d9ff", "item");
  }

  return itemVisual(fallback.label, fallback.file, fallback.accent, fallback.tone);
}

export function getItemVisualByLabel(label: string): ResourceVisual | undefined {
  const itemName = cleanInventoryLabel(label);
  const item = itemList.find((entry) => entry.name === itemName);

  return item ? getItemVisualByIndex(item.index) : undefined;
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

function cleanInventoryLabel(label: string): string {
  return label.replace(/\s+\([^)]+\)$/u, "").trim();
}

function rangeMap(startIndex: number, prefix: string, count: number, startSuffix = 1): [number, string][] {
  return Array.from({ length: count }, (_, index) => [
    startIndex + index,
    `${prefix}_${String(startSuffix + index).padStart(3, "0")}.png`,
  ]);
}
