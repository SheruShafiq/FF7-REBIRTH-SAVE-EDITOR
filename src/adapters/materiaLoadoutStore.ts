import { saveAs } from "file-saver";

import { hasDesktopBridge } from "./fileAdapter";
import type { LoadoutMateriaContainer, LoadoutFieldSelection, MateriaLoadoutProfile } from "../core/model";

const STORAGE_KEY = "ff7rebirth.materiaLoadoutProfiles.v1";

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

  return parsed.profiles.filter(isProfile);
}

export function parseProfilesImport(contents: string, defaultProfileName = "Imported Loadout"): MateriaLoadoutProfile[] {
  const trimmed = contents.trim();

  if (!trimmed) {
    return [];
  }

  return trimmed.startsWith("{") ? parseProfilesJson(trimmed) : parseProfilesCsv(trimmed, defaultProfileName);
}

export function parseProfilesCsv(contents: string, defaultProfileName = "Imported Loadout"): MateriaLoadoutProfile[] {
  const rows = parseCsv(contents);
  const [header, ...data] = rows;
  const indexes = new Map(header.map((name, index) => [name, index]));
  const profiles = new Map<string, MateriaLoadoutProfile>();
  const now = new Date().toISOString();

  for (const row of data) {
    const profileId = cell(row, indexes, "profileId") || crypto.randomUUID();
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
      const rawValue = cell(row, indexes, "value");
      const value = rawValue === "" ? undefined : Number(rawValue);

      if (value !== undefined && Number.isFinite(value)) {
        profile.recipe[field] = value;
      }
      profile.recipe.include[field] = included ?? (value !== undefined && Number.isFinite(value));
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
        materiaId: Number(cell(row, indexes, "value") || 0xffffffff),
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

  return [...profiles.values()];
}

export function serializeProfilesCsv(profiles: MateriaLoadoutProfile[]): string {
  const rows = [
    ["profileId", "profileName", "characterId", "field", "container", "slot", "included", "value", "materiaIndex", "level", "ap", "name"],
  ];

  for (const profile of profiles) {
    const recipe = profile.recipe;
    const include = normalizeInclude(recipe.include);

    rows.push([profile.id, profile.name, String(recipe.characterId), "weapon", "", "", String(Boolean(include.weapon)), String(recipe.weapon ?? ""), "", "", "", ""]);
    rows.push([profile.id, profile.name, String(recipe.characterId), "armor", "", "", String(Boolean(include.armor)), String(recipe.armor ?? ""), "", "", "", ""]);
    rows.push([profile.id, profile.name, String(recipe.characterId), "accessory", "", "", String(Boolean(include.accessory)), String(recipe.accessory ?? ""), "", "", "", ""]);
    rows.push([profile.id, profile.name, String(recipe.characterId), "summon", "", "", String(Boolean(include.summon)), String(recipe.summon ?? ""), "", "", "", ""]);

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

function isProfile(value: unknown): value is MateriaLoadoutProfile {
  const candidate = value as MateriaLoadoutProfile;

  return Boolean(candidate && typeof candidate.id === "string" && typeof candidate.name === "string" && candidate.recipe);
}

function csvCell(value: string): string {
  if (!/[",\n]/u.test(value)) {
    return value;
  }

  return `"${value.replace(/"/gu, '""')}"`;
}

function parseCsv(contents: string): string[][] {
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
    } else if (char === ",") {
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

function optionalBoolean(value: string): boolean | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();

  if (normalized === "true" || normalized === "yes" || normalized === "1") {
    return true;
  }

  if (normalized === "false" || normalized === "no" || normalized === "0") {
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
