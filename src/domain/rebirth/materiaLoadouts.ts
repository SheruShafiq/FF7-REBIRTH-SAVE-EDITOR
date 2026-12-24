import type {
  CharacterLoadoutRecipe,
  LoadoutApplyConflict,
  LoadoutApplyPlan,
  LoadoutApplyResult,
  LoadoutCharacterChange,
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
import {
  findEquipmentRowById,
  resolveEquipmentTypeIndex,
  scanEquipmentInventory,
  type EquipmentInventoryRow,
} from "./equipmentInventory";
import { MATERIA_PLACES } from "./inventoryRows";
import { characters, itemList, materiaList, materias, weapons } from "./resource";
import {
  CHARACTER_ACCESSORY_OFFSET as ACCESSORY_OFFSET,
  CHARACTER_ARMOR_OFFSET as ARMOR_OFFSET,
  CHARACTER_COUNT,
  CHARACTER_SUMMON_OFFSET as SUMMON_OFFSET,
  CHARACTER_WEAPON_OFFSET as WEAPON_OFFSET,
  EMPTY_SLOT as EMPTY,
  EQUIPMENT_MATERIA_SLOTS,
  ITEM_TYPE_ACCESSORY,
  ITEM_TYPE_ARMOR,
  ITEM_TYPE_MATERIA,
  MATERIA_DATA_LENGTH,
  MATERIA_SLOTS,
  MATERIA_UNEQUIPPED,
  characterMateriaSlotOffset,
  characterOffset as layoutCharacterOffset,
  isSummonMateriaIndex,
  materiaDataOffset,
  materiaDetailOffset,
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

const MATERIA_CONTAINERS = ["weapon", "armor"] as const;

const DEFAULT_INCLUDE: Required<Pick<LoadoutFieldSelection, "armorMateria" | "summon" | "weaponMateria">> = {
  armorMateria: true,
  summon: true,
  weaponMateria: true,
};

const UNEQUIPPED_SLOT_INFO: EquipmentMateriaSlotInfo = {
  displayPattern: "none",
  equipmentIndex: EMPTY,
  groupPattern: [],
  linkedPairs: 0,
  name: "Unequipped",
  totalSlots: 0,
  unlinkedSlots: 0,
};

const itemByIndex = new Map(itemList.map((item) => [item.index, item]));

export function getCharacterEquipmentSlotInfo(
  dataView: DataView,
  characterId: number,
  container: LoadoutMateriaContainer,
): EquipmentMateriaSlotInfo | undefined {
  const instanceId = readCharacterValue(dataView, characterId, container === "weapon" ? WEAPON_OFFSET : ARMOR_OFFSET);
  if (instanceId === EMPTY) {
    return UNEQUIPPED_SLOT_INFO;
  }

  return getEquipmentMateriaSlotInfo(
    container,
    resolveEquipmentTypeIndex(dataView, container === "weapon" ? "weapon" : "item", instanceId),
  );
}

export function getCharacterLoadout(dataView: DataView, characterId: number, include: LoadoutFieldSelection = DEFAULT_INCLUDE): CharacterLoadoutRecipe {
  const normalizedInclude = normalizeInclude(include);
  const itemRows = scanEquipmentInventory(dataView, "item");
  const weaponRows = scanEquipmentInventory(dataView, "weapon");
  const materiaRows = scanMateriaInventory(dataView);
  const accessory = readCharacterValue(dataView, characterId, ACCESSORY_OFFSET);
  const armor = readCharacterValue(dataView, characterId, ARMOR_OFFSET);
  const summon = readCharacterValue(dataView, characterId, SUMMON_OFFSET);
  const weapon = readCharacterValue(dataView, characterId, WEAPON_OFFSET);

  return {
    accessory,
    accessoryIndex: findEquipmentRowById(itemRows, accessory)?.typeIndex,
    armor,
    armorIndex: findEquipmentRowById(itemRows, armor)?.typeIndex,
    armorMateria: readMateriaSlots(dataView, characterId, "armor", materiaRows),
    characterId,
    include: normalizedInclude,
    summon,
    summonIndex: summon === EMPTY ? undefined : materiaRows.find((entry) => entry.id === summon)?.index,
    weapon,
    weaponIndex: findEquipmentRowById(weaponRows, weapon)?.typeIndex,
    weaponMateria: readMateriaSlots(dataView, characterId, "weapon", materiaRows),
  };
}

/** Everything a loadout can touch (characters, items, weapons, materia) ends here. */
const LOADOUT_BYTES = materiaDataOffset(MATERIA_SLOTS);

/**
 * What applying would do: the points that need a choice, and, from a trial run on a
 * copy, every gear and materia change for every character, targets or not.
 */
export function previewApplyLoadout(
  dataView: DataView,
  profile: MateriaLoadoutProfile,
  targets: number[],
  resolutions: Record<string, LoadoutConflictResolution> = {},
): LoadoutApplyPlan {
  const conflicts: LoadoutApplyConflict[] = [];
  const recipe = normalizeRecipe(profile.recipe);
  const inventory = scanMateriaInventory(dataView);
  const reserved = new Map<number, ReservedMateriaUse>();

  targets.forEach(assertCharacterId);

  const gearPlan = planGearAssignments(dataView, recipe, targets, resolutions);

  for (const characterId of targets) {
    for (const container of MATERIA_CONTAINERS) {
      collectCapacityConflicts(dataView, profile.id, characterId, recipe, container, gearPlan, conflicts);

      const { limit } = plannedCapacity(dataView, characterId, container, gearPlan);

      for (const materia of includedMateriaSlots(recipe, container)) {
        if (materia.slot < limit) {
          collectMateriaConflict(profile.id, characterId, materia, inventory, reserved, conflicts);
        }
      }
    }
  }

  const trial = new DataView(dataView.buffer.slice(dataView.byteOffset, dataView.byteOffset + LOADOUT_BYTES));
  applyLoadout(trial, profile, targets, resolutions);

  return {
    changes: describeChanges(dataView, trial, targets),
    conflicts,
    gearConflicts: gearPlan.conflicts,
    profileId: profile.id,
    targets,
    warnings: conflicts.filter((conflict) => conflict.severity === "warning"),
  };
}

function describeChanges(before: DataView, after: DataView, targets: readonly number[]): LoadoutCharacterChange[] {
  const changes: LoadoutCharacterChange[] = [];

  for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
    const equipment = [
      ...Object.values(GEAR_FIELD_OFFSETS).map((field) => layoutCharacterOffset(characterId, field)),
      ...MATERIA_PLACES.filter((place) => place.characterId === characterId).map((place) => place.offset),
    ];

    if (equipment.every((offset) => before.getUint32(offset, true) === after.getUint32(offset, true))) continue;

    const from = getCharacterLoadout(before, characterId);
    const to = getCharacterLoadout(after, characterId);
    const gear = GEAR_FIELDS
      .filter((field) => from[field] !== to[field])
      .map((field) => ({
        field,
        from: gearTypeName(field, recipeGearTypeIndex(from, field)),
        to: gearTypeName(field, recipeGearTypeIndex(to, field)),
      }));
    const worn = (recipe: CharacterLoadoutRecipe) => [...recipe.weaponMateria, ...recipe.armorMateria]
      .filter((slot) => slot.materiaId !== EMPTY);
    const minus = (these: MateriaSlotRecipe[], those: MateriaSlotRecipe[]) => these
      .filter((slot) => !those.some((other) => other.materiaId === slot.materiaId))
      .map((slot) => ({ level: slot.level, name: slot.name ?? "-" }));
    const gained = minus(worn(to), worn(from));
    const lost = minus(worn(from), worn(to));

    if (gear.length || gained.length || lost.length) {
      changes.push({ characterId, gained, gear, isTarget: targets.includes(characterId), lost });
    }
  }

  return changes.toSorted((a, b) => Number(b.isTarget) - Number(a.isTarget));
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
  const words = new Uint32Array(dataView.buffer, dataView.byteOffset, LOADOUT_BYTES / 4);
  const before = words.slice();

  // Validate everything that could throw before the first write.
  targets.forEach(assertCharacterId);
  [...recipe.weaponMateria, ...recipe.armorMateria].forEach((materia) => assertMateriaSlot(materia.slot));

  const wornBefore = wornMateria(dataView);
  const gearPlan = planGearAssignments(dataView, recipe, targets, resolutions);
  const inventory = scanMateriaInventory(dataView);
  const wanted = new Set(
    MATERIA_CONTAINERS.flatMap((container) => includedMateriaSlots(recipe, container))
      .map((materia) => findRequestedMateria(inventory, materia)?.id)
      .filter((id) => id !== undefined),
  );
  const uncertain = targets.some((characterId) => MATERIA_CONTAINERS.some((container) =>
    hasIncludedMateria(recipe, container) && !plannedCapacity(dataView, characterId, container, gearPlan).certain));

  skipped += gearPlan.conflicts.length;

  for (const assignment of gearPlan.assignments) {
    const { characterId, field, instanceId } = assignment;
    const changed = readCharacterValue(dataView, characterId, GEAR_FIELD_OFFSETS[field]) !== instanceId;

    writeCharacterValue(dataView, characterId, GEAR_FIELD_OFFSETS[field], instanceId);
    applied += 1;

    // An odd save can hold a summon in a weapon or armor slot; it must not be in two places.
    if (changed && field === "summon") {
      clearMateriaFromSockets(dataView, instanceId);
    }

    // New gear with fewer slots: free what sat in the slots that are gone.
    if (changed && (field === "weapon" || field === "armor")) {
      const { limit } = plannedCapacity(dataView, characterId, field, gearPlan);

      for (let slot = limit; slot < EQUIPMENT_MATERIA_SLOTS; slot += 1) {
        writeMateriaSlot(dataView, characterId, field, slot, EMPTY);
      }
    }
  }

  for (const characterId of targets) {
    for (const container of MATERIA_CONTAINERS) {
      const { limit } = plannedCapacity(dataView, characterId, container, gearPlan);

      for (const materia of includedMateriaSlots(recipe, container)) {
        // Slots this gear does not have are never filled, and left alone otherwise.
        if (materia.slot >= limit) {
          skipped += materia.materiaId === EMPTY ? 0 : 1;
          continue;
        }

        const resolution = resolveMateriaForApply(dataView, profile.id, characterId, materia, resolutions, reserved, wanted);

        if (resolution.skipped || resolution.materiaId === undefined) {
          skipped += 1;
          continue;
        }

        clearMateriaFromAllCharacters(dataView, resolution.materiaId);
        writeMateriaSlot(dataView, characterId, container, materia.slot, resolution.materiaId);
        if (resolution.materiaId !== EMPTY) {
          reserved.add(resolution.materiaId);
        }
        applied += 1;

        if (resolution.usedResolution === "auto-create") {
          created += 1;
        }
      }
    }
  }

  updateOwnerMarks(dataView, wornBefore);

  if (uncertain) {
    warnings.push("The number of materia slots of some gear is not certain; check those builds in the game.");
  }

  if (gearPlan.conflicts.length) {
    warnings.push(`${gearPlan.conflicts.length} gear assignment${gearPlan.conflicts.length === 1 ? " was" : "s were"} skipped: ${gearPlan.conflicts.map((conflict) => conflict.message).join(" ")}`);
  }

  return {
    applied,
    changed: !words.every((word, index) => word === before[index]),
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
  typeIndex?: number;
}

interface GearPlan {
  /** In writing order; a swap adds one for the character who gives the item away. */
  assignments: GearAssignment[];
  byTargetField: Map<string, GearAssignment>;
  conflicts: LoadoutGearConflict[];
}

type InventoryNamespace = "item" | "materia" | "weapon";

function gearFieldNamespace(field: LoadoutGearField): InventoryNamespace {
  if (field === "weapon") return "weapon";
  if (field === "summon") return "materia";
  return "item";
}

function recipeGearTypeIndex(recipe: CharacterLoadoutRecipe, field: LoadoutGearField): number | undefined {
  switch (field) {
    case "accessory":
      return recipe.accessoryIndex;
    case "armor":
      return recipe.armorIndex;
    case "summon":
      return recipe.summonIndex;
    case "weapon":
      return recipe.weaponIndex;
  }
}

export function gearTypeName(field: LoadoutGearField, typeIndex: number | undefined): string | undefined {
  if (typeIndex === undefined || typeIndex === EMPTY) {
    return undefined;
  }

  if (field === "weapon") {
    return weapons[typeIndex] || `Weapon ${toHex(typeIndex)}`;
  }

  if (field === "summon") {
    return materiaName(typeIndex);
  }

  return itemByIndex.get(typeIndex)?.name || `${field === "armor" ? "Armor" : "Accessory"} ${toHex(typeIndex)}`;
}

/**
 * Decides which recipe gear writes are safe for each target, in target order.
 *
 * - Item rows (armor/accessory) are stacks with a `quantity`, so multiple
 *   characters may share one instance ID up to `row.quantity`.
 * - Weapon and summon rows are single instances (quantity 1).
 * - Cross-save recipes carry a stable `*Index` alongside the instance ID, so
 *   apply prefers the exact instance if available and otherwise matches any
 *   available inventory copy of the same type.
 * - Usage is tracked from every character's actual equipped state and only
 *   released when a character's replacement actually commits, guaranteeing
 *   `equipped count <= quantity` even when a target is skipped.
 */
function planGearAssignments(
  dataView: DataView,
  recipe: CharacterLoadoutRecipe,
  targets: readonly number[],
  resolutions: Record<string, LoadoutConflictResolution>,
): GearPlan {
  const assignments: GearAssignment[] = [];
  const byTargetField = new Map<string, GearAssignment>();
  const conflicts: LoadoutGearConflict[] = [];
  const requested = GEAR_FIELDS
    .map((field) => ({ field, instanceId: recipe[field], typeIndex: recipeGearTypeIndex(recipe, field) }))
    .filter(({ field, instanceId, typeIndex }) => recipe.include[field] && (instanceId !== undefined || typeIndex !== undefined))
    .map(({ field, instanceId = EMPTY, typeIndex }) => ({ field, instanceId, typeIndex: typeIndex === EMPTY ? undefined : typeIndex }));

  if (!requested.length) {
    return { assignments, byTargetField, conflicts };
  }

  const weaponRows = scanEquipmentInventory(dataView, "weapon");
  const itemRows = scanEquipmentInventory(dataView, "item");
  const materiaRows = scanMateriaInventory(dataView);

  // Track exact simulated equipment across all 9 characters so stock budgets
  // stay exact regardless of target order or skipped conflicts.
  const currentEquipped = new Map<string, number>();
  const usage = new Map<string, number>();
  const equipKey = (characterId: number, field: LoadoutGearField) => `${characterId}:${field}`;
  const usageKey = (ns: InventoryNamespace, id: number) => `${ns}:${id}`;

  for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
    for (const field of GEAR_FIELDS) {
      const value = readCharacterValue(dataView, characterId, GEAR_FIELD_OFFSETS[field]);
      currentEquipped.set(equipKey(characterId, field), value);
      if (value !== EMPTY) {
        const key = usageKey(gearFieldNamespace(field), value);
        usage.set(key, (usage.get(key) ?? 0) + 1);
      }
    }
  }

  const effectiveUsage = (characterId: number, field: LoadoutGearField, instanceId: number): number => {
    const ns = gearFieldNamespace(field);
    const total = usage.get(usageKey(ns, instanceId)) ?? 0;
    const current = currentEquipped.get(equipKey(characterId, field));
    return current === instanceId ? Math.max(0, total - 1) : total;
  };

  const otherHolders = (field: LoadoutGearField, candidateIds: ReadonlySet<number>, except: number): number[] => {
    const holders: number[] = [];
    for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
      if (characterId === except) continue;
      const value = currentEquipped.get(equipKey(characterId, field));
      if (value !== undefined && candidateIds.has(value)) {
        holders.push(characterId);
      }
    }
    return holders;
  };

  const commit = (characterId: number, field: LoadoutGearField, nextId: number, typeIndex?: number): void => {
    const ns = gearFieldNamespace(field);
    const key = equipKey(characterId, field);
    const prevId = currentEquipped.get(key) ?? EMPTY;

    if (prevId !== EMPTY) {
      const prevKey = usageKey(ns, prevId);
      usage.set(prevKey, Math.max(0, (usage.get(prevKey) ?? 0) - 1));
    }

    if (nextId !== EMPTY) {
      const nextKey = usageKey(ns, nextId);
      usage.set(nextKey, (usage.get(nextKey) ?? 0) + 1);
    }

    currentEquipped.set(key, nextId);
    const assignment: GearAssignment = { characterId, field, instanceId: nextId, typeIndex };
    assignments.push(assignment);
    byTargetField.set(key, assignment);
  };

  const typeIndexOf = (field: LoadoutGearField, id: number): number | undefined => (field === "summon"
    ? materiaRows.find((entry) => entry.id === id)?.index
    : findEquipmentRowById(field === "weapon" ? weaponRows : itemRows, id)?.typeIndex);

  for (const characterId of targets) {
    for (const { field, instanceId, typeIndex: recipeTypeIndex } of requested) {
      const pushConflict = (
        reason: LoadoutGearConflict["reason"],
        message: string,
        itemName?: string,
        currentOwner?: number,
        canSwap?: boolean,
      ) => {
        conflicts.push({ canSwap, characterId, currentOwner, field, id: gearConflictId(characterId, field), instanceId, itemName, message, reason });
      };

      if (instanceId === EMPTY && recipeTypeIndex === undefined) {
        // Whether the game accepts a character without armor is not known.
        if (field === "weapon" || field === "armor") {
          pushConflict(
            field === "weapon" ? "empty-weapon" : "empty-armor",
            `${characterName(characterId)} keeps the current ${field}; an empty one was skipped.`,
          );
          continue;
        }

        commit(characterId, field, EMPTY, undefined);
        continue;
      }

      // Ids are row numbers, so in another save the same id is another item.
      if (recipeTypeIndex === undefined) {
        pushConflict(
          "needs-recapture",
          `${characterName(characterId)} ${field}: this loadout was made with an older version. Pick the item again or capture the character again.`,
        );
        continue;
      }

      const resolved = resolveGearCandidate(
        field,
        characterId,
        instanceId,
        recipeTypeIndex,
        weaponRows,
        itemRows,
        materiaRows,
        currentEquipped.get(equipKey(characterId, field)) ?? EMPTY,
        (candidateId) => effectiveUsage(characterId, field, candidateId),
        (candidateIds) => otherHolders(field, candidateIds, characterId),
      );

      if ("conflict" in resolved) {
        const { currentOwner: owner, itemName, message, reason } = resolved.conflict;
        const mine = currentEquipped.get(equipKey(characterId, field)) ?? EMPTY;
        const theirs = owner === undefined ? EMPTY : currentEquipped.get(equipKey(owner, field)) ?? EMPTY;
        // A plain exchange between two characters. Never for weapons, never with another
        // target of the same apply, and nobody may end up without armor.
        const canSwap = reason === "in-use" && field !== "weapon" && owner !== undefined && !targets.includes(owner)
          && theirs !== EMPTY && (field !== "armor" || mine !== EMPTY);

        if (canSwap && resolutions[gearConflictId(characterId, field)] === "swap") {
          commit(owner, field, mine, typeIndexOf(field, mine));
          commit(characterId, field, theirs, recipeTypeIndex);
          continue;
        }

        pushConflict(reason, message, itemName, owner, canSwap);
        continue;
      }

      commit(characterId, field, resolved.instanceId, resolved.typeIndex);
    }
  }

  return { assignments, byTargetField, conflicts };
}

export function gearConflictId(characterId: number, field: LoadoutGearField): string {
  return `gear:${characterId}:${field}`;
}

type GearCandidateOutcome =
  | { instanceId: number; typeIndex: number }
  | { conflict: { currentOwner?: number; itemName?: string; message: string; reason: LoadoutGearConflict["reason"] } };

function resolveGearCandidate(
  field: LoadoutGearField,
  characterId: number,
  requestedInstance: number,
  requestedIndex: number,
  weaponRows: readonly EquipmentInventoryRow[],
  itemRows: readonly EquipmentInventoryRow[],
  materiaRows: readonly MateriaInventoryEntry[],
  currentInstance: number,
  getEffectiveUsage: (candidateId: number) => number,
  getOtherHolders: (candidateIds: ReadonlySet<number>) => number[],
): GearCandidateOutcome {
  const who = characterName(characterId);

  if (field === "weapon") {
    const label = gearTypeName("weapon", requestedIndex);
    const owner = weaponOwnerCharacter(requestedIndex);

    if (owner !== characterId) {
      return {
        conflict: {
          itemName: label,
          message: `${who} weapon: ${label ?? toHex(requestedInstance)} can only be equipped by ${owner === undefined ? "an unknown character" : characterName(owner)}.`,
          reason: "wrong-character",
        },
      };
    }

    const candidates = weaponRows.filter((row) => row.typeIndex === requestedIndex);

    if (!candidates.length) {
      return {
        conflict: {
          itemName: label,
          message: `${who} weapon: ${label ?? toHex(requestedInstance)} is not in this save's inventory.`,
          reason: "missing",
        },
      };
    }

    const available = candidates.filter((row) => getEffectiveUsage(row.id) < row.quantity);

    if (!available.length) {
      const holders = getOtherHolders(new Set(candidates.map((row) => row.id)));
      return stockConflict(who, field, label ?? toHex(requestedInstance), label, holders);
    }

    const chosen =
      available.find((row) => row.id === currentInstance)
      ?? available.find((row) => row.id === requestedInstance)
      ?? available[0];

    return { instanceId: chosen.id, typeIndex: requestedIndex };
  }

  if (field === "summon") {
    const label = gearTypeName("summon", requestedIndex);

    if (!isSummonMateriaIndex(requestedIndex)) {
      return {
        conflict: {
          itemName: label,
          message: `${who} summon: ${label ?? toHex(requestedInstance)} is not a summon materia.`,
          reason: "wrong-kind",
        },
      };
    }

    const candidates = materiaRows.filter((entry) => entry.index === requestedIndex);

    if (!candidates.length) {
      return {
        conflict: {
          itemName: label,
          message: `${who} summon: ${label ?? toHex(requestedInstance)} is not in this save's inventory.`,
          reason: "missing",
        },
      };
    }

    const available = candidates.filter((entry) => getEffectiveUsage(entry.id) < 1);

    if (!available.length) {
      const holders = getOtherHolders(new Set(candidates.map((entry) => entry.id)));
      return stockConflict(who, field, label ?? toHex(requestedInstance), label, holders);
    }

    const chosen =
      available.find((entry) => entry.id === currentInstance)
      ?? available.find((entry) => entry.id === requestedInstance)
      ?? available[0];

    return { instanceId: chosen.id, typeIndex: requestedIndex };
  }

  // Armor / Accessory — stackable rows in the generic item table.
  const expectedType = field === "armor" ? ITEM_TYPE_ARMOR : ITEM_TYPE_ACCESSORY;
  const label = gearTypeName(field, requestedIndex);
  const knownItem = itemByIndex.get(requestedIndex);

  if (knownItem && knownItem.type !== expectedType) {
    return {
      conflict: {
        itemName: knownItem.name,
        message: `${who} ${field}: ${knownItem.name} is not ${field === "armor" ? "an armor" : "an accessory"} item.`,
        reason: "wrong-kind",
      },
    };
  }

  const candidates = itemRows.filter((row) => row.type === expectedType && row.typeIndex === requestedIndex && row.quantity > 0);

  if (!candidates.length) {
    return {
      conflict: {
        itemName: label,
        message: `${who} ${field}: ${label ?? toHex(requestedInstance)} is not in this save's inventory.`,
        reason: "missing",
      },
    };
  }

  const available = candidates.filter((row) => getEffectiveUsage(row.id) < row.quantity);

  if (!available.length) {
    const holders = getOtherHolders(new Set(candidates.map((row) => row.id)));
    return stockConflict(who, field, label ?? toHex(requestedInstance), label, holders);
  }

  const chosen =
    available.find((row) => row.id === currentInstance)
    ?? available.find((row) => row.id === requestedInstance)
    ?? available[0];

  return { instanceId: chosen.id, typeIndex: requestedIndex };
}

function stockConflict(
  who: string,
  field: LoadoutGearField,
  displayName: string,
  itemName: string | undefined,
  holders: readonly number[],
): GearCandidateOutcome {
  if (holders.length === 1) {
    return {
      conflict: {
        currentOwner: holders[0],
        itemName,
        message: `${who} ${field}: ${displayName} is already equipped by ${characterName(holders[0])}, so it was not assigned twice.`,
        reason: "in-use",
      },
    };
  }

  return {
    conflict: {
      itemName,
      message: `${who} ${field}: every owned copy of ${displayName} is already equipped.`,
      reason: "out-of-stock",
    },
  };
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

function readMateriaSlots(
  dataView: DataView,
  characterId: number,
  container: LoadoutMateriaContainer,
  materiaInventory = scanMateriaInventory(dataView),
): MateriaSlotRecipe[] {
  const inventoryById = new Map(materiaInventory.map((entry) => [entry.id, entry]));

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
  gearPlan: GearPlan,
  conflicts: LoadoutApplyConflict[],
): void {
  const materiaSlots = includedMateriaSlots(recipe, container).filter((slot) => slot.materiaId !== EMPTY);

  if (!materiaSlots.length) {
    return;
  }

  const { certain, limit, slotInfo } = plannedCapacity(dataView, characterId, container, gearPlan);
  const overflow = materiaSlots.filter((materia) => materia.slot >= limit);

  if (overflow.length && slotInfo) {
    conflicts.push(overflowCapacityConflict(profileId, characterId, container, slotInfo, overflow));
  }

  if (!certain) {
    conflicts.push(unverifiedCapacityConflict(profileId, characterId, container, limit));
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

  const exact = findRequestedMateria(inventory, materia);
  const conflictBase = {
    characterId,
    container: materia.container,
    id: conflictId(profileId, characterId, materia),
    materia,
    slot: materia.slot,
  };

  if (isSocketedSummon(materia, exact)) {
    conflicts.push({
      ...conflictBase,
      message: `${slotLabel(materia)}: ${materia.name || materiaName(exact?.index)} is a summoning materia and only fits in the summon slot, so it is left out.`,
      severity: "warning",
      type: "summon-materia",
    });
    return;
  }

  if (!exact) {
    conflicts.push({
      ...conflictBase,
      message: `${slotLabel(materia)} needs ${materia.name || "materia"}, but this save does not have it in the same place.`,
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
  reserved: ReadonlySet<number>,
  wanted: ReadonlySet<number>,
): ApplyMateriaResolution {
  if (materia.materiaId === EMPTY) {
    return { materiaId: EMPTY, skipped: false };
  }

  const inventory = scanMateriaInventory(dataView);
  const exact = findRequestedMateria(inventory, materia);
  const id = conflictId(profileId, characterId, materia);
  const requestedResolution = resolutions[id];

  if (isSocketedSummon(materia, exact)) {
    return { conflictId: id, skipped: true };
  }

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

  // Leaves alone what another slot of this loadout asks for by itself.
  const excluded = new Set([...reserved, ...wanted]);

  const match = findBestMateriaMatch(inventory, materia, characterId, excluded);

  if (match) {
    return { conflictId: id, materiaId: match.id, skipped: false, usedResolution: "best-match" };
  }

  return { conflictId: id, skipped: true, usedResolution: requestedResolution || "best-match" };
}

/**
 * The row the loadout means. Its id is only a row number that every save has, so the
 * materia there must also be of the type the loadout remembers.
 */
function findRequestedMateria(inventory: readonly MateriaInventoryEntry[], materia: MateriaSlotRecipe): MateriaInventoryEntry | undefined {
  return inventory.find((entry) => entry.id === materia.materiaId
    && (materia.materiaIndex === undefined || entry.index === materia.materiaIndex));
}

function isSocketedSummon(materia: MateriaSlotRecipe, exact: MateriaInventoryEntry | undefined): boolean {
  const index = materia.materiaIndex ?? exact?.index;

  return index !== undefined && isSummonMateriaIndex(index);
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
  const steps = materiaList.find((entry) => entry.index === materia.materiaIndex)?.ap;

  if (materia.materiaIndex === undefined || !steps) {
    return undefined;
  }

  const slot = findEmptyMateriaInventorySlot(dataView);

  if (slot === -1) {
    return undefined;
  }

  const detailOffset = materiaDetailOffset(slot);
  const dataOffset = materiaDataOffset(slot);
  const id = dataView.getUint32(detailOffset + 0x4, true);

  if (id === EMPTY) {
    return undefined;
  }

  const wantedLevel = clamp(Math.trunc(materia.level ?? 1), 1, steps.length);
  const ap = clamp(Math.trunc(materia.ap ?? steps[wantedLevel - 1]), 0, steps.at(-1)!);
  const level = steps.filter((step) => ap >= step).length;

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

/** Whose slot each worn materia sits in; the owner mark on the row can be wrong (see equipmentChecks). */
function wornMateria(dataView: DataView): Map<number, number> {
  const worn = new Map<number, number>();

  for (const place of MATERIA_PLACES) {
    const id = dataView.getUint32(place.offset, true);

    if (id !== EMPTY && !worn.has(id)) worn.set(id, place.characterId);
  }

  return worn;
}

function scanMateriaInventory(dataView: DataView): MateriaInventoryEntry[] {
  const entries: MateriaInventoryEntry[] = [];
  const worn = wornMateria(dataView);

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
      equippedBy: worn.get(dataView.getUint32(dataOffset, true)) ?? MATERIA_UNEQUIPPED,
      id: dataView.getUint32(dataOffset, true),
      index,
      level: dataView.getUint8(dataOffset + 0x10),
      slot,
    });
  }

  return entries;
}

/** Updates the owner mark of every materia that changed hands, and of no other. */
function updateOwnerMarks(dataView: DataView, wornBefore: ReadonlyMap<number, number>): void {
  const wornNow = wornMateria(dataView);

  for (const entry of scanMateriaInventory(dataView)) {
    if (wornBefore.get(entry.id) !== wornNow.get(entry.id)) {
      dataView.setUint8(materiaDataOffset(entry.slot) + 0x11, wornNow.get(entry.id) ?? MATERIA_UNEQUIPPED);
    }
  }
}

function clearMateriaFromSockets(dataView: DataView, materiaId: number): void {
  if (materiaId === EMPTY) {
    return;
  }

  for (const place of MATERIA_PLACES) {
    if (place.field !== "summon" && dataView.getUint32(place.offset, true) === materiaId) {
      dataView.setUint32(place.offset, EMPTY, true);
    }
  }
}

function clearMateriaFromAllCharacters(dataView: DataView, materiaId: number): void {
  if (materiaId === EMPTY) {
    return;
  }

  for (const place of MATERIA_PLACES) {
    if (dataView.getUint32(place.offset, true) === materiaId) {
      dataView.setUint32(place.offset, EMPTY, true);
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

/** Weapon level from which the slot numbers in the table hold (fully upgraded). */
const FULL_WEAPON_LEVEL = 9;
const CHARACTER_WEAPON_LEVEL_OFFSET = 0xec;

interface PlannedCapacity {
  /** False when the real number may be lower than `limit`. */
  certain: boolean;
  /** Slots at or above this never exist on the gear. */
  limit: number;
  slotInfo: EquipmentMateriaSlotInfo | undefined;
}

function plannedCapacity(dataView: DataView, characterId: number, container: LoadoutMateriaContainer, gearPlan: GearPlan): PlannedCapacity {
  const slotInfo = getPlannedEquipmentSlotInfo(dataView, characterId, container, gearPlan);

  return {
    certain: Boolean(slotInfo) && (container === "armor" || isWeaponFullyUpgraded(dataView, characterId)),
    limit: slotInfo?.totalSlots ?? EQUIPMENT_MATERIA_SLOTS,
    slotInfo,
  };
}

/** Below this level a weapon has fewer slots than the table says; how many is not known. */
export function isWeaponFullyUpgraded(dataView: DataView, characterId: number): boolean {
  return readCharacterValue(dataView, characterId, CHARACTER_WEAPON_LEVEL_OFFSET) >= FULL_WEAPON_LEVEL;
}

/**
 * Capacity of the gear `characterId` will actually wear after `gearPlan` runs:
 * uses the planned assignment when one committed, and falls back to the
 * character's existing gear when that field was excluded or skipped.
 */
function getPlannedEquipmentSlotInfo(
  dataView: DataView,
  characterId: number,
  container: LoadoutMateriaContainer,
  gearPlan: GearPlan,
): EquipmentMateriaSlotInfo | undefined {
  const planned = gearPlan.byTargetField.get(`${characterId}:${container}`);

  if (planned) {
    if (planned.instanceId === EMPTY) {
      return UNEQUIPPED_SLOT_INFO;
    }

    return getEquipmentMateriaSlotInfo(container, planned.typeIndex);
  }

  return getCharacterEquipmentSlotInfo(dataView, characterId, container);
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

function nextMateriaOrder(dataView: DataView): number {
  let order = 0;

  for (let slot = 0; slot < MATERIA_SLOTS; slot += 1) {
    order = Math.max(order, dataView.getUint32(materiaDetailOffset(slot) + 0x10, true));
  }

  return order + 1;
}

function unverifiedCapacityConflict(profileId: string, characterId: number, container: LoadoutMateriaContainer, limit: number): LoadoutApplyConflict {
  return {
    characterId,
    container,
    id: `${profileId}:${characterId}:${container}:capacity-unknown`,
    limit,
    message: `${characterName(characterId)}'s ${container} has up to ${limit} materia slots; the real number may be lower.`,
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
  const leftOut = overflow.map((materia) => materia.name || materiaName(materia.materiaIndex));

  return {
    characterId,
    container,
    gearName: slotInfo.name,
    id: capacityConflictId(profileId, characterId, container),
    leftOut,
    limit: slotInfo.totalSlots,
    message: `${characterName(characterId)}'s ${slotInfo.name} has ${slotInfo.totalSlots} materia slots, so these are left out: ${leftOut.join(", ")}.`,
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
