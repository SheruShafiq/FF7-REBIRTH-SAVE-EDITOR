/**
 * Weapon inventory: 128 slots as equipment-screen rows (icon + name +
 * searchable weapon picker). Virtualized; bulk add reachable from the header.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { track } from "../analytics";
import { InventoryManagerDialog } from "../components/InventoryManagerDialog";
import { EmptyState, GameButton, IconButton, Icons, PageHeader, Panel, SearchField, SelectPopup, Toolbar, VirtualList } from "../components/ui";
import { getWeaponVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";
import { useDescriptionHandlers } from "../input/description";
import { useHints } from "../input/hints";
import { BULK_PARAM } from "../layouts/EditorLayout";
import { useSave } from "../providers/SaveProvider";
import { playSfx, useTypingSfx } from "../sfx";
import "./pages-a.css";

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
  const { editor, notifyChange, revision } = useSave();
  const [query, setQuery] = useState("");
  const [showEmpty, setShowEmpty] = useState(false);
  const [inventoryManagerOpen, setInventoryManagerOpen] = useState(false);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const playTyping = useTypingSfx();
  const showEmptyHandlers = useDescriptionHandlers(t("weapons.showEmptyDesc", "Show unoccupied inventory slots so you can fill them."));

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.pickWeapon", "Pick weapon") },
    { action: "back", label: t("hints.overview", "Overview") },
  ]);

  function handleQueryChange(value: string): void {
    playTyping();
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

  // Keyed on the global save revision so edits made elsewhere (Bulk Add, the
  // Add/Delete dialog, imports) refresh the slot list and occupied count.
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
    track("feature_used", { feature: "weapon_slot" });
    notifyChange();
  }

  const showEmptyDesc = t("weapons.showEmptyDesc", "Show unoccupied inventory slots so you can fill them.");

  return (
    <div className="rb-page">
      <PageHeader
        title={t("sections.weapons", "Weapons")}
        description={t("weapons.usage")}
        meta={t("weapons.occupiedSlots", { occupied: occupiedCount, total: 128 })}
        actions={(
          <>
            <GameButton
              variant="primary"
              icon={Icons.Package}
              description={t("bulk.openWeaponsDesc", "Fill empty slots with many weapons at once")}
              onClick={() => navigate(`?${BULK_PARAM}=weapons`)}
            >
              {t("bulk.open", "Bulk Add")}
            </GameButton>
            <GameButton
              icon={Icons.Plus}
              description={t("inventoryTools.openDesc", "Add one selected entry, delete an owned entry, or filter by type.")}
              sfx={null}
              onClick={() => {
                playSfx("modal_open");
                setInventoryManagerOpen(true);
              }}
            >
              {t("inventoryTools.open", "Add / Delete")}
            </GameButton>
          </>
        )}
      />

      <Toolbar>
        <SearchField
          value={query}
          onValueChange={handleQueryChange}
          placeholder={t("weapons.filter")}
        />
        <button
          type="button"
          className="rb-toolbar__toggle"
          data-nav=""
          aria-pressed={showEmpty}
          title={showEmptyDesc}
          {...showEmptyHandlers}
          onClick={() => { playSfx(showEmpty ? "toggle_off" : "toggle_on"); setShowEmpty((v) => !v); }}
        >
          {showEmpty ? <Icons.Eye size={15} aria-hidden /> : <Icons.EyeOff size={15} aria-hidden />}
          {t("weapons.showEmptySlots")}
        </button>
      </Toolbar>

      <Panel
        flush
        title={t("weapons.slotsTitle", "Weapon slots")}
        aside={t("weapons.shownSlots", { defaultValue: "{{count}} shown", count: visibleSlots.length })}
      >
        {visibleSlots.length === 0 ? (
          <EmptyState icon={Icons.Swords} title={t("weapons.noMatches")} />
        ) : (
          <VirtualList
            items={visibleSlots}
            itemHeight={44}
            height={`min(${visibleSlots.length * 44 + 16}px, clamp(320px, calc(100dvh - 380px), 760px))`}
            className="weapon-list"
            renderItem={(slot) => {
              const isEmpty = slot.weaponIndex === EMPTY_INDEX;
              const visual = isEmpty ? undefined : getWeaponVisualByIndex(slot.weaponIndex);
              return (
                <div className="weapon-slot" data-weapon-slot={slot.slotIndex}>
                  <span className="weapon-slot__no">{slot.slotIndex + 1}</span>
                  <button
                    type="button"
                    className="rb-list-row"
                    data-nav=""
                    onClick={() => { playSfx("modal_open"); setPickerSlot(slot.slotIndex); }}
                  >
                    {visual?.src ? (
                      <img className="rb-list-row__icon" src={visual.src} alt="" loading="lazy" />
                    ) : (
                      <span className="rb-list-row__icon--placeholder"><Icons.Swords size={13} aria-hidden /></span>
                    )}
                    <span className={`rb-list-row__name${isEmpty ? " weapon-slot__name--empty" : ""}`}>
                      {isEmpty ? t("weapons.emptyPlaceholder") : slot.weaponName}
                    </span>
                  </button>
                  {!isEmpty && (
                    <IconButton
                      icon={Icons.Trash2}
                      label={t("weapons.removeWeaponFromSlot")}
                      description={t("weapons.removeFromInventory")}
                      className="weapon-slot__delete"
                      sfx={null}
                      onClick={() => setSlot(slot.slotIndex, EMPTY_INDEX)}
                    />
                  )}
                </div>
              );
            }}
          />
        )}
      </Panel>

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
