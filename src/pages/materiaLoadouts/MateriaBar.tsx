/** Materia bar: orbs with linked pairs and a searchable picker. */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { SelectPopup, Thumb } from "../../components/ui";
import type { LoadoutMateriaContainer, MateriaSlotRecipe } from "../../core/model";
import type { EquipmentMateriaSlotInfo } from "../../domain/rebirth/equipmentMateriaSlots";
import { getMateriaVisualByIndex } from "../../domain/rebirth/inventoryVisualAssets";
import { materiaName } from "../../domain/rebirth/materiaLoadouts";
import { playSfx } from "../../sfx";
import "../pages-c.css";
import { EMPTY, findOption, type MateriaOption, normalizeSlots, SLOT_COUNT } from "./shared";

export function MateriaBar({ container, disabled, label, options, slotInfo, slots, onChange }: {
  container: LoadoutMateriaContainer;
  disabled?: boolean;
  label: string;
  options: MateriaOption[];
  slotInfo?: EquipmentMateriaSlotInfo;
  slots: MateriaSlotRecipe[];
  onChange: (slot: number, option: MateriaOption) => void;
}) {
  const { t } = useTranslation();
  const [picker, setPicker] = useState<{ slot: number; anchor: HTMLElement } | null>(null);
  const emptyOption = options[0];

  const normalizedSlots = useMemo(() => normalizeSlots(slots, container), [slots, container]);

  const slotGroups = useMemo(() => {
    if (!slotInfo) {
      return Array.from({ length: SLOT_COUNT }, (_, i) => ({ kind: "single" as const, slot: i }));
    }
    const groups: Array<{ kind: "pair"; slotA: number; slotB: number } | { kind: "single"; slot: number }> = [];
    let idx = 0;
    for (const g of slotInfo.groupPattern) {
      if (g === "L") { groups.push({ kind: "pair", slotA: idx, slotB: idx + 1 }); idx += 2; }
      else { groups.push({ kind: "single", slot: idx }); idx += 1; }
    }
    return groups;
  }, [slotInfo]);

  const pickerOptions = useMemo(() => options.map((option) => ({
    ...option,
    value: option.key,
    icon: option.key !== EMPTY && option.index != null ? getMateriaVisualByIndex(option.index)?.src : undefined,
  })), [options]);

  function closePicker(): void {
    playSfx("modal_close");
    setPicker(null);
  }

  function selectOption(slot: number, option: MateriaOption): void {
    setPicker(null);
    playSfx(option.key === EMPTY ? "clear" : "confirm");
    onChange(slot, option);
  }

  function orbVisual(slotIndex: number) {
    const slot = normalizedSlots[slotIndex];
    if (slot.materiaId === EMPTY) return undefined;
    const materiaIndex = slot.materiaIndex ?? options.find((o) => o.key === slot.materiaId)?.index;

    return materiaIndex != null && materiaIndex !== EMPTY ? getMateriaVisualByIndex(materiaIndex) : undefined;
  }

  function renderOrb(slotIndex: number, pairPartner?: number) {
    const slot = normalizedSlots[slotIndex];
    const isSlotEmpty = slot.materiaId === EMPTY;
    const selected = isSlotEmpty ? undefined : findOption(options, slot.materiaId, slot.materiaIndex);
    const storedName = slot.materiaIndex === undefined ? slot.name ?? materiaName(undefined) : materiaName(slot.materiaIndex);
    const doesNotFit = Boolean(slotInfo) && slotIndex >= slotInfo!.totalSlots;
    const fullLabel = selected?.label ?? t("materiaLoadouts.notInSave", { name: storedName });
    const selectedLabel = doesNotFit ? t("materiaLoadouts.doesNotFit", { name: fullLabel }) : fullLabel;
    const visual = orbVisual(slotIndex);
    const partnerVisual = pairPartner !== undefined ? orbVisual(pairPartner) : undefined;
    const isLinkedSupportActive = pairPartner !== undefined && visual && partnerVisual
      && ((visual.tone === "blue" && partnerVisual.tone === "green") || (visual.tone === "green" && partnerVisual.tone === "blue"));

    return (
      <button
        key={slotIndex}
        type="button"
        className={`rb-orb${doesNotFit ? " pc-orb--extra" : ""}`}
        data-nav=""
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={picker?.slot === slotIndex}
        aria-label={isSlotEmpty
          ? t("materiaLoadouts.slotEmptyAria", { slot: slotIndex + 1 })
          : t("materiaLoadouts.slotAria", { label: selectedLabel, slot: slotIndex + 1 })}
        title={isSlotEmpty
          ? t("materiaLoadouts.slotEmptyTooltip", { slot: slotIndex + 1 })
          : t("materiaLoadouts.slotTooltip", { label: selectedLabel, slot: slotIndex + 1 })}
        style={{
          "--rb-orb-accent": visual ? `${visual.accent}bb` : undefined,
          "--rb-orb-accent-strong": visual?.accent,
          "--rb-orb-glow": isLinkedSupportActive
            ? `0 0 0 2px #6eb8ff88, 0 0 14px #6eb8ff55${visual ? `, 0 0 9px ${visual.accent}44` : ""}`
            : visual ? `0 0 9px ${visual.accent}44` : undefined,
        } as React.CSSProperties}
        onClick={(event) => { playSfx("select"); setPicker({ slot: slotIndex, anchor: event.currentTarget }); }}
        onKeyDown={(event) => {
          if (event.key === "Delete" || event.key === "Backspace") {
            event.preventDefault();
            onChange(slotIndex, emptyOption);
            playSfx("clear");
          }
        }}
      >
        {visual?.src ? (
          <span className="rb-orb__img-wrap"><Thumb src={visual.src} /></span>
        ) : (
          <span className="rb-orb__empty" />
        )}
      </button>
    );
  }

  function renderLink(slotA: number, slotB: number) {
    const visualA = orbVisual(slotA);
    const visualB = orbVisual(slotB);
    const bothFilled = normalizedSlots[slotA].materiaId !== EMPTY && normalizedSlots[slotB].materiaId !== EMPTY;
    const isActive = bothFilled
      && ((visualA?.tone === "blue" && visualB?.tone === "green") || (visualA?.tone === "green" && visualB?.tone === "blue"));
    return <span className={`rb-orb-link${isActive ? " rb-orb-link--active" : bothFilled ? " rb-orb-link--filled" : ""}`} />;
  }

  return (
    <div className="pc-bar">
      <span className={`pc-bar__label${disabled ? " pc-bar__label--off" : ""}`}>
        {label}
      </span>
      <div className="pc-bar__orbs">
        {slotGroups.map((group, gi) => (
          <span key={gi} className="pc-bar__group">
            {group.kind === "pair" ? (
              <>
                {renderOrb(group.slotA, group.slotB)}
                {renderLink(group.slotA, group.slotB)}
                {renderOrb(group.slotB, group.slotA)}
              </>
            ) : (
              renderOrb(group.slot)
            )}
          </span>
        ))}
        {slotInfo && Array.from({ length: SLOT_COUNT - slotInfo.totalSlots }, (_, i) => slotInfo.totalSlots + i).map((slot) => (
          // Filled slots the gear does not have stay visible, so they can be cleared.
          normalizedSlots[slot].materiaId === EMPTY
            ? <span key={`inactive-${slot}`} className="rb-orb rb-orb--inactive" aria-hidden />
            : <span key={`extra-${slot}`} className="pc-bar__group">{renderOrb(slot)}</span>
        ))}
      </div>

      {picker && (
        <SelectPopup
          anchor={picker.anchor}
          className="rb-popup--materia"
          label={`${label} ${t("common.slot", { number: picker.slot + 1 })}`}
          searchable
          searchPlaceholder={t("materiaLoadouts.searchMateria")}
          emptyText={t("materiaLoadouts.noMateriaFound")}
          options={pickerOptions}
          selectedIndex={pickerOptions.findIndex((option) => option.key === normalizedSlots[picker.slot]?.materiaId)}
          renderOption={(option) => (
            <span className="pc-opt">
              {option.icon ? (
                <span className="rb-orb__img-wrap"><Thumb src={option.icon} /></span>
              ) : (
                <span className="rb-orb__empty" />
              )}
              <span className="pc-opt__text">
                <span className="pc-opt__name">{option.key === EMPTY ? t("common.empty") : option.label}</span>
                {option.key !== EMPTY && option.ap !== undefined && (
                  <span className="rb-popup__caption">
                    {option.ap >= 999999 ? t("materiaLoadouts.maxAp") : `${option.ap.toLocaleString()} AP`}
                  </span>
                )}
              </span>
            </span>
          )}
          onSelect={(option) => selectOption(picker.slot, option)}
          onClose={closePicker}
        />
      )}
    </div>
  );
}
