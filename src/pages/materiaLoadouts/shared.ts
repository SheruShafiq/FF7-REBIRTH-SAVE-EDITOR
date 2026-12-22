/**
 * Types and pure helpers shared by the Materia Loadouts page and its
 * extracted pieces (RecipeEditor, MateriaBar, ApplyReviewDialog, the profile
 * hook). Nothing in here touches React state.
 */
import type { TFunction } from "i18next";

import { LOADOUT_CSV_INVALID_MESSAGE } from "../../adapters/materiaLoadoutStore";
import type {
  CharacterLoadoutRecipe,
  LoadoutApplyPlan,
  LoadoutConflictResolution,
  LoadoutFieldSelection,
  LoadoutMateriaContainer,
  MateriaInventoryRecord,
  MateriaLoadoutProfile,
  MateriaSlotRecipe,
} from "../../core/model";
import type { Resource } from "../../core/types";
import type { EquipmentMateriaSlotInfo } from "../../domain/rebirth/equipmentMateriaSlots";
import { characterName, materiaName, normalizeInclude } from "../../domain/rebirth/materiaLoadouts";
import { isSummonMateriaIndex } from "../../domain/rebirth/saveLayout";
import type { RebirthSaveEditor } from "../../domain/rebirth/RebirthSaveEditor";

export const EMPTY = 0xffffffff;
export const SLOT_COUNT = 8;

/** Picker values that are not an item of this save. */
export const NOT_SET = -1;
export const NOT_IN_SAVE = -2;

export interface Option {
  /** Item type, the same in every save (`key` is only a row number). */
  index?: number;
  key: number;
  label: string;
}

export interface MateriaOption extends Option {
  ap?: number;
  equippedBy?: number;
  level?: number;
}

export interface EquipmentOptions {
  accessories: Option[];
  armors: Option[];
  materia: MateriaOption[];
  summons: Option[];
  weapons: Option[];
}

export interface CharacterDraft {
  armor?: number;
  armorInfo: EquipmentMateriaSlotInfo | undefined;
  armorMateria: MateriaSlotRecipe[];
  characterId: number;
  weapon?: number;
  weaponInfo: EquipmentMateriaSlotInfo | undefined;
  weaponMateria: MateriaSlotRecipe[];
}

export const defaultInclude: LoadoutFieldSelection = {
  accessory: true,
  armor: true,
  armorMateria: true,
  armorMateriaSlots: Array.from({ length: SLOT_COUNT }, () => true),
  summon: true,
  weapon: false,
  weaponMateria: true,
  weaponMateriaSlots: Array.from({ length: SLOT_COUNT }, () => true),
};

export const CHARACTER_PORTRAITS: Record<number, string> = {
  0: "cloud",
  1: "barret",
  2: "tifa",
  3: "aerith",
  4: "red-xiii",
  5: "yuffie",
  6: "cait-sith",
  7: "zack",
  8: "sephiroth",
};

/** Builds the editable draft of a character's current weapon/armor materia. */
export function buildCharacterDraft(editor: RebirthSaveEditor, characterId: number): CharacterDraft {
  const loadout = editor.getCharacterLoadout(characterId);

  return {
    armor: loadout.armor,
    armorInfo: editor.getCharacterEquipmentSlotInfo(characterId, "armor"),
    armorMateria: normalizeSlots(loadout.armorMateria, "armor"),
    characterId,
    weapon: loadout.weapon,
    weaponInfo: editor.getCharacterEquipmentSlotInfo(characterId, "weapon"),
    weaponMateria: normalizeSlots(loadout.weaponMateria, "weapon"),
  };
}

/** Previews applying `profile` to `targets`, with blocking conflicts defaulted to best-match. */
export function buildApplyPlan(
  editor: RebirthSaveEditor,
  profile: MateriaLoadoutProfile,
  targets: number[],
): { plan: LoadoutApplyPlan; resolutions: Record<string, LoadoutConflictResolution> } {
  const plan = editor.previewApplyLoadout(profile, targets);
  const resolutions = Object.fromEntries(
    plan.conflicts
      .filter((conflict) => conflict.severity === "blocking")
      .map((conflict) => [conflict.id, "best-match" as LoadoutConflictResolution]),
  );

  return { plan, resolutions };
}

export function slotFromOption(container: LoadoutMateriaContainer, slot: number, option: MateriaOption): MateriaSlotRecipe {
  return {
    ap: option.ap,
    container,
    level: option.level,
    materiaId: option.key,
    materiaIndex: option.index,
    name: option.label,
    slot,
  };
}

export function normalizeRecipe(recipe: CharacterLoadoutRecipe): CharacterLoadoutRecipe {
  return {
    ...recipe,
    armorMateria: normalizeSlots(recipe.armorMateria, "armor"),
    include: normalizeInclude(recipe.include),
    weaponMateria: normalizeSlots(recipe.weaponMateria, "weapon"),
  };
}

export function normalizeSlots(slots: MateriaSlotRecipe[] | undefined, container: LoadoutMateriaContainer): MateriaSlotRecipe[] {
  const list = slots ?? [];

  return Array.from({ length: SLOT_COUNT }, (_, slot) => list.find((entry) => entry.slot === slot) || {
    container,
    materiaId: EMPTY,
    name: "-",
    slot,
  });
}

/** The entry this save has for what a loadout stores: the same row if it still is that item, else any of the type. */
export function findOption<T extends Option>(options: readonly T[], id: number | undefined, index: number | undefined): T | undefined {
  if (id === EMPTY || (id === undefined && index === undefined)) return undefined;

  const exact = options.find((option) => option.key === id);

  return index === undefined || exact?.index === index ? exact : options.find((option) => option.index === index);
}

export function resourceOptions(resource: unknown, typeIndexes?: ReadonlyMap<number, number>): Option[] {
  if (!resource || typeof resource === "string" || Array.isArray(resource)) return [];
  return Object.entries(resource as Resource)
    .map(([key, label]) => ({ index: typeIndexes?.get(Number(key)), key: Number(key), label: String(label) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function materiaOptions(records: MateriaInventoryRecord[]): MateriaOption[] {
  return [
    { key: EMPTY, label: "-" },
    // Summons have a slot of their own.
    ...records.filter((record) => !isSummonMateriaIndex(record.index)).map((record) => ({
      ap: record.ap,
      equippedBy: record.equippedBy,
      index: record.index,
      key: record.id,
      label: `${record.name || materiaName(record.index)} Lv ${record.level}${record.equippedBy !== 0x10 ? ` (${characterName(record.equippedBy)})` : ""}`,
      level: record.level,
    })),
  ];
}

export function localizeLoadoutStoreError(error: unknown, t: TFunction, fallbackKey: string): string {
  const message = error instanceof Error ? error.message : undefined;
  if (message === LOADOUT_CSV_INVALID_MESSAGE) return t("materiaLoadouts.csvInvalid");
  if (message === "The loadout profile file does not contain a profiles array." || error instanceof SyntaxError) {
    return t("materiaLoadouts.profileFileInvalid");
  }
  return message || t(fallbackKey);
}
