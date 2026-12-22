/**
 * Weapon inventory: 128 slots as equipment-screen rows (icon + name +
 * searchable weapon picker). Virtualized; bulk add reachable from the header.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { track } from "../analytics";
import { InventoryManagerDialog } from "../components/InventoryManagerDialog";
import { DialogShell, EmptyState, GameButton, IconButton, Icons, PageHeader, Panel, SearchField, SelectPopup, Thumb, Toolbar, VirtualList } from "../components/ui";
import { EquippedGearDeleteError } from "../domain/rebirth/bulkInventory";
import { getWeaponVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";
import { characterName } from "../domain/rebirth/materiaLoadouts";
import { readWeaponWearers } from "../domain/rebirth/weaponWearers";
import { localizeDomainError } from "../domainErrors";
import { localizeCharacterName } from "../i18nUtils";
import { useDescriptionHandlers } from "../input/description";
import { useHints } from "../input/hints";
import { BULK_PARAM } from "../layouts/EditorLayout";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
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
  /** Characters who carry this weapon right now. */
  wearers: string[];
}

export default function WeaponsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { editor, notifyChange, revision } = useSave();
  const [query, setQuery] = useState("");
  const [showEmpty, setShowEmpty] = useState(false);
  const [inventoryManagerOpen, setInventoryManagerOpen] = useState(false);
  const [picker, setPicker] = useState<{ slot: number; anchor: HTMLElement } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<WeaponSlot | null>(null);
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
    const wearers = readWeaponWearers(editor.getSaveFile().dataView);
    return Array.from({ length: 128 }, (_, i) => {
      const weaponIndex = editor.getWeaponSlotIndex(i);
      return {
        slotIndex: i,
        weaponIndex,
        weaponName: weaponIndex === EMPTY_INDEX ? "" : ((resource[weaponIndex] as string) ?? t("common.unknown")),
        wearers: (wearers.get(i) ?? []).map((id) => localizeCharacterName(t, id, characterName(id))),
      };
    });
  }, [editor, revision, t]);

  const visibleSlots = useMemo(
    () => slots.filter((slot) => {
      if (!showEmpty && slot.weaponIndex === EMPTY_INDEX) return false;
      if (query && !slot.weaponName.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    }),
    [slots, showEmpty, query],
  );

  const occupiedCount = useMemo(() => slots.filter((s) => s.weaponIndex !== EMPTY_INDEX).length, [slots]);

  function commitEdit(): void {
    track("feature_used", { feature: "weapon_slot" });
    notifyChange();
  }

  function setSlot(slotIndex: number, weaponIndex: number): void {
    playSfx("select");
    editor.setWeaponSlot(slotIndex, weaponIndex);
    commitEdit();
  }

  function explainWorn(name: string, characters: string[]): void {
    toast.error(t("inventoryTools.equippedGearDeleteBy", { characters: characters.join(", "), name }));
  }

  function requestDelete(slot: WeaponSlot): void {
    if (slot.wearers.length > 0) {
      explainWorn(slot.weaponName, slot.wearers);
      return;
    }
    playSfx("modal_open");
    setPendingDelete(slot);
  }

  function confirmDelete(): void {
    if (!pendingDelete) return;
    const { slotIndex, weaponName } = pendingDelete;
    setPendingDelete(null);
    try {
      editor.deleteInventoryEntry({ kind: "weapon", slot: slotIndex });
    } catch (error) {
      if (error instanceof EquippedGearDeleteError) {
        explainWorn(weaponName, error.characterIds.map((id) => localizeCharacterName(t, id, characterName(id))));
      } else {
        toast.error(localizeDomainError(error, t));
      }
      return;
    }
    playSfx("clear");
    commitEdit();
    toast.success(t("inventoryTools.deleted", { name: weaponName }));
  }

  const pickerRow = picker ? slots[picker.slot] : undefined;
  const pickerOptions = useMemo(() => {
    // A carried weapon can only become another weapon of the same character.
    const group = pickerRow?.wearers.length ? weaponOptions.find((option) => option.key === pickerRow.weaponIndex)?.group : undefined;
    return weaponOptions
      .filter((option) => !group || option.group === group)
      .map((option) => ({ value: option.key, label: option.label, group: option.group, icon: getWeaponVisualByIndex(option.key)?.src }));
  }, [pickerRow, weaponOptions]);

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
                    aria-haspopup="listbox"
                    aria-label={isEmpty
                      ? t("weapons.rowEmpty", { row: slot.slotIndex + 1 })
                      : t(slot.wearers.length ? "weapons.rowWorn" : "weapons.row", { row: slot.slotIndex + 1, name: slot.weaponName, characters: slot.wearers.join(", ") })}
                    onClick={(event) => { playSfx("modal_open"); setPicker({ slot: slot.slotIndex, anchor: event.currentTarget }); }}
                  >
                    {visual?.src ? (
                      <Thumb className="rb-list-row__icon" src={visual.src} />
                    ) : (
                      <span className="rb-list-row__icon--placeholder"><Icons.Swords size={13} aria-hidden /></span>
                    )}
                    <span className={`rb-list-row__name${isEmpty ? " weapon-slot__name--empty" : ""}`}>
                      {isEmpty ? t("weapons.emptyPlaceholder") : slot.weaponName}
                    </span>
                    {slot.wearers.length > 0 && <span className="rb-list-row__meta">{t("weapons.wornBy", { characters: slot.wearers.join(", ") })}</span>}
                  </button>
                  {!isEmpty && (
                    <IconButton
                      icon={Icons.Trash2}
                      label={t("weapons.removeNamed", { name: slot.weaponName, row: slot.slotIndex + 1 })}
                      description={t("weapons.removeFromInventory")}
                      className="weapon-slot__delete"
                      sfx={null}
                      onClick={() => requestDelete(slot)}
                    />
                  )}
                </div>
              );
            }}
          />
        )}
      </Panel>

      {picker && (
        <SelectPopup
          anchor={picker.anchor}
          label={t("weapons.pickFor", { row: picker.slot + 1 })}
          options={pickerOptions}
          selectedIndex={pickerOptions.findIndex((option) => option.value === pickerRow?.weaponIndex)}
          groupOf={(option) => option.group}
          onSelect={(option) => {
            setPicker(null);
            setSlot(picker.slot, option.value);
          }}
          onClose={() => { playSfx("modal_close"); setPicker(null); }}
        />
      )}
      <DialogShell
        open={!!pendingDelete}
        title={t("inventoryTools.deleteTitle")}
        onClose={() => setPendingDelete(null)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => setPendingDelete(null)}>{t("common.cancel")}</GameButton>
            <GameButton variant="danger" icon={Icons.Trash2} sfx={null} onClick={confirmDelete}>{t("common.delete")}</GameButton>
          </>
        )}
      >
        <p className="rb-note">{t("weapons.deleteBody", { name: pendingDelete?.weaponName ?? "" })}</p>
      </DialogShell>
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
