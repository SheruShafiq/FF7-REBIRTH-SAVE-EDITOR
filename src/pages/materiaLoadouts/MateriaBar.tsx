/** Materia bar: orbs with linked pairs and a searchable dark picker popup. */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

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
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const anchorRefs = useRef<(HTMLElement | null)[]>(Array.from({ length: SLOT_COUNT }, () => null));
  const popupRef = useRef<HTMLDivElement>(null);
  const emptyOption = options[0];

  const normalizedSlots = useMemo(() => normalizeSlots(slots, container), [slots, container]);
  const pickerSelectedKey = pickerSlot === null ? undefined : normalizedSlots[pickerSlot]?.materiaId;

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

  const filteredOptions = useMemo(
    () => (query ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase())) : options),
    [options, query],
  );

  useEffect(() => {
    if (pickerSlot === null) return;
    const popup = popupRef.current;
    if (!popup) return;

    const anchor = anchorRefs.current[pickerSlot];
    const rect = anchor?.getBoundingClientRect();
    if (rect) {
      popup.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - popup.offsetWidth - 12))}px`;
      const top = rect.bottom + 6;
      popup.style.top = top + popup.offsetHeight > window.innerHeight - 8
        ? `${Math.max(8, rect.top - popup.offsetHeight - 6)}px`
        : `${top}px`;
    }
    popup.querySelector<HTMLInputElement>("input")?.focus();

    const onBack = (event: Event) => { event.preventDefault(); event.stopPropagation(); closePicker(); };
    popup.addEventListener("game-back", onBack);
    return () => popup.removeEventListener("game-back", onBack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickerSlot]);

  function openPicker(slotIndex: number): void {
    setQuery("");
    setPickerSlot(slotIndex);
    playSfx("select");
  }

  function closePicker(): void {
    const prev = pickerSlot;
    setPickerSlot(null);
    if (prev !== null) requestAnimationFrame(() => anchorRefs.current[prev]?.focus());
  }

  function selectOption(option: MateriaOption): void {
    if (pickerSlot === null) return;
    onChange(pickerSlot, option);
    playSfx(option.key === EMPTY ? "clear" : "confirm");
    closePicker();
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
        ref={(el) => { anchorRefs.current[slotIndex] = el; }}
        className={`rb-orb${doesNotFit ? " pc-orb--extra" : ""}`}
        data-nav=""
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={pickerSlot === slotIndex}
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
        onClick={() => openPicker(slotIndex)}
        onKeyDown={(event) => {
          if (event.key === "Delete" || event.key === "Backspace") {
            event.preventDefault();
            onChange(slotIndex, emptyOption);
            playSfx("clear");
          }
        }}
      >
        {visual?.src ? (
          <span className="rb-orb__img-wrap"><img src={visual.src} alt="" /></span>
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

      {pickerSlot !== null && createPortal(
        <>
          <div className="pc-scrim" onClick={closePicker} />
          <div ref={popupRef} className="rb-darkpopup" role="dialog" aria-label={label} data-nav-scope="">
            <div className="rb-darkpopup__search">
              <input
                data-nav=""
                placeholder={t("materiaLoadouts.searchMateria")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && filteredOptions[0]) {
                    event.preventDefault();
                    selectOption(filteredOptions[0]);
                  }
                }}
              />
            </div>
            <div className="rb-darkpopup__list" role="listbox" aria-label={label}>
              {filteredOptions.slice(0, 200).map((option) => {
                const isEmptyOpt = option.key === EMPTY;
                const visual = !isEmptyOpt && option.index != null ? getMateriaVisualByIndex(option.index) : undefined;
                return (
                  <button
                    key={option.key}
                    type="button"
                    role="option"
                    aria-selected={option.key === pickerSelectedKey}
                    className="rb-darkpopup__option"
                    data-nav=""
                    onClick={() => selectOption(option)}
                  >
                    <span className="pc-opt">
                      {visual?.src ? (
                        <span className="rb-orb__img-wrap"><img src={visual.src} alt="" /></span>
                      ) : (
                        <span className="rb-orb__empty" />
                      )}
                      <span className="pc-opt__text">
                        <span className="pc-opt__name">{option.label}</span>
                        {!isEmptyOpt && option.ap !== undefined && (
                          <span className="rb-darkpopup__caption">
                            {option.ap >= 999999 ? t("materiaLoadouts.maxAp") : `${option.ap.toLocaleString()} AP`}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}
              {filteredOptions.length === 0 && (
                <p className="rb-note pc-popup-empty">{t("materiaLoadouts.noMateriaFound")}</p>
              )}
            </div>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}
