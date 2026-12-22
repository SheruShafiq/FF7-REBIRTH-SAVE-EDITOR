/** Recipe editor: include toggles, capacity-aware weapon/armor materia bars, and gear/summon pickers. */
import { useTranslation } from "react-i18next";

import { Icons, SectionTitle, SelectRow, ToggleRow } from "../../components/ui";
import type { CharacterLoadoutRecipe, LoadoutFieldSelection, LoadoutGearField, LoadoutMateriaContainer, MateriaLoadoutProfile } from "../../core/model";
import { getEquipmentMateriaSlotInfo } from "../../domain/rebirth/equipmentMateriaSlots";
import { normalizeInclude } from "../../domain/rebirth/materiaLoadouts";
import type { RebirthSaveEditor } from "../../domain/rebirth/RebirthSaveEditor";
import { MateriaBar } from "./MateriaBar";
import { EMPTY, type EquipmentOptions, type MateriaOption, normalizeRecipe, normalizeSlots, slotFromOption } from "./shared";

export function RecipeEditor({ editor, equipmentOptions, onRecipeChange, profile }: {
  editor: RebirthSaveEditor;
  equipmentOptions: EquipmentOptions;
  onRecipeChange: (patcher: (recipe: CharacterLoadoutRecipe) => CharacterLoadoutRecipe) => void;
  profile: MateriaLoadoutProfile;
}) {
  const { t } = useTranslation();
  const recipe = normalizeRecipe(profile.recipe);

  const weaponTypeIndex = recipe.weaponIndex
    ?? (recipe.weapon !== undefined ? editor.getEquipmentTypeIndex(recipe.weapon, "weapon") : undefined);
  const armorTypeIndex = recipe.armorIndex
    ?? (recipe.armor !== undefined ? editor.getEquipmentTypeIndex(recipe.armor, "item") : undefined);
  const weaponSlotInfo = getEquipmentMateriaSlotInfo("weapon", weaponTypeIndex);
  const armorSlotInfo = getEquipmentMateriaSlotInfo("armor", armorTypeIndex);

  function setIncludeFlag(key: keyof LoadoutFieldSelection, value: boolean): void {
    onRecipeChange((current) => ({ ...current, include: normalizeInclude({ ...normalizeInclude(current.include), [key]: value }) }));
  }

  function setGear(field: LoadoutGearField, value: number): void {
    const typeIndex = field === "summon"
      ? equipmentOptions.materia.find((entry) => entry.key === value)?.index
      : editor.getEquipmentTypeIndex(value, field === "weapon" ? "weapon" : "item");
    const indexKey = `${field}Index` as "accessoryIndex" | "armorIndex" | "summonIndex" | "weaponIndex";

    onRecipeChange((current) => ({ ...current, [field]: value, [indexKey]: typeIndex }));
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
      </div>

      <div className="rb-stack rb-stack--sm">
        <SectionTitle>{t("materiaLoadouts.sectionGear", { defaultValue: "Equipment & summon" })}</SectionTitle>
        <div className="rb-grid">
          <SelectRow
            label={t("materiaLoadouts.weapon")}
            value={recipe.weapon ?? EMPTY}
            options={equipmentOptions.weapons.map((option) => ({ value: option.key, label: option.label }))}
            onChange={(value) => setGear("weapon", value)}
          />
          <SelectRow
            label={t("materiaLoadouts.armor")}
            value={recipe.armor ?? EMPTY}
            options={equipmentOptions.armors.map((option) => ({ value: option.key, label: option.label }))}
            onChange={(value) => setGear("armor", value)}
          />
          <SelectRow
            label={t("materiaLoadouts.accessory")}
            value={recipe.accessory ?? EMPTY}
            options={equipmentOptions.accessories.map((option) => ({ value: option.key, label: option.label }))}
            onChange={(value) => setGear("accessory", value)}
          />
          <SelectRow
            label={t("materiaLoadouts.summon")}
            value={recipe.summon ?? EMPTY}
            options={equipmentOptions.summons.map((option) => ({ value: option.key, label: option.label }))}
            onChange={(value) => setGear("summon", value)}
          />
        </div>
      </div>
    </div>
  );
}
