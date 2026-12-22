/**
 * Rules that hold in every save the game wrote (31 checked): what characters wear
 * agrees with the inventory. Used by the check before saving and by the repair for
 * saves that version 1.3.0 left with wrong owner marks.
 */
import { getEquipmentMateriaSlotInfo } from "./equipmentMateriaSlots";
import { findEquipmentRowById, scanEquipmentInventory, type EquipmentInventoryRow } from "./equipmentInventory";
import { MATERIA_PLACES } from "./inventoryRows";
import { itemList, materias, weapons } from "./resource";
import {
  CHARACTER_ACCESSORY_OFFSET,
  CHARACTER_ARMOR_OFFSET,
  CHARACTER_COUNT,
  CHARACTER_WEAPON_OFFSET,
  EMPTY_SLOT,
  EQUIPMENT_MATERIA_SLOTS,
  MATERIA_DATA_EQUIPPED_BY_SHIFT,
  MATERIA_DATA_ID_SHIFT,
  MATERIA_DATA_INDEX_SHIFT,
  MATERIA_DATA_LENGTH,
  MATERIA_SLOTS,
  MATERIA_UNEQUIPPED,
  characterMateriaSlotOffset,
  characterOffset,
  isSummonMateriaIndex,
  materiaDataOffset,
  weaponOwnerCharacter,
} from "./saveLayout";

export type EquipmentProblemKind =
  | "materiaTwice"
  | "noArmor"
  | "noWeapon"
  | "ownerMark"
  | "strandedMateria"
  | "tooFewCopies"
  | "wrongMateriaKind"
  | "wrongWeapon";

export interface EquipmentProblem {
  /** Character the message is about; for an owner mark on unworn materia, whom the mark names. */
  characterId: number;
  item: string;
  /** Same problem in another version of the save has the same key. */
  key: string;
  kind: EquipmentProblemKind;
  offset: number;
  /** Value that puts it right, where there is only one. */
  repair?: { value: number; width: 1 | 4 };
}

interface MateriaRow {
  equippedBy: number;
  id: number;
  index: number;
  offset: number;
}

function scanMateria(view: DataView): MateriaRow[] {
  return Array.from({ length: MATERIA_SLOTS }, (_, slot) => materiaDataOffset(slot))
    .filter((offset) => offset + MATERIA_DATA_LENGTH <= view.byteLength)
    .map((offset) => ({
      equippedBy: view.getUint8(offset + MATERIA_DATA_EQUIPPED_BY_SHIFT),
      id: view.getUint32(offset + MATERIA_DATA_ID_SHIFT, true),
      index: view.getUint32(offset + MATERIA_DATA_INDEX_SHIFT, true),
      offset,
    }))
    .filter((row) => row.index !== EMPTY_SLOT);
}

const itemNames = new Map(itemList.map((item) => [item.index, item.name]));

export function findEquipmentProblems(view: DataView): EquipmentProblem[] {
  const problems: EquipmentProblem[] = [];
  const add = (problem: Omit<EquipmentProblem, "key">) => {
    problems.push({ ...problem, key: `${problem.kind}:${problem.offset}:${problem.characterId}:${problem.item}` });
  };

  if (view.byteLength < materiaDataOffset(MATERIA_SLOTS)) {
    return problems;
  }

  const weaponRows = scanEquipmentInventory(view, "weapon");
  const itemRows = scanEquipmentInventory(view, "item");
  const materiaById = new Map(scanMateria(view).map((row) => [row.id, row]));
  const read = (offset: number) => view.getUint32(offset, true);
  const wearers = new Map<EquipmentInventoryRow, number[]>();

  for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
    const weaponOffset = characterOffset(characterId, CHARACTER_WEAPON_OFFSET);
    const armorOffset = characterOffset(characterId, CHARACTER_ARMOR_OFFSET);
    const weapon = findEquipmentRowById(weaponRows, read(weaponOffset));
    const armor = findEquipmentRowById(itemRows, read(armorOffset));

    if (read(weaponOffset) === EMPTY_SLOT) add({ characterId, item: "", kind: "noWeapon", offset: weaponOffset });
    if (read(armorOffset) === EMPTY_SLOT) add({ characterId, item: "", kind: "noArmor", offset: armorOffset });

    if (weapon && weaponOwnerCharacter(weapon.typeIndex) !== characterId) {
      add({ characterId, item: weapons[weapon.typeIndex] ?? "?", kind: "wrongWeapon", offset: weaponOffset });
    }

    for (const row of [armor, findEquipmentRowById(itemRows, read(characterOffset(characterId, CHARACTER_ACCESSORY_OFFSET)))]) {
      if (row) wearers.set(row, [...(wearers.get(row) ?? []), characterId]);
    }

    const slots = armor && getEquipmentMateriaSlotInfo("armor", armor.typeIndex)?.totalSlots;

    for (let slot = slots ?? EQUIPMENT_MATERIA_SLOTS; slot < EQUIPMENT_MATERIA_SLOTS; slot += 1) {
      const offset = characterMateriaSlotOffset(characterId, "armor", slot);
      const materia = materiaById.get(read(offset));

      if (materia) {
        add({ characterId, item: materias[materia.index] ?? "?", kind: "strandedMateria", offset, repair: { value: EMPTY_SLOT, width: 4 } });
      }
    }
  }

  for (const [row, characterIds] of wearers) {
    if (characterIds.length > row.quantity) {
      add({ characterId: characterIds.at(-1)!, item: itemNames.get(row.typeIndex) ?? "?", kind: "tooFewCopies", offset: row.id });
    }
  }

  const holder = new Map<number, number>();

  for (const place of MATERIA_PLACES) {
    const materia = materiaById.get(read(place.offset));

    if (!materia) continue;

    const item = materias[materia.index] ?? "?";

    if (holder.has(materia.id)) add({ characterId: place.characterId, item, kind: "materiaTwice", offset: place.offset });
    if (isSummonMateriaIndex(materia.index) !== (place.field === "summon")) {
      add({ characterId: place.characterId, item, kind: "wrongMateriaKind", offset: place.offset });
    }

    if (!holder.has(materia.id)) holder.set(materia.id, place.characterId);
  }

  for (const materia of materiaById.values()) {
    const owner = holder.get(materia.id) ?? MATERIA_UNEQUIPPED;

    if (materia.equippedBy !== owner) {
      add({
        characterId: owner === MATERIA_UNEQUIPPED ? materia.equippedBy : owner,
        item: materias[materia.index] ?? "?",
        kind: "ownerMark",
        offset: materia.offset + MATERIA_DATA_EQUIPPED_BY_SHIFT,
        repair: { value: owner, width: 1 },
      });
    }
  }

  return problems;
}

/** Problems with one safe answer: wrong owner marks, and materia in slots the armor does not have. */
export function repairableEquipmentProblems(view: DataView): EquipmentProblem[] {
  return findEquipmentProblems(view).filter((problem) => problem.repair);
}

/**
 * Puts one kind of problem right and returns how many entries were changed. Taking
 * materia out of a missing slot also frees its owner mark.
 */
export function repairEquipmentProblems(view: DataView, kind: "ownerMark" | "strandedMateria"): number {
  const problems = findEquipmentProblems(view).filter((problem) => problem.kind === kind && problem.repair);
  const wrongMarks = new Set(findEquipmentProblems(view).filter((problem) => problem.kind === "ownerMark").map((problem) => problem.offset));

  const write = ({ offset, repair }: EquipmentProblem) => {
    if (repair!.width === 1) view.setUint8(offset, repair!.value);
    else view.setUint32(offset, repair!.value, true);
  };

  problems.forEach(write);

  if (kind === "strandedMateria") {
    findEquipmentProblems(view)
      .filter((problem) => problem.kind === "ownerMark" && !wrongMarks.has(problem.offset))
      .forEach(write);
  }

  return problems.length;
}
