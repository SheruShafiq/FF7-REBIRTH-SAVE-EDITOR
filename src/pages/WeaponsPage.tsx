/**
 * Weapon inventory: 128 slots as equipment-screen rows (icon + name +
 * searchable weapon picker). Virtualized; bulk add reachable from the header.
 */
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { InventoryManagerDialog } from "../components/InventoryManagerDialog";
import { GameButton, PillHeader, SearchField, SelectPopup, ToggleRow, VirtualList } from "../components/ui";
import { getWeaponVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";
import { useHints } from "../input/hints";
import { BULK_PARAM } from "../layouts/EditorLayout";
import { useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";

const EMPTY_INDEX = 0xffffffff;

interface WeaponOption {
  key: number;
  label: string;
  group: string;
}

interface WeaponSlot {
  slotIndex: number;
  weaponIndex: number;
  weaponName: string;
}

export default function WeaponsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { editor, notifyChange } = useSave();
  const [query, setQuery] = useState("");
  const [showEmpty, setShowEmpty] = useState(false);
  const [inventoryManagerOpen, setInventoryManagerOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.pickWeapon", "Pick weapon") },
    { action: "back", label: t("hints.back", "Back") },
  ]);

  function handleQueryChange(value: string): void {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => playSfx("typing"), 300);
    setQuery(value);
  }

  const weaponOptions: WeaponOption[] = useMemo(() => {
    const resource = editor.getWeaponsResourceMap();
    const groups = editor.getWeaponsGroups();
    const groupFor = (idx: number): string => groups.find((g) => g.options.includes(idx))?.name ?? "Other";

    return Object.entries(resource)
      .filter(([k]) => Number(k) !== EMPTY_INDEX)
      .map(([k, v]) => ({ key: Number(k), label: v as string, group: groupFor(Number(k)) }));
  }, [editor]);

  const slots: WeaponSlot[] = useMemo(() => {
    void revision;
    const resource = editor.getWeaponsResourceMap();
    return Array.from({ length: 128 }, (_, i) => {
      const weaponIndex = editor.getWeaponSlotIndex(i);
      return {
        slotIndex: i,
        weaponIndex,
        weaponName: weaponIndex === EMPTY_INDEX ? "" : ((resource[weaponIndex] as string) ?? "Unknown"),
      };
    });
  }, [editor, revision]);

  const visibleSlots = useMemo(
    () => slots.filter((slot) => {
      if (!showEmpty && slot.weaponIndex === EMPTY_INDEX) return false;
      if (query && !slot.weaponName.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    }),
    [slots, showEmpty, query],
  );

  const occupiedCount = useMemo(() => slots.filter((s) => s.weaponIndex !== EMPTY_INDEX).length, [slots]);

  function setSlot(slotIndex: number, weaponIndex: number): void {
    playSfx(weaponIndex === EMPTY_INDEX ? "clear" : "select");
    editor.setWeaponSlot(slotIndex, weaponIndex);
    notifyChange();
    setRevision((r) => r + 1);
  }

  return (
    <div className="rb-page">
      <div className="rb-page__head">
        <PillHeader>{t("sections.weapons", "Weapons")}</PillHeader>
        <span className="rb-faint" style={{ fontSize: 12 }}>
          {t("weapons.occupiedSlots", { occupied: occupiedCount, total: 128 })}
        </span>
        <div className="rb-page__head-actions">
          <GameButton
            size="sm"
            variant="primary"
            description={t("bulk.openWeaponsDesc", "Fill empty slots with many weapons at once")}
            onClick={() => navigate(`?${BULK_PARAM}=weapons`)}
          >
            ◇ {t("bulk.open", "Bulk Add")}
          </GameButton>
          <GameButton
            size="sm"
            description={t("inventoryTools.openDesc", "Add one selected entry, delete an owned entry, or filter by type.")}
            sfx={null}
            onClick={() => {
              playSfx("modal_open");
              setInventoryManagerOpen(true);
            }}
          >
            + {t("inventoryTools.open", "Add / Delete")}
          </GameButton>
        </div>
      </div>

      <p className="rb-muted" style={{ margin: "0 0 12px", fontSize: 12.5 }}>{t("weapons.usage")}</p>

      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <SearchField
          value={query}
          onValueChange={handleQueryChange}
          placeholder={t("weapons.filter")}
          style={{ flex: "1 1 240px", maxWidth: 380 }}
        />
        <div style={{ width: 280 }}>
          <ToggleRow
            label={t("weapons.showEmptySlots")}
            checked={showEmpty}
            description={t("weapons.showEmptyDesc", "Show unoccupied inventory slots so you can fill them.")}
            onChange={setShowEmpty}
          />
        </div>
      </div>

      {visibleSlots.length === 0 ? (
        <p className="rb-muted" style={{ textAlign: "center", padding: 24 }}>{t("weapons.noMatches")}</p>
      ) : (
        <VirtualList
          items={visibleSlots}
          itemHeight={42}
          height="calc(100vh - 320px)"
          renderItem={(slot) => {
            const isEmpty = slot.weaponIndex === EMPTY_INDEX;
            const visual = isEmpty ? undefined : getWeaponVisualByIndex(slot.weaponIndex);
            return (
              <div style={{ padding: "0 2px 3px 0", display: "flex", gap: 6, alignItems: "stretch" }} data-weapon-slot={slot.slotIndex}>
                <span className="rb-faint" style={{ width: 30, textAlign: "right", fontSize: 11, alignSelf: "center", flexShrink: 0 }}>
                  {slot.slotIndex + 1}
                </span>
                <button
                  type="button"
                  className="rb-list-row"
                  data-nav=""
                  style={{ flex: 1 }}
                  onClick={() => { playSfx("modal_open"); setPickerSlot(slot.slotIndex); }}
                >
                  {visual?.src ? (
                    <img className="rb-list-row__icon" src={visual.src} alt="" loading="lazy" />
                  ) : (
                    <span className="rb-list-row__icon--placeholder">◇</span>
                  )}
                  <span className="rb-list-row__name" style={isEmpty ? { color: "var(--rb-text-faint)" } : undefined}>
                    {isEmpty ? t("weapons.emptyPlaceholder") : slot.weaponName}
                  </span>
                </button>
                {!isEmpty && (
                  <GameButton
                    size="sm"
                    variant="ghost"
                    sfx={null}
                    aria-label={t("weapons.removeWeaponFromSlot")}
                    description={t("weapons.removeFromInventory")}
                    onClick={() => setSlot(slot.slotIndex, EMPTY_INDEX)}
                  >
                    ✕
                  </GameButton>
                )}
              </div>
            );
          }}
        />
      )}

      {pickerSlot !== null && (
        <SelectPopup
          anchor={document.querySelector(`[data-weapon-slot="${pickerSlot}"] .rb-list-row`)}
          options={weaponOptions.map((option) => ({
            value: option.key,
            label: option.label,
            icon: getWeaponVisualByIndex(option.key)?.src,
          }))}
          selectedIndex={weaponOptions.findIndex((option) => option.key === slots[pickerSlot]?.weaponIndex)}
          groupOf={(option) => weaponOptions.find((o) => o.key === option.value)?.group}
          onSelect={(option) => {
            const slot = pickerSlot;
            setPickerSlot(null);
            if (slot !== null) setSlot(slot, option.value as number);
          }}
          onClose={() => { playSfx("modal_close"); setPickerSlot(null); }}
        />
      )}
      {inventoryManagerOpen && (
        <InventoryManagerDialog
          defaultKind="weapon"
          open
          onClose={() => setInventoryManagerOpen(false)}
        />
      )}
    </div>
  );
}
