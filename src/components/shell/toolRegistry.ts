import type { FeatureSection } from "../../core/model";

export const COMMAND_CENTER_SECTION_ID = "command-center";
export const OPERATIONS_SECTION_ID = "operations";

export type ToolGroupId =
  | "start"
  | "party"
  | "inventory"
  | "completion"
  | "operations"
  | "labs";

export type ToolRisk = "developer" | "experimental" | "guarded" | "safe" | "verified";

export type ToolActionId =
  | "create-backup"
  | "open-bulk-items"
  | "open-bulk-materia"
  | "open-bulk-transmuter"
  | "open-bulk-weapons"
  | "open-command-palette"
  | "open-import-save"
  | "open-rebattle-reset"
  | "open-save-diff";

export interface ToolInspectorInfo {
  backupAdvice: string;
  doesNotChange: string[];
  riskLevel: ToolRisk;
  whatChanges: string[];
}

export interface ToolRegistryEntry {
  action?: ToolActionId;
  badges: string[];
  description: string;
  group: ToolGroupId;
  icon: string;
  id: string;
  inspector: ToolInspectorInfo;
  keywords: string[];
  label: string;
  risk: ToolRisk;
  sectionId?: string;
}

export interface ToolGroupDefinition {
  description: string;
  id: ToolGroupId;
  label: string;
}

export const TOOL_GROUPS: ToolGroupDefinition[] = [
  { id: "start", label: "Start", description: "Home, search, and orientation." },
  { id: "party", label: "Party & Builds", description: "Formation, characters, gear, and materia builds." },
  { id: "inventory", label: "Inventory & Rewards", description: "Owned items, cards, equipment, and bulk add tools." },
  { id: "completion", label: "Completion & World", description: "Intel, challenges, mini-games, events, and unlock progress." },
  { id: "operations", label: "Operations", description: "Presets, imports, diffs, backups, rebattle, and reset flows." },
  { id: "labs", label: "Labs", description: "Diagnostics and experimental candidate surfaces." },
];

const commonSafeInspector: ToolInspectorInfo = {
  backupAdvice: "Create a backup before saving large batches or unfamiliar edits.",
  doesNotChange: ["Unrelated save sections", "User settings", "Other inventory categories"],
  riskLevel: "safe",
  whatChanges: ["Mapped fields in this section", "Dirty state after edits"],
};

const schemaDescriptions: Record<string, Partial<ToolRegistryEntry>> = {
  "active-party": {
    badges: ["Verified", "Party structure"],
    description: "Change who loads into the active party, including verified guest and short-party formations.",
    group: "party",
    icon: "party",
    inspector: {
      backupAdvice: "Back up before saving unusual guests or short-party formations.",
      doesNotChange: ["Inventory", "Materia loadouts", "Story progress"],
      riskLevel: "verified",
      whatChanges: ["Active party slots", "Leader slot", "Preset active formation block"],
    },
    keywords: ["party", "formation", "leader", "cloud", "zack", "sephiroth", "guest", "active"],
    risk: "verified",
  },
  characters: {
    description: "Edit character stats, affinity, outfits, abilities, and character-specific values.",
    group: "party",
    icon: "characters",
    keywords: ["characters", "stats", "affinity", "outfits", "abilities", "relationship"],
  },
  "completion-dashboard": {
    badges: ["Verified", "Read summary"],
    description: "Review world, enemy, challenge, piano, and Queen's Blood completion at a glance.",
    group: "completion",
    icon: "dashboard",
    inspector: {
      backupAdvice: "This dashboard is read-oriented. Backup before jumping into reset operations.",
      doesNotChange: ["Save bytes by itself", "Inventory", "Party formation"],
      riskLevel: "verified",
      whatChanges: ["Nothing until you open an editor or operation"],
    },
    keywords: ["completion", "dashboard", "progress", "unlock", "summary", "world", "intel"],
    risk: "verified",
  },
  challenges: {
    description: "Inspect and edit combat simulator and challenge completion flags.",
    group: "completion",
    icon: "challenges",
    keywords: ["challenges", "combat simulator", "brutal", "legendary", "vr"],
  },
  "enemy-intel": {
    badges: ["Verified", "Batch capable"],
    description: "Unlock enemy records, mark enemies assessed, and edit mapped combat-note flags.",
    group: "completion",
    icon: "enemy",
    inspector: {
      backupAdvice: "Preview batch selections carefully before broad enemy intel changes.",
      doesNotChange: ["Inventory", "Party", "World Intel objectives"],
      riskLevel: "verified",
      whatChanges: ["Enemy entry flags", "Assessed flags", "Optional combat-note flags", "Defeated counts"],
    },
    keywords: ["enemy", "intel", "assess", "assessed", "bestiary", "combat notes"],
    risk: "verified",
  },
  equipment: {
    description: "Edit armor, accessories, summon assignments, and equipment-related schema values.",
    group: "party",
    icon: "equipment",
    keywords: ["equipment", "armor", "accessory", "summon", "gear"],
  },
  events: {
    description: "Review mapped event and story-related flags.",
    group: "completion",
    icon: "events",
    keywords: ["events", "story", "flags", "quests"],
  },
  "experimental-progress": {
    badges: ["Experimental", "Developer"],
    description: "Diagnostics, hidden progress candidates, and developer-facing probes.",
    group: "labs",
    icon: "labs",
    inspector: {
      backupAdvice: "Treat candidates as hypotheses. Keep backups and prefer read-only diagnostics unless testing.",
      doesNotChange: ["Verified user-facing tools unless you apply a candidate"],
      riskLevel: "experimental",
      whatChanges: ["Only selected experimental candidates", "Diagnostics are read-only"],
    },
    keywords: ["labs", "experimental", "diagnostics", "candidate", "hidden", "raw", "gilgamesh"],
    risk: "experimental",
  },
  general: {
    description: "Edit general save values such as playtime, Gil, unlocked menus, and broad flags.",
    group: "start",
    icon: "general",
    keywords: ["general", "gil", "playtime", "menus", "hard mode", "chapters"],
  },
  inventory: {
    badges: ["Verified", "Bulk add"],
    description: "Edit owned items and quantities, with visible bulk add access for safe categories.",
    group: "inventory",
    icon: "inventory",
    inspector: {
      backupAdvice: "Use backup before bulk adding or changing guarded reward categories.",
      doesNotChange: ["Party formation", "World progress", "Materia equipment slots unless edited elsewhere"],
      riskLevel: "verified",
      whatChanges: ["Generic item slots", "Quantities", "Order fields for edited inventory entries"],
    },
    keywords: ["inventory", "items", "bulk add", "materials", "key items", "tokens", "rewards"],
    risk: "verified",
  },
  "item-transmuter": {
    badges: ["Verified", "Bulk add"],
    description: "Manage item transmuter chips and related crafting unlock inventory.",
    group: "inventory",
    icon: "transmuter",
    keywords: ["item transmuter", "transmuter", "chips", "crafting", "bulk add"],
  },
  materia: {
    badges: ["Verified", "Bulk add"],
    description: "Manage materia inventory, AP, levels, ownership, and mapped materia records.",
    group: "party",
    icon: "materia",
    inspector: {
      backupAdvice: "Back up before bulk adding materia or changing AP across many entries.",
      doesNotChange: ["Active party slots", "World progress", "Weapon ownership"],
      riskLevel: "verified",
      whatChanges: ["Materia inventory rows", "AP and level values", "Materia ownership fields"],
    },
    keywords: ["materia", "ap", "level", "summon", "bulk add materia", "loadout"],
    risk: "verified",
  },
  "materia-loadouts": {
    badges: ["Verified", "Preview apply"],
    description: "Capture, edit, preview, and apply materia builds with conflict review.",
    group: "party",
    icon: "loadouts",
    inspector: {
      backupAdvice: "Review the apply preview and conflicts before committing a build to the save.",
      doesNotChange: ["Inventory quantities unless conflict resolution creates/replaces materia", "World progress"],
      riskLevel: "verified",
      whatChanges: ["Weapon materia slots", "Armor materia slots", "Selected target characters"],
    },
    keywords: ["materia loadouts", "build", "profile", "capture", "apply", "conflict", "slots"],
    risk: "verified",
  },
  "mini-games": {
    description: "Edit mapped mini-game progress and reward flags.",
    group: "completion",
    icon: "minigames",
    keywords: ["mini-games", "minigames", "piano", "scores", "rewards"],
  },
  party: {
    description: "Edit raw party and character schema sections not covered by focused tools.",
    group: "party",
    icon: "party",
    keywords: ["party", "characters", "stats", "abilities", "raw party"],
  },
  "queens-blood": {
    description: "Edit Queen's Blood flags, cards, player states, and related completion data.",
    group: "completion",
    icon: "cards",
    keywords: ["queen's blood", "queens blood", "cards", "qb", "opponents"],
  },
  weapons: {
    badges: ["Verified", "Bulk add"],
    description: "Manage weapon inventory slots, ownership, and empty weapon entries.",
    group: "party",
    icon: "weapons",
    inspector: {
      backupAdvice: "Back up before filling weapon slots or clearing existing weapon entries.",
      doesNotChange: ["Materia inventory", "World progress", "Party formation"],
      riskLevel: "verified",
      whatChanges: ["Weapon inventory slots", "Weapon detail rows", "Weapon order fields"],
    },
    keywords: ["weapons", "weapon inventory", "bulk add weapons", "empty slots"],
    risk: "verified",
  },
  "world-explorer": {
    description: "Edit mapped world exploration and discovery records.",
    group: "completion",
    icon: "world",
    keywords: ["world explorer", "chocobo stops", "discovery", "region"],
  },
  "world-intel": {
    description: "Edit mapped World Intel progress and region completion flags.",
    group: "completion",
    icon: "world",
    keywords: ["world intel", "regions", "grasslands", "junon", "corel", "gongaga", "nibel"],
  },
};

export const CORE_TOOLS: ToolRegistryEntry[] = [
  {
    badges: ["Home"],
    description: "Pick the job first: builds, inventory, completion, rebattle, transfer, or compare.",
    group: "start",
    icon: "command-center",
    id: "tool-command-center",
    inspector: {
      backupAdvice: "Choose a tool, then back up before applying broad edits.",
      doesNotChange: ["Save bytes until you choose and apply an editor action"],
      riskLevel: "safe",
      whatChanges: ["Nothing by itself", "Navigation focus only"],
    },
    keywords: ["home", "command center", "start", "tasks", "dashboard"],
    label: "Command Center",
    risk: "safe",
    sectionId: COMMAND_CENTER_SECTION_ID,
  },
  {
    action: "open-command-palette",
    badges: ["Ctrl+K"],
    description: "Search tools, schema fields, and high-value actions in one place.",
    group: "start",
    icon: "search",
    id: "tool-command-palette",
    inspector: {
      backupAdvice: "Search is read-only until you choose a write action.",
      doesNotChange: ["Save bytes", "Current editor values"],
      riskLevel: "safe",
      whatChanges: ["Navigation or opens the selected action"],
    },
    keywords: ["search", "command palette", "ctrl k", "cmd k", "find"],
    label: "Command Palette",
    risk: "safe",
  },
  {
    badges: ["Preview required"],
    description: "Quick apply presets, guarded resets, import from another save, and compare snapshots.",
    group: "operations",
    icon: "operations",
    id: "tool-operations",
    inspector: {
      backupAdvice: "Create a backup before presets, imports, resets, or save diff driven changes.",
      doesNotChange: ["Unselected sections", "Inventory unless an operation explicitly states it"],
      riskLevel: "guarded",
      whatChanges: ["Selected preset targets", "Selected imported byte ranges", "Diff snapshots"],
    },
    keywords: ["operations", "presets", "quick apply", "reset", "rebattle", "import", "diff", "compare"],
    label: "Operations",
    risk: "guarded",
    sectionId: OPERATIONS_SECTION_ID,
  },
  {
    action: "open-import-save",
    badges: ["Preview required"],
    description: "Import selected sections from another save after review.",
    group: "operations",
    icon: "import",
    id: "action-import-save",
    inspector: {
      backupAdvice: "Back up before importing any byte range from another save.",
      doesNotChange: ["Sections you do not select", "Source save file"],
      riskLevel: "guarded",
      whatChanges: ["Selected destination byte ranges"],
    },
    keywords: ["import", "transfer", "copy from another save", "section import"],
    label: "Open Import from Save",
    risk: "guarded",
  },
  {
    action: "open-save-diff",
    badges: ["Compare"],
    description: "Compare the current save to a snapshot or another state.",
    group: "operations",
    icon: "diff",
    id: "action-save-diff",
    inspector: {
      backupAdvice: "Diff is read-oriented. Back up before acting on discovered differences.",
      doesNotChange: ["Save bytes by itself"],
      riskLevel: "safe",
      whatChanges: ["Snapshot state for comparison"],
    },
    keywords: ["diff", "compare", "snapshot", "changes"],
    label: "Open Save Diff",
    risk: "safe",
  },
  {
    action: "open-rebattle-reset",
    badges: ["Guarded", "Preview required"],
    description: "Open reset and rebattle operations, including Gilgamesh and Queen's Blood reset flows.",
    group: "operations",
    icon: "reset",
    id: "action-rebattle-reset",
    inspector: {
      backupAdvice: "Always back up before replay/reset operations.",
      doesNotChange: ["Rewards or cards unless the specific operation says so"],
      riskLevel: "guarded",
      whatChanges: ["Mapped reset flags", "Mapped rebattle state"],
    },
    keywords: ["rebattle", "reset", "gilgamesh", "queen's blood", "world intel"],
    label: "Open Rebattle Reset",
    risk: "guarded",
  },
  {
    action: "open-bulk-items",
    badges: ["Verified"],
    description: "Open bulk add with item categories selected.",
    group: "inventory",
    icon: "inventory",
    id: "action-bulk-items",
    inspector: commonSafeInspector,
    keywords: ["bulk add", "items", "materials", "inventory"],
    label: "Open Bulk Add Items",
    risk: "verified",
  },
  {
    action: "open-bulk-materia",
    badges: ["Verified"],
    description: "Open bulk add with materia selected.",
    group: "party",
    icon: "materia",
    id: "action-bulk-materia",
    inspector: commonSafeInspector,
    keywords: ["bulk add materia", "materia", "ap", "max materia"],
    label: "Open Bulk Add Materia",
    risk: "verified",
  },
  {
    action: "open-bulk-weapons",
    badges: ["Verified"],
    description: "Open bulk add with weapons selected.",
    group: "party",
    icon: "weapons",
    id: "action-bulk-weapons",
    inspector: commonSafeInspector,
    keywords: ["bulk add weapons", "weapons", "weapon inventory"],
    label: "Open Bulk Add Weapons",
    risk: "verified",
  },
  {
    action: "open-bulk-transmuter",
    badges: ["Verified"],
    description: "Open bulk add with transmuter chips selected.",
    group: "inventory",
    icon: "transmuter",
    id: "action-bulk-transmuter",
    inspector: commonSafeInspector,
    keywords: ["bulk add transmuter", "chips", "crafting", "item transmuter"],
    label: "Open Bulk Add Transmuter Chips",
    risk: "verified",
  },
];

export function createShellSections(featureSections: FeatureSection[]): FeatureSection[] {
  const withoutShell = featureSections.filter((section) => (
    section.id !== COMMAND_CENTER_SECTION_ID && section.id !== OPERATIONS_SECTION_ID
  ));
  const experimental = withoutShell.filter((section) => section.kind === "experimental");
  const standard = withoutShell.filter((section) => section.kind !== "experimental");

  return [
    {
      hidden: false,
      id: COMMAND_CENTER_SECTION_ID,
      kind: "command-center",
      label: "Command Center",
      items: [],
    },
    ...standard,
    {
      hidden: false,
      id: OPERATIONS_SECTION_ID,
      kind: "operations",
      label: "Operations",
      items: [],
    },
    ...experimental,
  ];
}

export function getToolEntryForSection(section: FeatureSection | string | undefined): ToolRegistryEntry | undefined {
  const sectionId = typeof section === "string" ? section : section?.id;
  if (!sectionId) {
    return undefined;
  }

  return getAllKnownTools().find((entry) => entry.sectionId === sectionId || entry.id === sectionId);
}

export function buildNavigationTools(sections: FeatureSection[]): ToolRegistryEntry[] {
  const sectionEntries = sections.map((section) => createSectionTool(section));
  const actionEntries = CORE_TOOLS.filter((entry) => !entry.sectionId);
  const sectionIds = new Set(sectionEntries.map((entry) => entry.id));

  return [
    ...sectionEntries,
    ...actionEntries.filter((entry) => !sectionIds.has(entry.id)),
  ];
}

export function getAllKnownTools(): ToolRegistryEntry[] {
  const sectionTools = Object.entries(schemaDescriptions).map(([sectionId]) => createSectionTool({
    hidden: false,
    id: sectionId,
    kind: "schema",
    label: fallbackLabel(sectionId),
    items: [],
  }));

  return [
    ...CORE_TOOLS,
    ...sectionTools.filter((entry) => !CORE_TOOLS.some((core) => core.sectionId === entry.sectionId)),
  ];
}

function createSectionTool(section: FeatureSection): ToolRegistryEntry {
  const override = schemaDescriptions[section.id] ?? {};
  const core = CORE_TOOLS.find((entry) => entry.sectionId === section.id);

  if (core) {
    return core;
  }

  const label = override.label ?? section.label;
  const risk = override.risk ?? "safe";

  return {
    badges: override.badges ?? (risk === "verified" ? ["Verified"] : []),
    description: override.description ?? `Edit mapped ${label} save data.`,
    group: override.group ?? "completion",
    icon: override.icon ?? "section",
    id: `section-${section.id}`,
    inspector: override.inspector ?? {
      ...commonSafeInspector,
      whatChanges: [`Mapped ${label} fields`, "Dirty state after edits"],
    },
    keywords: [
      label,
      section.id,
      ...(override.keywords ?? []),
    ],
    label,
    risk,
    sectionId: section.id,
  };
}

function fallbackLabel(sectionId: string): string {
  return sectionId
    .split("-")
    .map((part) => part ? `${part[0].toUpperCase()}${part.slice(1)}` : part)
    .join(" ");
}
