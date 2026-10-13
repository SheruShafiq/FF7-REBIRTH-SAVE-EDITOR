/** Recipe editor: include toggles, weapon/armor materia bars, accessory and summon pickers. */
import { useTranslation } from "react-i18next";

import { SectionTitle, SelectRow, ToggleRow } from "../../components/ui";
import type { CharacterLoadoutRecipe, LoadoutFieldSelection, LoadoutMateriaContainer, MateriaLoadoutProfile } from "../../core/model";
import { normalizeInclude } from "../../domain/rebirth/materiaLoadouts";
import { MateriaBar } from "./MateriaBar";
import { EMPTY, type EquipmentOptions, type MateriaOption, normalizeRecipe, normalizeSlots, slotFromOption } from "./shared";

export function RecipeEditor({ equipmentOptions, onRecipeChange, profile }: {
  equipmentOptions: EquipmentOptions;
  onRecipeChange: (patcher: (recipe: CharacterLoadoutRecipe) => CharacterLoadoutRecipe) => void;
  profile: MateriaLoadoutProfile;
}) {
  const { t } = useTranslation();
  const recipe = normalizeRecipe(profile.recipe);

  function setIncludeFlag(key: keyof LoadoutFieldSelection, value: boolean): void {
    onRecipeChange((current) => ({ ...current, include: normalizeInclude({ ...normalizeInclude(current.include), [key]: value }) }));
  }

  function setEquipment(field: "accessory" | "summon", value: number): void {
    onRecipeChange((current) => ({ ...current, [field]: value }));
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
        </div>
      </div>

      <div className="rb-stack rb-stack--sm">
        <SectionTitle>{t("materiaLoadouts.sectionMateria", { defaultValue: "Materia slots" })}</SectionTitle>
        <div className="pc-bars">
          <MateriaBar
            container="weapon"
            disabled={!recipe.include.weaponMateria}
            label={t("materiaLoadouts.weapon")}
            options={equipmentOptions.materia}
            slots={recipe.weaponMateria}
            onChange={(slot, option) => setMateria("weapon", slot, option)}
          />
          <MateriaBar
            container="armor"
            disabled={!recipe.include.armorMateria}
            label={t("materiaLoadouts.armor")}
            options={equipmentOptions.materia}
            slots={recipe.armorMateria}
            onChange={(slot, option) => setMateria("armor", slot, option)}
          />
        </div>
      </div>

      <div className="rb-stack rb-stack--sm">
        <SectionTitle>{t("materiaLoadouts.sectionGear", { defaultValue: "Accessory & summon" })}</SectionTitle>
        <div className="rb-grid">
          <SelectRow
            label={t("materiaLoadouts.accessory")}
            value={recipe.accessory ?? EMPTY}
            options={equipmentOptions.accessories.map((option) => ({ value: option.key, label: option.label }))}
            onChange={(value) => setEquipment("accessory", value)}
          />
          <SelectRow
            label={t("materiaLoadouts.summon")}
            value={recipe.summon ?? EMPTY}
            options={equipmentOptions.summons.map((option) => ({ value: option.key, label: option.label }))}
            onChange={(value) => setEquipment("summon", value)}
          />
        </div>
      </div>
    </div>
  );
}
