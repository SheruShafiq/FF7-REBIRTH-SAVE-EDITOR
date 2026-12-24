/** Recipe editor: include toggles, capacity-aware weapon/armor materia bars, and gear/summon pickers. */
import { useTranslation } from "react-i18next";

import { Icons, SectionTitle, SelectRow, ToggleRow } from "../../components/ui";
import type { CharacterLoadoutRecipe, LoadoutFieldSelection, LoadoutGearField, LoadoutMateriaContainer, MateriaLoadoutProfile } from "../../core/model";
import { getEquipmentMateriaSlotInfo } from "../../domain/rebirth/equipmentMateriaSlots";
import { gearTypeName, normalizeInclude } from "../../domain/rebirth/materiaLoadouts";
import { MateriaBar } from "./MateriaBar";
import { EMPTY, type EquipmentOptions, findOption, type MateriaOption, NOT_IN_SAVE, NOT_SET, normalizeRecipe, normalizeSlots, type Option, slotFromOption } from "./shared";

const GEAR_FIELDS: readonly LoadoutGearField[] = ["weapon", "armor", "accessory", "summon"];
const GEAR_INDEX_KEYS = {
  accessory: "accessoryIndex",
  armor: "armorIndex",
  summon: "summonIndex",
  weapon: "weaponIndex",
} as const;

export function RecipeEditor({ equipmentOptions, onRecipeChange, profile }: {
  equipmentOptions: EquipmentOptions;
  onRecipeChange: (patcher: (recipe: CharacterLoadoutRecipe) => CharacterLoadoutRecipe) => void;
  profile: MateriaLoadoutProfile;
}) {
  const { t } = useTranslation();
  const recipe = normalizeRecipe(profile.recipe);

  // The target keeps its own gear when that is not part of the loadout, so then all slots can matter.
  const weaponSlotInfo = recipe.include.weapon ? getEquipmentMateriaSlotInfo("weapon", recipe.weaponIndex) : undefined;
  const armorSlotInfo = recipe.include.armor ? getEquipmentMateriaSlotInfo("armor", recipe.armorIndex) : undefined;

  const gearOptions: Record<LoadoutGearField, Option[]> = {
    accessory: equipmentOptions.accessories,
    armor: equipmentOptions.armors,
    summon: equipmentOptions.summons,
    weapon: equipmentOptions.weapons,
  };

  function gearPicker(field: LoadoutGearField): { options: { label: string; value: number }[]; value: number } {
    const id = recipe[field];
    const index = recipe[GEAR_INDEX_KEYS[field]];
    const canRemove = field === "accessory" || field === "summon";
    const isRemoval = id === EMPTY && index === undefined;
    const options = [
      { label: t("materiaLoadouts.gearNotSet"), value: NOT_SET },
      ...(canRemove ? [{ label: t("materiaLoadouts.gearRemove"), value: EMPTY }] : []),
      ...gearOptions[field].filter((option) => option.key !== EMPTY).map((option) => ({ label: option.label, value: option.key })),
    ];

    if (isRemoval) return { options, value: canRemove ? EMPTY : NOT_SET };
    if (id === undefined && index === undefined) return { options, value: NOT_SET };

    const own = index === undefined ? undefined : findOption(gearOptions[field], id, index);

    if (own) return { options, value: own.key };

    // From another save, or from an old loadout that knows only a row number.
    const label = index === undefined
      ? t("materiaLoadouts.gearPickAgain")
      : t("materiaLoadouts.notInSave", { name: gearTypeName(field, index) });

    return { options: [{ label, value: NOT_IN_SAVE }, ...options], value: NOT_IN_SAVE };
  }

  function setIncludeFlag(key: keyof LoadoutFieldSelection, value: boolean): void {
    onRecipeChange((current) => ({ ...current, include: normalizeInclude({ ...normalizeInclude(current.include), [key]: value }) }));
  }

  function setGear(field: LoadoutGearField, value: number): void {
    const indexKey = GEAR_INDEX_KEYS[field];
    const isSet = value !== NOT_SET;

    onRecipeChange((current) => ({
      ...current,
      [field]: isSet ? value : undefined,
      [indexKey]: isSet ? gearOptions[field].find((option) => option.key === value)?.index : undefined,
    }));
  }

  function setMateria(container: LoadoutMateriaContainer, slot: number, option: MateriaOption): void {
    onRecipeChange((current) => {
      const key = container === "weapon" ? "weaponMateria" : "armorMateria";
      const slots = normalizeSlots(current[key], container);
      slots[slot] = slotFromOption(container, slot, option);
      return { ...current, [key]: slots };
    });
  }

  return (
    <div className="rb-stack">
      <div className="rb-stack rb-stack--sm">
        <SectionTitle>{t("materiaLoadouts.sectionInclude", { defaultValue: "Include in loadout" })}</SectionTitle>
        <div className="rb-rows pc-narrow">
          <ToggleRow
            label={t("materiaLoadouts.weaponMateria")}
            checked={Boolean(recipe.include.weaponMateria)}
            onChange={(checked) => setIncludeFlag("weaponMateria", checked)}
          />
          <ToggleRow
            label={t("materiaLoadouts.armorMateria")}
            checked={Boolean(recipe.include.armorMateria)}
            onChange={(checked) => setIncludeFlag("armorMateria", checked)}
          />
          <ToggleRow
            label={t("materiaLoadouts.includeArmor", { defaultValue: "Armor" })}
            checked={Boolean(recipe.include.armor)}
            onChange={(checked) => setIncludeFlag("armor", checked)}
          />
          <ToggleRow
            label={t("materiaLoadouts.includeAccessory", { defaultValue: "Accessory" })}
            checked={Boolean(recipe.include.accessory)}
            onChange={(checked) => setIncludeFlag("accessory", checked)}
          />
          <ToggleRow
            label={t("materiaLoadouts.includeSummon", { defaultValue: "Summon" })}
            checked={Boolean(recipe.include.summon)}
            onChange={(checked) => setIncludeFlag("summon", checked)}
          />
          <ToggleRow
            label={t("materiaLoadouts.includeWeapon", { defaultValue: "Weapon" })}
            checked={Boolean(recipe.include.weapon)}
            onChange={(checked) => setIncludeFlag("weapon", checked)}
          />
        </div>
        {recipe.include.weapon && (
          <div className="rb-callout-box rb-callout-box--warning">
            <Icons.AlertTriangle size={16} aria-hidden />
            <span>{t("materiaLoadouts.weaponTransferNote")}</span>
          </div>
        )}
      </div>

      <div className="rb-stack rb-stack--sm">
        <SectionTitle>{t("materiaLoadouts.sectionMateria", { defaultValue: "Materia slots" })}</SectionTitle>
        <div className="pc-bars">
          <MateriaBar
            container="weapon"
            disabled={!recipe.include.weaponMateria}
            label={t("materiaLoadouts.weapon")}
            options={equipmentOptions.materia}
            slotInfo={weaponSlotInfo}
            slots={recipe.weaponMateria}
            onChange={(slot, option) => setMateria("weapon", slot, option)}
          />
          <MateriaBar
            container="armor"
            disabled={!recipe.include.armorMateria}
            label={t("materiaLoadouts.armor")}
            options={equipmentOptions.materia}
            slotInfo={armorSlotInfo}
            slots={recipe.armorMateria}
            onChange={(slot, option) => setMateria("armor", slot, option)}
          />
        </div>
        <p className="rb-note">{t("materiaLoadouts.weaponSlotsNote")}</p>
      </div>

      <div className="rb-stack rb-stack--sm">
        <SectionTitle>{t("materiaLoadouts.sectionGear", { defaultValue: "Equipment & summon" })}</SectionTitle>
        <div className="rb-grid">
          {GEAR_FIELDS.map((field) => {
            const picker = gearPicker(field);
            return (
              <SelectRow
                key={field}
                label={t(`materiaLoadouts.${field}`)}
                value={picker.value}
                options={picker.options}
                onChange={(value) => { if (value !== NOT_IN_SAVE) setGear(field, value); }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
