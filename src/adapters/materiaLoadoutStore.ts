import { saveAs } from "file-saver";

import { hasDesktopBridge } from "./fileAdapter";
import type { LoadoutFieldSelection, LoadoutMateriaContainer, MateriaLoadoutProfile, MateriaSlotRecipe } from "../core/model";

const STORAGE_KEY = "ff7rebirth.materiaLoadoutProfiles.v1";
const SLOT_COUNT = 8;

export async function loadMateriaLoadoutProfiles(): Promise<MateriaLoadoutProfile[]> {
  const raw = hasDesktopBridge()
    ? await window.ff7Desktop!.loadMateriaLoadoutProfiles()
    : window.localStorage.getItem(STORAGE_KEY) || undefined;

  if (!raw) {
    return [];
  }

  return parseProfilesJson(raw);
}

export async function saveMateriaLoadoutProfiles(profiles: MateriaLoadoutProfile[]): Promise<void> {
  const contents = serializeProfilesJson(profiles);

  if (hasDesktopBridge()) {
    await window.ff7Desktop!.saveMateriaLoadoutProfiles(contents);
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, contents);
}

export function serializeProfilesJson(profiles: MateriaLoadoutProfile[]): string {
  return JSON.stringify({ version: 1, profiles }, null, 2);
}

export function parseProfilesJson(contents: string): MateriaLoadoutProfile[] {
  const parsed = JSON.parse(contents) as { profiles?: unknown };

  if (!Array.isArray(parsed.profiles)) {
    throw new Error("The loadout profile file does not contain a profiles array.");
  }

  return ensureUniqueProfileIds(
    parsed.profiles.map(normalizeProfile).filter((profile): profile is MateriaLoadoutProfile => profile !== null),
    [],
  );
}

/**
 * Returns `incoming` with every id made unique against `existing` and against
 * earlier entries of `incoming`. Colliding profiles get a fresh id so that
 * re-importing an export never produces duplicate React keys / double deletes.
 */
export function ensureUniqueProfileIds(
  incoming: MateriaLoadoutProfile[],
  existing: Array<Pick<MateriaLoadoutProfile, "id">>,
): MateriaLoadoutProfile[] {
  const seen = new Set(existing.map((profile) => profile.id));

  return incoming.map((profile) => {
    let id = profile.id;

    while (!id || seen.has(id)) {
      id = newProfileId();
    }
    seen.add(id);

    return id === profile.id ? profile : { ...profile, id };
  });
}

export function newProfileId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function parseProfilesImport(contents: string, defaultProfileName = "Imported Loadout"): MateriaLoadoutProfile[] {
  const trimmed = contents.trim();

  if (!trimmed) {
    return [];
  }

  return trimmed.startsWith("{") ? parseProfilesJson(trimmed) : parseProfilesCsv(trimmed, defaultProfileName);
}

/** Thrown for a text file that is not a loadout CSV. */
export const LOADOUT_CSV_INVALID_MESSAGE = "The CSV file does not have the columns of a loadout export.";
const REQUIRED_COLUMNS = ["profileId", "characterId", "field"];

export function parseProfilesCsv(contents: string, defaultProfileName = "Imported Loadout"): MateriaLoadoutProfile[] {
  const text = contents.replace(/^\ufeff/u, "");
  const firstLine = text.split("\n", 1)[0];
  // Excel saves CSV with semicolons in many countries.
  const delimiter = [",", ";", "\t"].find((candidate) => {
    const columns = parseCsv(firstLine, candidate)[0]?.map((name) => name.trim()) ?? [];
    return REQUIRED_COLUMNS.every((column) => columns.includes(column));
  });

  if (!delimiter) {
    throw new Error(LOADOUT_CSV_INVALID_MESSAGE);
  }

  const [header, ...data] = parseCsv(text, delimiter);
  const indexes = new Map(header.map((name, index) => [name.trim(), index]));
  const profiles = new Map<string, MateriaLoadoutProfile>();
  const now = new Date().toISOString();

  for (const row of data) {
    const profileId = cell(row, indexes, "profileId") || newProfileId();
    const profileName = cell(row, indexes, "profileName") || defaultProfileName;
    const characterId = Number(cell(row, indexes, "characterId") || 0);
    const field = cell(row, indexes, "field");
    const included = optionalBoolean(cell(row, indexes, "included"));
    const profile = profiles.get(profileId) || {
      createdAt: now,
      id: profileId,
      name: profileName,
      recipe: {
        armorMateria: [],
        characterId,
        include: {
          accessory: false,
          armor: false,
          armorMateria: false,
          armorMateriaSlots: Array.from({ length: 8 }, () => false),
          summon: false,
          weapon: false,
          weaponMateria: false,
          weaponMateriaSlots: Array.from({ length: 8 }, () => false),
        },
        weaponMateria: [],
      },
      updatedAt: now,
    };

    profiles.set(profileId, profile);

    if (field === "weapon" || field === "armor" || field === "accessory" || field === "summon") {
      const value = saveNumber(optionalNumber(cell(row, indexes, "value")));
      const itemIndex = saveNumber(optionalNumber(cell(row, indexes, "itemIndex")));

      if (value !== undefined) {
        profile.recipe[field] = value;
      }
      if (itemIndex !== undefined) {
        const indexKey = `${field}Index` as "accessoryIndex" | "armorIndex" | "summonIndex" | "weaponIndex";
        profile.recipe[indexKey] = itemIndex;
      }
      profile.recipe.include[field] = included ?? (value !== undefined || itemIndex !== undefined);
      continue;
    }

    if (field === "materia") {
      const container: LoadoutMateriaContainer = cell(row, indexes, "container") === "armor" ? "armor" : "weapon";
      const slot = Math.max(0, Number(cell(row, indexes, "slot") || 1) - 1);
      const slotIncluded = included ?? true;
      const materia = {
        ap: optionalNumber(cell(row, indexes, "ap")),
        container,
        level: optionalNumber(cell(row, indexes, "level")),
        materiaId: optionalNumber(cell(row, indexes, "value")) ?? 0xffffffff,
        materiaIndex: optionalNumber(cell(row, indexes, "materiaIndex")),
        name: cell(row, indexes, "name") || undefined,
        slot,
      };

      if (container === "armor") {
        profile.recipe.armorMateria.push(materia);
        profile.recipe.include.armorMateria = profile.recipe.include.armorMateria || slotIncluded;
        profile.recipe.include.armorMateriaSlots = setSlotIncluded(profile.recipe.include.armorMateriaSlots, slot, slotIncluded);
      } else {
        profile.recipe.weaponMateria.push(materia);
        profile.recipe.include.weaponMateria = profile.recipe.include.weaponMateria || slotIncluded;
        profile.recipe.include.weaponMateriaSlots = setSlotIncluded(profile.recipe.include.weaponMateriaSlots, slot, slotIncluded);
      }
    }
  }

  return ensureUniqueProfileIds(
    [...profiles.values()]
      .map(normalizeProfile)
      .filter((profile): profile is MateriaLoadoutProfile => profile !== null),
    [],
  );
}

export function serializeProfilesCsv(profiles: MateriaLoadoutProfile[]): string {
  const rows = [
    ["profileId", "profileName", "characterId", "field", "container", "slot", "included", "value", "materiaIndex", "level", "ap", "name", "itemIndex"],
  ];

  for (const profile of profiles) {
    const recipe = profile.recipe;
    const include = normalizeInclude(recipe.include);

    rows.push([profile.id, profile.name, String(recipe.characterId), "weapon", "", "", String(Boolean(include.weapon)), String(recipe.weapon ?? ""), "", "", "", "", String(recipe.weaponIndex ?? "")]);
    rows.push([profile.id, profile.name, String(recipe.characterId), "armor", "", "", String(Boolean(include.armor)), String(recipe.armor ?? ""), "", "", "", "", String(recipe.armorIndex ?? "")]);
    rows.push([profile.id, profile.name, String(recipe.characterId), "accessory", "", "", String(Boolean(include.accessory)), String(recipe.accessory ?? ""), "", "", "", "", String(recipe.accessoryIndex ?? "")]);
    rows.push([profile.id, profile.name, String(recipe.characterId), "summon", "", "", String(Boolean(include.summon)), String(recipe.summon ?? ""), "", "", "", "", String(recipe.summonIndex ?? "")]);

    for (const materia of [...recipe.weaponMateria, ...recipe.armorMateria]) {
      const included = materia.container === "weapon"
        ? Boolean(include.weaponMateria && (include.weaponMateriaSlots?.[materia.slot] ?? true))
        : Boolean(include.armorMateria && (include.armorMateriaSlots?.[materia.slot] ?? true));

      rows.push([
        profile.id,
        profile.name,
        String(recipe.characterId),
        "materia",
        materia.container,
        String(materia.slot + 1),
        String(included),
        String(materia.materiaId),
        String(materia.materiaIndex ?? ""),
        String(materia.level ?? ""),
        String(materia.ap ?? ""),
        materia.name ?? "",
        "",
      ]);
    }
  }

  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

export function downloadProfilesJson(profiles: MateriaLoadoutProfile[]): void {
  saveAs(new Blob([serializeProfilesJson(profiles)], { type: "application/json" }), "materia-loadouts.json");
}

export function downloadProfilesCsv(profiles: MateriaLoadoutProfile[]): void {
  saveAs(new Blob([serializeProfilesCsv(profiles)], { type: "text/csv" }), "materia-loadouts.csv");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** Ids, item types and AP are whole 32-bit numbers in the save; anything else is not one. */
function saveNumber(value: unknown): number | undefined {
  const number = finiteNumber(value);

  return number !== undefined && Number.isInteger(number) && number >= 0 && number <= 0xffffffff ? number : undefined;
}

function isoDate(value: unknown, fallback: string): string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : fallback;
}

function normalizeStoredSlots(value: unknown, container: LoadoutMateriaContainer): MateriaSlotRecipe[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const bySlot = new Map<number, MateriaSlotRecipe>();

  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const slot = finiteNumber(entry.slot);
    const materiaId = saveNumber(entry.materiaId);

    if (slot === undefined || materiaId === undefined || !Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) {
      continue;
    }

    bySlot.set(slot, {
      ap: saveNumber(entry.ap),
      container,
      level: saveNumber(entry.level),
      materiaId,
      materiaIndex: saveNumber(entry.materiaIndex),
      name: typeof entry.name === "string" ? entry.name : undefined,
      slot,
    });
  }

  return [...bySlot.values()].sort((a, b) => a.slot - b.slot);
}

function normalizeStoredSlotFlags(value: unknown): boolean[] {
  const flags = Array.isArray(value) ? value : [];

  return Array.from({ length: SLOT_COUNT }, (_, index) => (typeof flags[index] === "boolean" ? flags[index] as boolean : true));
}

function normalizeStoredInclude(value: unknown): LoadoutFieldSelection {
  const include = isRecord(value) ? value : {};
  const flag = (key: string, fallback: boolean): boolean => (typeof include[key] === "boolean" ? include[key] as boolean : fallback);

  return {
    accessory: flag("accessory", false),
    armor: flag("armor", false),
    armorMateria: flag("armorMateria", true),
    armorMateriaSlots: normalizeStoredSlotFlags(include.armorMateriaSlots),
    summon: flag("summon", true),
    weapon: flag("weapon", false),
    weaponMateria: flag("weaponMateria", true),
    weaponMateriaSlots: normalizeStoredSlotFlags(include.weaponMateriaSlots),
  };
}

/**
 * Validates an untrusted profile (stored JSON / import) and rebuilds it with a
 * complete recipe shape. Returns null when it is not recognisably a profile.
 */
export function normalizeProfile(value: unknown): MateriaLoadoutProfile | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id || typeof value.name !== "string" || !isRecord(value.recipe)) {
    return null;
  }

  const recipe = value.recipe;
  const now = new Date().toISOString();
  const createdAt = isoDate(value.createdAt, now);

  return {
    createdAt,
    id: value.id,
    name: value.name,
    recipe: {
      accessory: saveNumber(recipe.accessory),
      accessoryIndex: saveNumber(recipe.accessoryIndex),
      armor: saveNumber(recipe.armor),
      armorIndex: saveNumber(recipe.armorIndex),
      armorMateria: normalizeStoredSlots(recipe.armorMateria, "armor"),
      characterId: saveNumber(recipe.characterId) ?? 0,
      include: normalizeStoredInclude(recipe.include),
      summon: saveNumber(recipe.summon),
      summonIndex: saveNumber(recipe.summonIndex),
      weapon: saveNumber(recipe.weapon),
      weaponIndex: saveNumber(recipe.weaponIndex),
      weaponMateria: normalizeStoredSlots(recipe.weaponMateria, "weapon"),
    },
    updatedAt: isoDate(value.updatedAt, createdAt),
  };
}

function csvCell(value: string): string {
  if (!/[",\n]/u.test(value)) {
    return value;
  }

  return `"${value.replace(/"/gu, '""')}"`;
}

function parseCsv(contents: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < contents.length; index += 1) {
    const char = contents[index];
    const next = contents[index + 1];

    if (quoted) {
      if (char === '"' && next === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }

  row.push(cell);
  rows.push(row);

  return rows.filter((entry) => entry.some((value) => value.trim()));
}

function cell(row: string[], indexes: Map<string, number>, name: string): string {
  const index = indexes.get(name);

  return index === undefined ? "" : row[index] || "";
}

function optionalNumber(value: string): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : undefined;
}

// Excel translates TRUE and FALSE when it saves: Dutch, German, French, Spanish, Italian, Portuguese.
const TRUE_WORDS = new Set(["true", "yes", "1", "waar", "wahr", "vrai", "verdadero", "vero", "verdadeiro"]);
const FALSE_WORDS = new Set(["false", "no", "0", "onwaar", "falsch", "faux", "falso"]);

function optionalBoolean(value: string): boolean | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();

  if (TRUE_WORDS.has(normalized)) {
    return true;
  }

  if (FALSE_WORDS.has(normalized)) {
    return false;
  }

  return undefined;
}

function normalizeInclude(include: LoadoutFieldSelection): LoadoutFieldSelection {
  return {
    accessory: Boolean(include.accessory),
    armor: Boolean(include.armor),
    armorMateria: include.armorMateria ?? true,
    armorMateriaSlots: normalizeSlots(include.armorMateriaSlots),
    summon: include.summon ?? true,
    weapon: Boolean(include.weapon),
    weaponMateria: include.weaponMateria ?? true,
    weaponMateriaSlots: normalizeSlots(include.weaponMateriaSlots),
  };
}

function normalizeSlots(slots: boolean[] | undefined): boolean[] {
  return Array.from({ length: 8 }, (_, index) => slots?.[index] ?? true);
}

function setSlotIncluded(slots: boolean[] | undefined, slot: number, included: boolean): boolean[] {
  const next = Array.from({ length: 8 }, (_, index) => slots?.[index] ?? false);

  if (slot >= 0 && slot < next.length) {
    next[slot] = included;
  }

  return next;
}
