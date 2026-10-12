import type {
  CharacterLoadoutRecipe,
  LoadoutApplyConflict,
  LoadoutApplyPlan,
  LoadoutApplyResult,
  LoadoutConflictResolution,
  LoadoutFieldSelection,
  LoadoutGearConflict,
  LoadoutGearField,
  LoadoutMateriaContainer,
  MateriaLoadoutProfile,
  MateriaInventoryRecord,
  MateriaSlotRecipe,
} from "../../core/model";
import { getEquipmentMateriaSlotInfo, type EquipmentMateriaSlotInfo } from "./equipmentMateriaSlots";
import { characters, materiaList, materias } from "./resource";
import {
  CHARACTER_ACCESSORY_OFFSET as ACCESSORY_OFFSET,
  CHARACTER_ARMOR_OFFSET as ARMOR_OFFSET,
  CHARACTER_COUNT,
  CHARACTER_SUMMON_OFFSET as SUMMON_OFFSET,
  CHARACTER_WEAPON_OFFSET as WEAPON_OFFSET,
  EMPTY_SLOT as EMPTY,
  EQUIPMENT_MATERIA_SLOTS,
  ITEM_ID_SHIFT,
  ITEM_INDEX_SHIFT,
  ITEM_SLOTS,
  ITEM_TYPE_ACCESSORY,
  ITEM_TYPE_ARMOR,
  ITEM_TYPE_MATERIA,
  ITEM_TYPE_SHIFT,
  MATERIA_DATA_LENGTH,
  MATERIA_SLOTS,
  MATERIA_UNEQUIPPED,
  WEAPON_DATA_ID_SHIFT,
  WEAPON_DATA_INDEX_SHIFT,
  WEAPON_SLOTS,
  characterMateriaSlotOffset,
  characterOffset as layoutCharacterOffset,
  isSummonMateriaIndex,
  itemSlotOffset,
  materiaDataOffset,
  materiaDetailOffset,
  weaponDataOffset,
  weaponOwnerCharacter,
} from "./saveLayout";

interface MateriaInventoryEntry {
  ap: number;
  equippedBy: number;
  id: number;
  index: number;
  level: number;
  slot: number;
}

interface ApplyMateriaResolution {
  conflictId?: string;
  materiaId?: number;
  skipped: boolean;
  usedResolution?: LoadoutConflictResolution;
}

interface ReservedMateriaUse {
  characterId: number;
  container: LoadoutMateriaContainer;
  slot: number;
}

const DEFAULT_INCLUDE: Required<Pick<LoadoutFieldSelection, "armorMateria" | "summon" | "weaponMateria">> = {
  armorMateria: true,
  summon: true,
  weaponMateria: true,
};

export function getCharacterEquipmentSlotInfo(
  dataView: DataView,
  characterId: number,
  container: LoadoutMateriaContainer,
): EquipmentMateriaSlotInfo | undefined {
  const instanceId = readCharacterValue(dataView, characterId, container === "weapon" ? WEAPON_OFFSET : ARMOR_OFFSET);

  return getEquipmentMateriaSlotInfo(container, resolveEquipmentIndex(dataView, container, instanceId));
}

/** Catalogue index of the weapon/armor row with this instance id, or undefined. */
function resolveEquipmentIndex(dataView: DataView, container: LoadoutMateriaContainer, instanceId: number | undefined): number | undefined {
  if (instanceId === undefined || instanceId === EMPTY) {
    return undefined;
  }

  const entry = container === "weapon"
    ? scanWeaponInventory(dataView).get(instanceId)
    : scanGearItemInventory(dataView).get(instanceId);

  return entry && entry.index !== EMPTY ? entry.index : undefined;
}

export function getCharacterLoadout(dataView: DataView, characterId: number, include: LoadoutFieldSelection = DEFAULT_INCLUDE): CharacterLoadoutRecipe {
  const normalizedInclude = normalizeInclude(include);

  return {
    accessory: readCharacterValue(dataView, characterId, ACCESSORY_OFFSET),
    armor: readCharacterValue(dataView, characterId, ARMOR_OFFSET),
    armorMateria: readMateriaSlots(dataView, characterId, "armor"),
    characterId,
    include: normalizedInclude,
    summon: readCharacterValue(dataView, characterId, SUMMON_OFFSET),
    weapon: readCharacterValue(dataView, characterId, WEAPON_OFFSET),
    weaponMateria: readMateriaSlots(dataView, characterId, "weapon"),
  };
}

export function previewApplyLoadout(dataView: DataView, profile: MateriaLoadoutProfile, targets: number[]): LoadoutApplyPlan {
  const conflicts: LoadoutApplyConflict[] = [];
  const recipe = normalizeRecipe(profile.recipe);
  const inventory = scanMateriaInventory(dataView);
  const reserved = new Map<number, ReservedMateriaUse>();

  targets.forEach(assertCharacterId);

  const gearPlan = planGearAssignments(dataView, recipe, targets);

  for (const characterId of targets) {
    collectCapacityConflicts(dataView, profile.id, characterId, recipe, "weapon", conflicts);
    collectCapacityConflicts(dataView, profile.id, characterId, recipe, "armor", conflicts);

    for (const materia of includedMateriaSlots(recipe, "weapon")) {
      collectMateriaConflict(profile.id, characterId, materia, inventory, reserved, conflicts);
    }

    for (const materia of includedMateriaSlots(recipe, "armor")) {
      collectMateriaConflict(profile.id, characterId, materia, inventory, reserved, conflicts);
    }
  }

  return {
    conflicts,
    gearConflicts: gearPlan.conflicts,
    profileId: profile.id,
    targets,
    warnings: conflicts.filter((conflict) => conflict.severity === "warning"),
  };
}

export function getMateriaInventory(dataView: DataView): MateriaInventoryRecord[] {
  return scanMateriaInventory(dataView).map((entry) => ({
    ...entry,
    name: materiaName(entry.index),
  }));
}

export function applyLoadout(
  dataView: DataView,
  profile: MateriaLoadoutProfile,
  targets: number[],
  resolutions: Record<string, LoadoutConflictResolution> = {},
): LoadoutApplyResult {
  let applied = 0;
  let created = 0;
  let skipped = 0;
  const warnings: string[] = [];
  const recipe = normalizeRecipe(profile.recipe);
  const reserved = new Set<number>();

  // Validate everything that could throw before the first write.
  targets.forEach(assertCharacterId);
  [...recipe.weaponMateria, ...recipe.armorMateria].forEach((materia) => assertMateriaSlot(materia.slot));

  const gearPlan = planGearAssignments(dataView, recipe, targets);

  skipped += gearPlan.conflicts.length;

  for (const characterId of targets) {
    for (const assignment of gearPlan.assignments.filter((entry) => entry.characterId === characterId)) {
      writeCharacterValue(dataView, characterId, GEAR_FIELD_OFFSETS[assignment.field], assignment.instanceId);
      applied += 1;
    }

    for (const materia of includedMateriaSlots(recipe, "weapon")) {
      if (shouldSkipOverflowSlot(dataView, profile.id, characterId, recipe, materia, resolutions)) {
        skipped += 1;
        continue;
      }

      const resolution = resolveMateriaForApply(dataView, profile.id, characterId, materia, resolutions, reserved);

      if (resolution.skipped || resolution.materiaId === undefined) {
        skipped += 1;
        continue;
      }

      clearMateriaFromAllCharacters(dataView, resolution.materiaId);
      writeMateriaSlot(dataView, characterId, "weapon", materia.slot, resolution.materiaId);
      if (resolution.materiaId !== EMPTY) {
        markMateriaEquippedBy(dataView, resolution.materiaId, characterId);
        reserved.add(resolution.materiaId);
      }
      applied += 1;

      if (resolution.usedResolution === "auto-create") {
        created += 1;
      }
    }

    for (const materia of includedMateriaSlots(recipe, "armor")) {
      if (shouldSkipOverflowSlot(dataView, profile.id, characterId, recipe, materia, resolutions)) {
        skipped += 1;
        continue;
      }

      const resolution = resolveMateriaForApply(dataView, profile.id, characterId, materia, resolutions, reserved);

      if (resolution.skipped || resolution.materiaId === undefined) {
        skipped += 1;
        continue;
      }

      clearMateriaFromAllCharacters(dataView, resolution.materiaId);
      writeMateriaSlot(dataView, characterId, "armor", materia.slot, resolution.materiaId);
      if (resolution.materiaId !== EMPTY) {
        markMateriaEquippedBy(dataView, resolution.materiaId, characterId);
        reserved.add(resolution.materiaId);
      }
      applied += 1;

      if (resolution.usedResolution === "auto-create") {
        created += 1;
      }
    }
  }

  recomputeMateriaEquippedBy(dataView);

  if (targets.some((characterId) => hasUnknownCapacity(dataView, characterId, recipe, "weapon") || hasUnknownCapacity(dataView, characterId, recipe, "armor"))) {
    warnings.push("Some selected gear still has unmapped materia slot capacity; verify those builds in-game.");
  }

  if (gearPlan.conflicts.length) {
    warnings.push(`${gearPlan.conflicts.length} gear assignment${gearPlan.conflicts.length === 1 ? " was" : "s were"} skipped: ${gearPlan.conflicts.map((conflict) => conflict.message).join(" ")}`);
  }

  return {
    applied,
    created,
    gearConflicts: gearPlan.conflicts,
    skipped,
    warnings,
  };
}

// ─── Gear (weapon / armor / accessory / summon) validation ────────────────────

const GEAR_FIELDS: readonly LoadoutGearField[] = ["weapon", "armor", "accessory", "summon"];

const GEAR_FIELD_OFFSETS: Record<LoadoutGearField, number> = {
  accessory: ACCESSORY_OFFSET,
  armor: ARMOR_OFFSET,
  summon: SUMMON_OFFSET,
  weapon: WEAPON_OFFSET,
};

interface GearAssignment {
  characterId: number;
  field: LoadoutGearField;
  instanceId: number;
}

interface GearInventoryEntry {
  index: number;
}

/**
 * Decides which recipe gear writes are safe for each target, in target order.
 * Gear fields hold unique *instance ids*, so a write is skipped (and reported)
 * when the instance does not exist in this save, is the wrong kind of gear, is
 * a weapon for another character, or is already held by / planned for a
 * different character. A target that already holds the instance keeps it.
 */
function planGearAssignments(
  dataView: DataView,
  recipe: CharacterLoadoutRecipe,
  targets: readonly number[],
): { assignments: GearAssignment[]; conflicts: LoadoutGearConflict[] } {
  const assignments: GearAssignment[] = [];
  const conflicts: LoadoutGearConflict[] = [];
  const requested = GEAR_FIELDS
    .filter((field) => recipe.include[field] && recipe[field] !== undefined)
    .map((field) => ({ field, instanceId: recipe[field]! }));

  if (!requested.length) {
    return { assignments, conflicts };
  }

  const weapons = scanWeaponInventory(dataView);
  const gearItems = scanGearItemInventory(dataView);
  const materiaById = new Map(scanMateriaInventory(dataView).map((entry) => [entry.id, entry]));
  // Simulated equipment state so later targets see earlier assignments.
  const equipped = new Map<string, number>();
  const holderOf = (field: LoadoutGearField, instanceId: number, except: number): number | undefined => {
    for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
      if (characterId === except) continue;
      const value = equipped.get(`${characterId}:${field}`) ?? readCharacterValue(dataView, characterId, GEAR_FIELD_OFFSETS[field]);
      if (value === instanceId) return characterId;
    }
    return undefined;
  };

  for (const characterId of targets) {
    for (const { field, instanceId } of requested) {
      const conflict = (reason: LoadoutGearConflict["reason"], message: string, currentOwner?: number) => {
        conflicts.push({ characterId, currentOwner, field, instanceId, message, reason });
      };

      if (instanceId === EMPTY) {
        if (field === "weapon") {
          conflict("empty-weapon", `${characterName(characterId)} must keep a weapon equipped; the empty weapon in this loadout was skipped.`);
          continue;
        }
      } else {
        const kindProblem = gearKindProblem(field, instanceId, characterId, weapons, gearItems, materiaById);

        if (kindProblem) {
          conflict(kindProblem.reason, `${characterName(characterId)} ${field}: ${kindProblem.message}`);
          continue;
        }

        const current = equipped.get(`${characterId}:${field}`) ?? readCharacterValue(dataView, characterId, GEAR_FIELD_OFFSETS[field]);
        const holder = current === instanceId ? undefined : holderOf(field, instanceId, characterId);

        if (holder !== undefined) {
          conflict(
            "in-use",
            `${characterName(characterId)} ${field}: ${toHex(instanceId)} is already equipped by ${characterName(holder)}, so it was not assigned twice.`,
            holder,
          );
          continue;
        }
      }

      equipped.set(`${characterId}:${field}`, instanceId);
      assignments.push({ characterId, field, instanceId });
    }
  }

  return { assignments, conflicts };
}

function gearKindProblem(
  field: LoadoutGearField,
  instanceId: number,
  characterId: number,
  weapons: Map<number, GearInventoryEntry>,
  gearItems: Map<number, GearInventoryEntry & { type: number }>,
  materiaById: Map<number, MateriaInventoryEntry>,
): { message: string; reason: LoadoutGearConflict["reason"] } | undefined {
  if (field === "weapon") {
    const weapon = weapons.get(instanceId);

    if (!weapon) {
      return { message: `weapon ${toHex(instanceId)} is not in this save's inventory.`, reason: "missing" };
    }

    const owner = weaponOwnerCharacter(weapon.index);

    if (owner !== characterId) {
      return {
        message: `weapon ${toHex(instanceId)} can only be equipped by ${owner === undefined ? "an unknown character" : characterName(owner)}.`,
        reason: "wrong-character",
      };
    }

    return undefined;
  }

  if (field === "summon") {
    const materia = materiaById.get(instanceId);

    if (!materia) {
      return { message: `summon materia ${toHex(instanceId)} is not in this save's inventory.`, reason: "missing" };
    }

    return isSummonMateriaIndex(materia.index)
      ? undefined
      : { message: `${materiaName(materia.index)} is not a summon materia.`, reason: "wrong-kind" };
  }

  const expectedType = field === "armor" ? ITEM_TYPE_ARMOR : ITEM_TYPE_ACCESSORY;
  const item = gearItems.get(instanceId);

  if (!item) {
    return { message: `${field} ${toHex(instanceId)} is not in this save's inventory.`, reason: "missing" };
  }

  return item.type === expectedType
    ? undefined
    : { message: `${toHex(instanceId)} is not ${field === "armor" ? "an armor" : "an accessory"} item.`, reason: "wrong-kind" };
}

/** Weapon rows keyed by instance id. */
function scanWeaponInventory(dataView: DataView): Map<number, GearInventoryEntry> {
  const entries = new Map<number, GearInventoryEntry>();

  for (let slot = 0; slot < WEAPON_SLOTS; slot += 1) {
    const offset = weaponDataOffset(slot);
    const index = dataView.getUint32(offset + WEAPON_DATA_INDEX_SHIFT, true);

    if (index !== EMPTY) {
      entries.set(dataView.getUint32(offset + WEAPON_DATA_ID_SHIFT, true), { index });
    }
  }

  return entries;
}

/** Armor and accessory rows from the generic item table keyed by instance id. */
function scanGearItemInventory(dataView: DataView): Map<number, GearInventoryEntry & { type: number }> {
  const entries = new Map<number, GearInventoryEntry & { type: number }>();

  for (let slot = 0; slot < ITEM_SLOTS; slot += 1) {
    const offset = itemSlotOffset(slot);
    const index = dataView.getUint32(offset + ITEM_INDEX_SHIFT, true);
    const type = dataView.getUint8(offset + ITEM_TYPE_SHIFT);

    if (index !== EMPTY && (type === ITEM_TYPE_ARMOR || type === ITEM_TYPE_ACCESSORY)) {
      entries.set(dataView.getUint32(offset + ITEM_ID_SHIFT, true), { index, type });
    }
  }

  return entries;
}

export function normalizeInclude(include: LoadoutFieldSelection): LoadoutFieldSelection {
  return {
    accessory: Boolean(include.accessory),
    armor: Boolean(include.armor),
    armorMateria: include.armorMateria ?? DEFAULT_INCLUDE.armorMateria,
    armorMateriaSlots: normalizeSlotInclude(include.armorMateriaSlots),
    summon: include.summon ?? DEFAULT_INCLUDE.summon,
    weapon: Boolean(include.weapon),
    weaponMateria: include.weaponMateria ?? DEFAULT_INCLUDE.weaponMateria,
    weaponMateriaSlots: normalizeSlotInclude(include.weaponMateriaSlots),
  };
}

export function characterName(characterId: number): string {
  return characters[characterId] || `Character ${characterId}`;
}

export function materiaName(index: number | undefined): string {
  if (index === undefined || index === EMPTY) {
    return "-";
  }

  return materias[index] || `Materia ${toHex(index)}`;
}

function readMateriaSlots(dataView: DataView, characterId: number, container: LoadoutMateriaContainer): MateriaSlotRecipe[] {
  const inventoryById = new Map(scanMateriaInventory(dataView).map((entry) => [entry.id, entry]));

  return Array.from({ length: EQUIPMENT_MATERIA_SLOTS }, (_, slot) => {
    const materiaId = readMateriaSlot(dataView, characterId, container, slot);
    const entry = inventoryById.get(materiaId);

    return {
      ap: entry?.ap,
      container,
      level: entry?.level,
      materiaId,
      materiaIndex: entry?.index,
      name: entry ? materiaName(entry.index) : materiaId === EMPTY ? "-" : `Missing materia ${toHex(materiaId)}`,
      slot,
    };
  });
}

function collectCapacityConflicts(
  dataView: DataView,
  profileId: string,
  characterId: number,
  recipe: CharacterLoadoutRecipe,
  container: LoadoutMateriaContainer,
  conflicts: LoadoutApplyConflict[],
): void {
  const materiaSlots = includedMateriaSlots(recipe, container).filter((slot) => slot.materiaId !== EMPTY);

  if (!materiaSlots.length) {
    return;
  }

  const slotInfo = getTargetEquipmentSlotInfo(dataView, characterId, recipe, container);

  if (!slotInfo) {
    conflicts.push(unverifiedCapacityConflict(profileId, characterId, container));
    return;
  }

  const overflow = materiaSlots.filter((materia) => materia.slot >= slotInfo.totalSlots);

  if (overflow.length) {
    conflicts.push(overflowCapacityConflict(profileId, characterId, container, slotInfo, overflow));
  }
}

function collectMateriaConflict(
  profileId: string,
  characterId: number,
  materia: MateriaSlotRecipe,
  inventory: MateriaInventoryEntry[],
  reserved: Map<number, ReservedMateriaUse>,
  conflicts: LoadoutApplyConflict[],
): void {
  if (materia.materiaId === EMPTY) {
    return;
  }

  const exact = inventory.find((entry) => entry.id === materia.materiaId);
  const conflictBase = {
    characterId,
    container: materia.container,
    id: conflictId(profileId, characterId, materia),
    materia,
    slot: materia.slot,
  };

  if (!exact) {
    conflicts.push({
      ...conflictBase,
      message: `${slotLabel(materia)} needs ${materia.name || "materia"}, but that exact materia instance is not in this save.`,
      severity: "blocking",
      type: "missing-materia",
    });
    return;
  }

  const reservedUse = reserved.get(exact.id);

  if (reservedUse) {
    conflicts.push({
      ...conflictBase,
      currentOwner: reservedUse.characterId,
      message: `${slotLabel(materia)} uses ${materia.name || materiaName(exact.index)}, already planned for ${characterName(reservedUse.characterId)} ${reservedUse.container} slot ${reservedUse.slot + 1}.`,
      severity: "blocking",
      type: "materia-in-use",
    });
    return;
  }

  if (exact.equippedBy !== MATERIA_UNEQUIPPED && exact.equippedBy !== characterId) {
    conflicts.push({
      ...conflictBase,
      currentOwner: exact.equippedBy,
      message: `${slotLabel(materia)} uses ${materia.name || materiaName(exact.index)}, currently equipped by ${characterName(exact.equippedBy)}.`,
      severity: "blocking",
      type: "materia-in-use",
    });
    return;
  }

  reserved.set(exact.id, {
    characterId,
    container: materia.container,
    slot: materia.slot,
  });
}

function resolveMateriaForApply(
  dataView: DataView,
  profileId: string,
  characterId: number,
  materia: MateriaSlotRecipe,
  resolutions: Record<string, LoadoutConflictResolution>,
  reserved: Set<number>,
): ApplyMateriaResolution {
  if (materia.materiaId === EMPTY) {
    return { materiaId: EMPTY, skipped: false };
  }

  const inventory = scanMateriaInventory(dataView);
  const exact = inventory.find((entry) => entry.id === materia.materiaId);
  const id = conflictId(profileId, characterId, materia);
  const requestedResolution = resolutions[id];

  if (exact && !reserved.has(exact.id) && (exact.equippedBy === MATERIA_UNEQUIPPED || exact.equippedBy === characterId)) {
    return { materiaId: exact.id, skipped: false };
  }

  if (requestedResolution === "skip") {
    return { conflictId: id, skipped: true, usedResolution: "skip" };
  }

  if (requestedResolution === "replace" && exact && !reserved.has(exact.id)) {
    return { conflictId: id, materiaId: exact.id, skipped: false, usedResolution: "replace" };
  }

  if (requestedResolution === "auto-create") {
    const created = createMateria(dataView, materia);

    return created === undefined
      ? { conflictId: id, skipped: true, usedResolution: "auto-create" }
      : { conflictId: id, materiaId: created.id, skipped: false, usedResolution: "auto-create" };
  }

  const excluded = new Set(reserved);

  if (exact) {
    excluded.add(exact.id);
  }

  const match = findBestMateriaMatch(inventory, materia, characterId, excluded);

  if (match) {
    return { conflictId: id, materiaId: match.id, skipped: false, usedResolution: "best-match" };
  }

  return { conflictId: id, skipped: true, usedResolution: requestedResolution || "best-match" };
}

function findBestMateriaMatch(
  inventory: MateriaInventoryEntry[],
  materia: MateriaSlotRecipe,
  characterId: number,
  excludedIds: Set<number>,
): MateriaInventoryEntry | undefined {
  if (materia.materiaIndex === undefined || materia.materiaIndex === EMPTY) {
    return undefined;
  }

  return inventory
    .filter((entry) => (
      !excludedIds.has(entry.id)
      && entry.index === materia.materiaIndex
    ))
    .toSorted((a, b) => {
      const desiredLevel = materia.level ?? 1;
      const desiredAp = materia.ap ?? 0;
      const aMeets = a.level >= desiredLevel && a.ap >= desiredAp ? 1 : 0;
      const bMeets = b.level >= desiredLevel && b.ap >= desiredAp ? 1 : 0;
      const aOwnership = materiaOwnershipRank(a.equippedBy, characterId);
      const bOwnership = materiaOwnershipRank(b.equippedBy, characterId);

      return bMeets - aMeets || aOwnership - bOwnership || b.level - a.level || b.ap - a.ap || a.slot - b.slot;
    })[0];
}

function materiaOwnershipRank(equippedBy: number, characterId: number): number {
  if (equippedBy === characterId) {
    return 0;
  }

  if (equippedBy === MATERIA_UNEQUIPPED) {
    return 1;
  }

  return 2;
}

function createMateria(dataView: DataView, materia: MateriaSlotRecipe): MateriaInventoryEntry | undefined {
  if (materia.materiaIndex === undefined || materia.materiaIndex === EMPTY) {
    return undefined;
  }

  const slot = findEmptyMateriaInventorySlot(dataView);

  if (slot === -1) {
    return undefined;
  }

  const detailOffset = materiaDetailOffset(slot);
  const dataOffset = materiaDataOffset(slot);
  let id = dataView.getUint32(detailOffset + 0x4, true);

  if (id === EMPTY) {
    id = nextMateriaRecordId(dataView);
    dataView.setUint32(detailOffset + 0x4, id, true);
  }

  const level = clamp(materia.level ?? levelForMateria(materia.materiaIndex, materia.ap ?? 0), 1, maxLevelForMateria(materia.materiaIndex));
  const ap = materia.ap ?? apForLevel(materia.materiaIndex, level);

  dataView.setUint8(detailOffset + 0x2, ITEM_TYPE_MATERIA);
  dataView.setUint32(detailOffset + 0x8, materia.materiaIndex, true);
  dataView.setUint32(detailOffset + 0xc, 1, true);
  dataView.setUint32(detailOffset + 0x10, nextMateriaOrder(dataView), true);
  dataView.setUint32(dataOffset, id, true);
  dataView.setUint32(dataOffset + 0x4, materia.materiaIndex, true);
  dataView.setUint32(dataOffset + 0x8, ap, true);
  dataView.setUint8(dataOffset + 0x10, level);
  dataView.setUint8(dataOffset + 0x11, MATERIA_UNEQUIPPED);

  return {
    ap,
    equippedBy: MATERIA_UNEQUIPPED,
    id,
    index: materia.materiaIndex,
    level,
    slot,
  };
}

function scanMateriaInventory(dataView: DataView): MateriaInventoryEntry[] {
  const entries: MateriaInventoryEntry[] = [];

  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    const dataOffset = materiaDataOffset(slot);

    if (dataOffset + MATERIA_DATA_LENGTH > dataView.byteLength) {
      break;
    }

    const index = dataView.getUint32(dataOffset + 0x4, true);

    if (index === EMPTY) {
      continue;
    }

    entries.push({
      ap: dataView.getUint32(dataOffset + 0x8, true),
      equippedBy: dataView.getUint8(dataOffset + 0x11),
      id: dataView.getUint32(dataOffset, true),
      index,
      level: dataView.getUint8(dataOffset + 0x10),
      slot,
    });
  }

  return entries;
}

function recomputeMateriaEquippedBy(dataView: DataView): void {
  const inventoryById = new Map(scanMateriaInventory(dataView).map((entry) => [entry.id, entry]));

  for (const entry of inventoryById.values()) {
    dataView.setUint8(materiaDataOffset(entry.slot) + 0x11, MATERIA_UNEQUIPPED);
  }

  for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
    for (const container of ["weapon", "armor"] as const) {
      for (let slot = 0; slot < EQUIPMENT_MATERIA_SLOTS; slot += 1) {
        const materiaId = readMateriaSlot(dataView, characterId, container, slot);
        const entry = inventoryById.get(materiaId);

        if (entry) {
          dataView.setUint8(materiaDataOffset(entry.slot) + 0x11, characterId);
        }
      }
    }
  }
}

function markMateriaEquippedBy(dataView: DataView, materiaId: number, characterId: number): void {
  const entry = scanMateriaInventory(dataView).find((record) => record.id === materiaId);

  if (entry) {
    dataView.setUint8(materiaDataOffset(entry.slot) + 0x11, characterId);
  }
}

function clearMateriaFromAllCharacters(dataView: DataView, materiaId: number): void {
  if (materiaId === EMPTY) {
    return;
  }

  for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
    for (const container of ["weapon", "armor"] as const) {
      for (let slot = 0; slot < EQUIPMENT_MATERIA_SLOTS; slot += 1) {
        if (readMateriaSlot(dataView, characterId, container, slot) === materiaId) {
          writeMateriaSlot(dataView, characterId, container, slot, EMPTY);
        }
      }
    }
  }
}

function normalizeRecipe(recipe: CharacterLoadoutRecipe): CharacterLoadoutRecipe {
  return {
    ...recipe,
    include: normalizeInclude(recipe.include),
  };
}

function includedMateriaSlots(recipe: CharacterLoadoutRecipe, container: LoadoutMateriaContainer): MateriaSlotRecipe[] {
  const slots = container === "weapon" ? recipe.weaponMateria : recipe.armorMateria;

  return slots.filter((slot) => isSlotIncluded(recipe.include, container, slot.slot));
}

function hasIncludedMateria(recipe: CharacterLoadoutRecipe, container: LoadoutMateriaContainer): boolean {
  return includedMateriaSlots(recipe, container).some((slot) => slot.materiaId !== EMPTY);
}

function shouldSkipOverflowSlot(
  dataView: DataView,
  profileId: string,
  characterId: number,
  recipe: CharacterLoadoutRecipe,
  materia: MateriaSlotRecipe,
  resolutions: Record<string, LoadoutConflictResolution>,
): boolean {
  if (materia.materiaId === EMPTY || resolutions[capacityConflictId(profileId, characterId, materia.container)] !== "skip") {
    return false;
  }

  const slotInfo = getTargetEquipmentSlotInfo(dataView, characterId, recipe, materia.container);

  return Boolean(slotInfo && materia.slot >= slotInfo.totalSlots);
}

function hasUnknownCapacity(
  dataView: DataView,
  characterId: number,
  recipe: CharacterLoadoutRecipe,
  container: LoadoutMateriaContainer,
): boolean {
  return hasIncludedMateria(recipe, container) && !getTargetEquipmentSlotInfo(dataView, characterId, recipe, container);
}

function getTargetEquipmentSlotInfo(
  dataView: DataView,
  characterId: number,
  recipe: CharacterLoadoutRecipe,
  container: LoadoutMateriaContainer,
): EquipmentMateriaSlotInfo | undefined {
  // Equipment fields hold instance ids; capacity is keyed by catalogue index.
  const instanceId = targetEquipmentInstance(dataView, characterId, recipe, container);

  return getEquipmentMateriaSlotInfo(container, resolveEquipmentIndex(dataView, container, instanceId));
}

function targetEquipmentInstance(
  dataView: DataView,
  characterId: number,
  recipe: CharacterLoadoutRecipe,
  container: LoadoutMateriaContainer,
): number {
  if (container === "weapon") {
    return recipe.include.weapon && recipe.weapon !== undefined
      ? recipe.weapon
      : readCharacterValue(dataView, characterId, WEAPON_OFFSET);
  }

  return recipe.include.armor && recipe.armor !== undefined
    ? recipe.armor
    : readCharacterValue(dataView, characterId, ARMOR_OFFSET);
}

function isSlotIncluded(include: LoadoutFieldSelection, container: LoadoutMateriaContainer, slot: number): boolean {
  if (container === "weapon") {
    return Boolean(include.weaponMateria && (include.weaponMateriaSlots?.[slot] ?? true));
  }

  return Boolean(include.armorMateria && (include.armorMateriaSlots?.[slot] ?? true));
}

function readCharacterValue(dataView: DataView, characterId: number, offset: number): number {
  return dataView.getUint32(characterOffset(characterId, offset), true);
}

function assertCharacterId(characterId: number): void {
  if (!Number.isInteger(characterId) || characterId < 0 || characterId >= CHARACTER_COUNT) {
    throw new RangeError(`Unknown character id: ${characterId}`);
  }
}

function writeCharacterValue(dataView: DataView, characterId: number, offset: number, value: number): void {
  dataView.setUint32(characterOffset(characterId, offset), value, true);
}

function readMateriaSlot(dataView: DataView, characterId: number, container: LoadoutMateriaContainer, slot: number): number {
  return dataView.getUint32(characterMateriaSlotOffset(characterId, container, slot), true);
}

function writeMateriaSlot(dataView: DataView, characterId: number, container: LoadoutMateriaContainer, slot: number, materiaId: number): void {
  assertMateriaSlot(slot);
  dataView.setUint32(characterMateriaSlotOffset(characterId, container, slot), materiaId, true);
}

function assertMateriaSlot(slot: number): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= EQUIPMENT_MATERIA_SLOTS) {
    throw new RangeError(`Materia slot ${slot} is outside 0-${EQUIPMENT_MATERIA_SLOTS - 1}.`);
  }
}

function characterOffset(characterId: number, offset: number): number {
  assertCharacterId(characterId);

  return layoutCharacterOffset(characterId, offset);
}

function normalizeSlotInclude(slots: boolean[] | undefined): boolean[] {
  return Array.from({ length: EQUIPMENT_MATERIA_SLOTS }, (_, index) => slots?.[index] ?? true);
}

function findEmptyMateriaInventorySlot(dataView: DataView): number {
  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    if (dataView.getUint32(materiaDataOffset(slot) + 0x4, true) === EMPTY) {
      return slot;
    }
  }

  return -1;
}

function nextMateriaRecordId(dataView: DataView): number {
  return scanMateriaInventory(dataView).reduce((max, entry) => Math.max(max, entry.id), 0) + 1;
}

function nextMateriaOrder(dataView: DataView): number {
  let order = 0;

  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    order = Math.max(order, dataView.getUint32(materiaDetailOffset(slot) + 0x10, true));
  }

  return order + 1;
}

function levelForMateria(materiaIndex: number, ap: number): number {
  const materia = materiaList.find((entry) => entry.index === materiaIndex);

  if (!materia) {
    return 1;
  }

  let level = 1;

  for (let index = 0; index < materia.ap.length; index += 1) {
    if (ap >= materia.ap[index]) {
      level = index + 1;
    }
  }

  return level;
}

function maxLevelForMateria(materiaIndex: number): number {
  return materiaList.find((entry) => entry.index === materiaIndex)?.ap.length ?? 1;
}

function apForLevel(materiaIndex: number, level: number): number {
  const materia = materiaList.find((entry) => entry.index === materiaIndex);

  return materia?.ap[level - 1] ?? 0;
}

function unverifiedCapacityConflict(profileId: string, characterId: number, container: LoadoutMateriaContainer): LoadoutApplyConflict {
  return {
    characterId,
    container,
    id: capacityConflictId(profileId, characterId, container),
    message: `${characterName(characterId)} ${container} materia capacity is not verified for the selected gear. Overflow slots may be ignored by the game.`,
    severity: "warning",
    type: "unverified-capacity",
  };
}

function overflowCapacityConflict(
  profileId: string,
  characterId: number,
  container: LoadoutMateriaContainer,
  slotInfo: EquipmentMateriaSlotInfo,
  overflow: MateriaSlotRecipe[],
): LoadoutApplyConflict {
  const slots = overflow.map((materia) => materia.slot + 1).join(", ");

  return {
    characterId,
    container,
    id: capacityConflictId(profileId, characterId, container),
    message: `${characterName(characterId)} ${container} gear (${slotInfo.name}) has ${slotInfo.totalSlots} materia slot${slotInfo.totalSlots === 1 ? "" : "s"} (${slotInfo.displayPattern || "none"}). Recipe slot${overflow.length === 1 ? "" : "s"} ${slots} would overflow.`,
    severity: "warning",
    type: "overflow-capacity",
  };
}

function capacityConflictId(profileId: string, characterId: number, container: LoadoutMateriaContainer): string {
  return `${profileId}:${characterId}:${container}:capacity`;
}

function conflictId(profileId: string, characterId: number, materia: MateriaSlotRecipe): string {
  return `${profileId}:${characterId}:${materia.container}:${materia.slot}:${materia.materiaId}`;
}

function slotLabel(materia: MateriaSlotRecipe): string {
  return `${materia.container === "weapon" ? "Weapon" : "Armor"} materia slot ${materia.slot + 1}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toHex(value: number): string {
  return `0x${value.toString(16)}`;
}
