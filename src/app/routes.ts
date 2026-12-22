/**
 * Single source of truth for app navigation: every entry maps to a REAL
 * editor section id (see RebirthSaveEditor.getFeatureSections) plus the
 * synthetic dashboard / loadouts / active-party / experimental / operations
 * surfaces. Sub-areas the game nests (Characters & gear under Party; World
 * Intel / World Explorer / Queen's Blood under Events) are reached through
 * that parent section's in-page tabs, exactly like the game.
 */
import { assetPath } from "../core/assets";

export type NavGroupId = "featured" | "start" | "party" | "inventory" | "completion" | "operations" | "labs";

export interface NavGroupDef {
  id: NavGroupId;
  labelKey: string;
  fallback: string;
}

export const NAV_GROUPS: NavGroupDef[] = [
  { id: "featured", labelKey: "nav.groups.featured", fallback: "Featured" },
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
    path: "/gilgamesh",
    labelKey: "gilgamesh.title",
    fallback: "Gilgamesh Rebattle",
    descriptionKey: "gilgamesh.intro",
    descriptionFallback: "Replay the Gilgamesh summon gauntlet — redo the gauntlet or refight Gilgamesh himself.",
    icon: icon("experimental-progress"),
    group: "featured",
    badge: "verified",
    keywords: ["gilgamesh", "rebattle", "refight", "gauntlet", "summon", "replay"],
  },
  {
    path: "/general",
    sectionId: "general",
    labelKey: "sections.general",
    fallback: "General",
    descriptionKey: "tools.general.description",
    descriptionFallback: "Gil, playtime, Extra Settings / Play Log menu, character outfits, chapters, and broad save flags.",
    icon: icon("general"),
    group: "start",
    keywords: ["gil", "playtime", "menus", "extra settings", "auto pickup", "play log", "outfits", "hard mode", "chapters"],
  },
  {
    path: "/party",
    sectionId: "active-party",
    labelKey: "sections.activeParty",
    fallback: "Active Party",
    descriptionKey: "tools.activeParty.description",
    descriptionFallback: "Change who loads into the party — leaders, guests, Zack and Sephiroth included.",
    icon: icon("party"),
    group: "featured",
    badge: "verified",
    keywords: ["party", "formation", "leader", "cloud", "zack", "sephiroth", "guest"],
  },
  {
    // The "party" template section is the per-character stats/equipment editor.
    path: "/characters",
    sectionId: "party",
    labelKey: "sections.characters",
    fallback: "Characters & Gear",
    descriptionKey: "tools.characters.description",
    descriptionFallback: "Per-character levels, stats, equipment, and ability flags. Current outfit selectors are in General.",
    icon: icon("party"),
    group: "party",
    keywords: ["characters", "stats", "level", "hp", "mp", "equipment", "armor", "accessory", "abilities", "affinity"],
  },
  {
    path: "/materia",
    sectionId: "materia",
    labelKey: "sections.materia",
    fallback: "Materia",
    descriptionKey: "tools.materia.description",
    descriptionFallback: "Materia inventory, AP, levels, summon levels, and ownership.",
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
    group: "featured",
    badge: "verified",
    keywords: ["loadout", "build", "profile", "capture", "apply", "materia"],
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
    keywords: ["weapons", "weapon inventory", "add weapon", "delete weapon", "upgrade"],
  },
  {
    path: "/inventory",
    sectionId: "inventory",
    labelKey: "sections.inventory",
    fallback: "Inventory",
    descriptionKey: "tools.inventory.description",
    descriptionFallback: "Owned items, outfit items, and quantities, with bulk add plus single-entry add/delete.",
    icon: icon("inventory"),
    group: "inventory",
    badge: "verified",
    keywords: ["inventory", "items", "materials", "key items", "bulk add", "add item", "delete item", "armor", "accessories", "outfits"],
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
    descriptionFallback: "Mapped World Intel, Queen's Blood, piano, challenges, and Enemy Intel flags at a glance. Play Log parity can differ.",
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
    descriptionFallback: "Unlock mapped enemy records, mark enemies assessed, and edit combat-note flags. Play Log can use additional records.",
    icon: icon("enemy-intel"),
    group: "completion",
    badge: "verified",
    keywords: ["enemy", "intel", "assess", "bestiary"],
  },
  {
    path: "/mini-games",
    sectionId: "mini-games",
    labelKey: "sections.miniGames",
    fallback: "Mini-Games",
    descriptionKey: "tools.miniGames.description",
    descriptionFallback: "Mini-game progress, piano, and reward flags.",
    icon: icon("mini-games"),
    group: "completion",
    keywords: ["mini-games", "piano", "scores", "queen's blood", "cards"],
  },
  {
    path: "/challenges",
    sectionId: "challenges",
    labelKey: "sections.challenges",
    fallback: "Challenges",
    descriptionKey: "tools.challenges.description",
    descriptionFallback: "Combat simulator challenge records, completion flags, and mismatch checks against mapped challenge data.",
    icon: icon("challenges"),
    group: "completion",
    keywords: ["challenges", "combat simulator", "brutal", "legendary"],
  },
  {
    path: "/events",
    sectionId: "events",
    labelKey: "sections.events",
    fallback: "Events & World",
    descriptionKey: "tools.events.description",
    descriptionFallback: "Raw story and world flags. World Intel flags do not complete Chadley development, quests, rewards, or simulator records by themselves.",
    icon: icon("events"),
    group: "completion",
    keywords: ["events", "story", "flags", "quests", "world intel", "world explorer", "queen's blood", "regions"],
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

/** Pages that show the fields of one save section. Section ids match RebirthSaveEditor.getFeatureSections. */
export const SCHEMA_ROUTES: ReadonlyArray<{ path: string; sectionId: string }> = [
  { path: "/general", sectionId: "general" },
  { path: "/characters", sectionId: "party" },
  { path: "/materia", sectionId: "materia" },
  { path: "/inventory", sectionId: "inventory" },
  { path: "/transmuter", sectionId: "item-transmuter" },
  { path: "/mini-games", sectionId: "mini-games" },
  { path: "/events", sectionId: "events" },
];

export function routesInGroup(group: NavGroupId): AppRouteDef[] {
  return APP_ROUTES.filter((route) => route.group === group && route.path !== "/home");
}

/** Every page in the order the menu shows them. */
export const MENU_ROUTES: AppRouteDef[] = [
  ...APP_ROUTES.filter((route) => route.path === "/home"),
  ...NAV_GROUPS.flatMap((group) => routesInGroup(group.id)),
];

const RAW_FIELDS_PREFIX = "/section/";

/** The page that shows a section's fields one by one, so a single field can be opened. */
export function fieldsPath(sectionId: string): string {
  return SCHEMA_ROUTES.find((route) => route.sectionId === sectionId)?.path ?? RAW_FIELDS_PREFIX + sectionId;
}

/** The menu entry an address belongs to. "Raw fields" pages belong to the page of their section. */
export function pageForPath(pathname: string): { route: AppRouteDef | undefined; rawFields: boolean } {
  const rawFields = pathname.startsWith(RAW_FIELDS_PREFIX);
  return { route: rawFields ? routeForSection(pathname.slice(RAW_FIELDS_PREFIX.length)) : routeByPath(pathname), rawFields };
}

export function routeForSection(sectionId: string): AppRouteDef | undefined {
  return APP_ROUTES.find((route) => route.sectionId === sectionId);
}

export function routeByPath(path: string): AppRouteDef | undefined {
  return APP_ROUTES.find((route) => route.path === path);
}
