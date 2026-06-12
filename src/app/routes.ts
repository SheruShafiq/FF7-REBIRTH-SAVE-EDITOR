/**
 * Single source of truth for app navigation: every feature gets a real route
 * (deep-linkable), an i18n label, an icon, and a nav group. Pages resolve
 * editor sections through sectionId.
 */
import { assetPath } from "../core/assets";

export type NavGroupId = "start" | "party" | "inventory" | "completion" | "operations" | "labs";

export interface NavGroupDef {
  id: NavGroupId;
  labelKey: string;
  fallback: string;
}

export const NAV_GROUPS: NavGroupDef[] = [
  { id: "start", labelKey: "nav.groups.start", fallback: "Start" },
  { id: "party", labelKey: "nav.groups.party", fallback: "Party & Builds" },
  { id: "inventory", labelKey: "nav.groups.inventory", fallback: "Inventory" },
  { id: "completion", labelKey: "nav.groups.completion", fallback: "Completion & World" },
  { id: "operations", labelKey: "nav.groups.operations", fallback: "Operations" },
  { id: "labs", labelKey: "nav.groups.labs", fallback: "Labs" },
];

export type RouteBadge = "verified" | "guarded" | "experimental" | undefined;

export interface AppRouteDef {
  path: string;
  /** FeatureSection id when the page is backed by an editor section. */
  sectionId?: string;
  labelKey: string;
  fallback: string;
  descriptionKey: string;
  descriptionFallback: string;
  icon?: string;
  group: NavGroupId;
  badge?: RouteBadge;
  /** Extra search keywords for the command palette. */
  keywords?: string[];
}

function icon(name: string): string {
  return assetPath(`game-assets/section-icons/${name}.png`);
}

export const APP_ROUTES: AppRouteDef[] = [
  {
    path: "/home",
    labelKey: "nav.home",
    fallback: "Main Menu",
    descriptionKey: "nav.homeDesc",
    descriptionFallback: "Overview of the loaded save and every available tool.",
    icon: icon("general"),
    group: "start",
    keywords: ["home", "main menu", "command center", "start", "overview"],
  },
  {
    path: "/general",
    sectionId: "general",
    labelKey: "sections.general",
    fallback: "General",
    descriptionKey: "tools.general.description",
    descriptionFallback: "Gil, playtime, unlocked menus, chapters, and broad save flags.",
    icon: icon("general"),
    group: "start",
    keywords: ["gil", "playtime", "menus", "hard mode", "chapters"],
  },
  {
    path: "/party",
    sectionId: "active-party",
    labelKey: "sections.activeParty",
    fallback: "Active Party",
    descriptionKey: "tools.activeParty.description",
    descriptionFallback: "Change who loads into the party — leaders, guests, Zack and Sephiroth included.",
    icon: icon("party"),
    group: "party",
    badge: "verified",
    keywords: ["party", "formation", "leader", "cloud", "zack", "sephiroth", "guest"],
  },
  {
    path: "/characters",
    sectionId: "characters",
    labelKey: "sections.characters",
    fallback: "Characters",
    descriptionKey: "tools.characters.description",
    descriptionFallback: "Stats, affinity, outfits, abilities, and per-character values.",
    icon: icon("party"),
    group: "party",
    keywords: ["characters", "stats", "affinity", "outfits", "abilities", "hp", "mp", "level"],
  },
  {
    path: "/party-raw",
    sectionId: "party",
    labelKey: "sections.party",
    fallback: "Party (Raw)",
    descriptionKey: "tools.party.description",
    descriptionFallback: "Raw party schema values not covered by the focused tools.",
    icon: icon("party"),
    group: "party",
    keywords: ["party raw", "schema"],
  },
  {
    path: "/materia",
    sectionId: "materia",
    labelKey: "sections.materia",
    fallback: "Materia",
    descriptionKey: "tools.materia.description",
    descriptionFallback: "Materia inventory, AP, levels, and ownership.",
    icon: icon("materia"),
    group: "party",
    badge: "verified",
    keywords: ["materia", "ap", "level", "summon"],
  },
  {
    path: "/materia/loadouts",
    sectionId: "materia-loadouts",
    labelKey: "sections.materiaLoadouts",
    fallback: "Materia Loadouts",
    descriptionKey: "tools.materiaLoadouts.description",
    descriptionFallback: "Capture, edit, preview, and apply materia builds with conflict review.",
    icon: icon("materia"),
    group: "party",
    badge: "verified",
    keywords: ["loadout", "build", "profile", "capture", "apply"],
  },
  {
    path: "/weapons",
    sectionId: "weapons",
    labelKey: "sections.weapons",
    fallback: "Weapons",
    descriptionKey: "tools.weapons.description",
    descriptionFallback: "Weapon inventory slots, ownership, and weapon levels.",
    icon: icon("weapons"),
    group: "party",
    badge: "verified",
    keywords: ["weapons", "weapon inventory"],
  },
  {
    path: "/equipment",
    sectionId: "equipment",
    labelKey: "sections.equipment",
    fallback: "Equipment",
    descriptionKey: "tools.equipment.description",
    descriptionFallback: "Armor, accessories, and summon assignments.",
    icon: icon("weapons"),
    group: "party",
    keywords: ["equipment", "armor", "accessory", "summon", "gear"],
  },
  {
    path: "/inventory",
    sectionId: "inventory",
    labelKey: "sections.inventory",
    fallback: "Inventory",
    descriptionKey: "tools.inventory.description",
    descriptionFallback: "Owned items and quantities, with bulk add for safe categories.",
    icon: icon("inventory"),
    group: "inventory",
    badge: "verified",
    keywords: ["inventory", "items", "materials", "key items", "bulk add"],
  },
  {
    path: "/transmuter",
    sectionId: "item-transmuter",
    labelKey: "sections.itemTransmuter",
    fallback: "Item Transmuter",
    descriptionKey: "tools.itemTransmuter.description",
    descriptionFallback: "Transmuter chips and crafting unlock inventory.",
    icon: icon("item-transmuter"),
    group: "inventory",
    badge: "verified",
    keywords: ["transmuter", "chips", "crafting"],
  },
  {
    path: "/completion",
    labelKey: "sections.completionDashboard",
    fallback: "Completion",
    descriptionKey: "tools.completionDashboard.description",
    descriptionFallback: "World Intel, Queen's Blood, piano, challenges, and Enemy Intel at a glance.",
    icon: icon("events"),
    group: "completion",
    badge: "verified",
    keywords: ["completion", "dashboard", "progress", "summary"],
  },
  {
    path: "/enemy-intel",
    sectionId: "enemy-intel",
    labelKey: "sections.enemyIntel",
    fallback: "Enemy Intel",
    descriptionKey: "tools.enemyIntel.description",
    descriptionFallback: "Unlock enemy records, mark enemies assessed, and edit combat-note flags.",
    icon: icon("enemy-intel"),
    group: "completion",
    badge: "verified",
    keywords: ["enemy", "intel", "assess", "bestiary"],
  },
  {
    path: "/queens-blood",
    sectionId: "queens-blood",
    labelKey: "sections.queensBlood",
    fallback: "Queen's Blood",
    descriptionKey: "tools.queensBlood.description",
    descriptionFallback: "Cards, opponents, and Queen's Blood completion flags.",
    icon: icon("mini-games"),
    group: "completion",
    keywords: ["queen's blood", "queens blood", "cards", "qb"],
  },
  {
    path: "/world-intel",
    sectionId: "world-intel",
    labelKey: "sections.worldIntel",
    fallback: "World Intel",
    descriptionKey: "tools.worldIntel.description",
    descriptionFallback: "World Intel progress and region completion flags.",
    icon: icon("events"),
    group: "completion",
    keywords: ["world intel", "regions", "grasslands", "junon", "corel", "gongaga", "nibel"],
  },
  {
    path: "/world-explorer",
    sectionId: "world-explorer",
    labelKey: "sections.worldExplorer",
    fallback: "World Explorer",
    descriptionKey: "tools.worldExplorer.description",
    descriptionFallback: "World exploration and discovery records.",
    icon: icon("events"),
    group: "completion",
    keywords: ["world explorer", "chocobo stops", "discovery"],
  },
  {
    path: "/mini-games",
    sectionId: "mini-games",
    labelKey: "sections.miniGames",
    fallback: "Mini-Games",
    descriptionKey: "tools.miniGames.description",
    descriptionFallback: "Mini-game progress and reward flags.",
    icon: icon("mini-games"),
    group: "completion",
    keywords: ["mini-games", "piano", "scores"],
  },
  {
    path: "/challenges",
    sectionId: "challenges",
    labelKey: "sections.challenges",
    fallback: "Challenges",
    descriptionKey: "tools.challenges.description",
    descriptionFallback: "Combat simulator and challenge completion flags.",
    icon: icon("challenges"),
    group: "completion",
    keywords: ["challenges", "combat simulator", "brutal", "legendary"],
  },
  {
    path: "/events",
    sectionId: "events",
    labelKey: "sections.events",
    fallback: "Events",
    descriptionKey: "tools.events.description",
    descriptionFallback: "Mapped event and story-related flags.",
    icon: icon("events"),
    group: "completion",
    keywords: ["events", "story", "flags", "quests"],
  },
  {
    path: "/operations",
    labelKey: "sections.operations",
    fallback: "Operations",
    descriptionKey: "tools.operations.description",
    descriptionFallback: "Presets, guarded resets, save import, diff, and backups — preview before apply.",
    icon: icon("experimental-progress"),
    group: "operations",
    badge: "guarded",
    keywords: ["operations", "presets", "reset", "rebattle", "queen's blood reset", "world intel reset", "import", "diff"],
  },
  {
    path: "/experimental",
    sectionId: "experimental-progress",
    labelKey: "sections.experimentalProgress",
    fallback: "Labs / Experimental",
    descriptionKey: "tools.experimentalProgress.description",
    descriptionFallback: "Gilgamesh rebattle, diagnostics, and experimental candidates.",
    icon: icon("experimental-progress"),
    group: "labs",
    badge: "experimental",
    keywords: ["labs", "experimental", "gilgamesh", "diagnostics", "candidates"],
  },
];

export function routeForSection(sectionId: string): AppRouteDef | undefined {
  return APP_ROUTES.find((route) => route.sectionId === sectionId);
}

export function routeByPath(path: string): AppRouteDef | undefined {
  return APP_ROUTES.find((route) => route.path === path);
}
