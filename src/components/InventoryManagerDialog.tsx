import type { TFunction } from "i18next";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import "./dialogs.css";
import { Badge, DialogShell, EmptyState, GameButton, Icons, NumberRow, SearchField, SectionTitle, SelectRow, Thumb, VirtualList } from "./ui";
import { getItemVisualByIndex, getMateriaVisualByIndex, getWeaponVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";
import { itemList, itemTypes, materiaList, materiaTypes, weaponList } from "../domain/rebirth/resource";
import { EquippedGearDeleteError, type InventoryEntryKind } from "../domain/rebirth/bulkInventory";
import { characterName } from "../domain/rebirth/materiaLoadouts";
import { localizeDomainError } from "../domainErrors";
import { localizeCharacterName } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";

type ManagedKind = InventoryEntryKind;

interface InventoryManagerDialogProps {
  defaultKind?: ManagedKind;
  defaultItemType?: number;
  open: boolean;
  onClose: () => void;
}

interface InventorySnapshot {
  items: Array<{ index: number; quantity: number; slot: number; type: number }>;
  materia: Array<{ ap: number; index: number; level: number; slot: number }>;
  weapons: Array<{ index: number; slot: number }>;
}

interface ExistingEntry {
  ap?: number;
  equippedBy?: number;
  icon?: string;
  index: number;
  kind: ManagedKind;
  label: string;
  level?: number;
  quantity?: number;
  slot: number;
  type?: number;
  typeLabel?: string;
}

const ALL_TYPES = -1;

export function InventoryManagerDialog({ defaultKind = "generic", defaultItemType, open, onClose }: InventoryManagerDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { editor, notifyChange, revision } = useSave();
  const [kind, setKind] = useState<ManagedKind>(defaultKind);
  const [itemType, setItemType] = useState<number>(defaultItemType ?? ALL_TYPES);
  const [materiaType, setMateriaType] = useState<number>(ALL_TYPES);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [materiaLevelMode, setMateriaLevelMode] = useState<"max" | "specific">("max");
  const [materiaLevel, setMateriaLevel] = useState(1);
  const [pendingDelete, setPendingDelete] = useState<ExistingEntry | null>(null);

  const catalog = useMemo(() => {
    if (kind === "weapon") {
      return weaponList.map((entry) => ({ index: entry.index, label: entry.name, type: 0x3 }));
    }

    if (kind === "materia") {
      return materiaList
        .filter((entry) => materiaType === ALL_TYPES || entry.type === materiaType)
        .map((entry) => ({ index: entry.index, label: entry.name, maxLevel: entry.ap.length, type: entry.type }));
    }

    return itemList
      .filter((entry) => entry.type !== 0x3 && entry.type !== 0x6)
      .filter((entry) => itemType === ALL_TYPES || entry.type === itemType)
      .map((entry) => ({ index: entry.index, label: entry.name, type: entry.type }));
  }, [itemType, kind, materiaType]);

  const selectedCatalogEntry = catalog.find((entry) => entry.index === selectedIndex) ?? catalog[0];
  const selectedValue = selectedCatalogEntry?.index ?? 0;
  const existingEntries = useMemo(() => {
    void revision;
    return buildExistingEntries(editor.getInventorySnapshot(), t);
  }, [editor, revision, t]);
  const visibleEntries = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return existingEntries
      .filter((entry) => entry.kind === kind)
      .filter((entry) => kind !== "generic" || itemType === ALL_TYPES || entry.type === itemType)
      .filter((entry) => kind !== "materia" || materiaType === ALL_TYPES || entry.type === materiaType)
      .filter((entry) => (
        !normalizedQuery
        || entry.label.toLowerCase().includes(normalizedQuery)
        || entry.typeLabel?.toLowerCase().includes(normalizedQuery)
        || `0x${entry.index.toString(16)}`.includes(normalizedQuery)
      ));
  }, [existingEntries, itemType, kind, materiaType, query]);

  function commitMutation(message: string): void {
    notifyChange();
    toast.success(message);
  }

  function handleAdd(): void {
    if (!selectedCatalogEntry) {
      toast.info(t("inventoryTools.noSelection", "Choose an entry to add first."));
      return;
    }

    const result = editor.addInventoryEntry({
      index: selectedCatalogEntry.index,
      itemType: kind === "generic" ? selectedCatalogEntry.type : undefined,
      kind,
      materiaLevelMode,
      materiaTargetLevel: materiaLevel,
      quantity,
    });

    if (result.added > 0 || result.updated > 0) {
      track("feature_used", { feature: "inventory_add" });
      commitMutation(t("inventoryTools.added", { defaultValue: "Inventory updated.", name: selectedCatalogEntry.label }));
      return;
    }

    toast.error(result.messages[0] || t("inventoryTools.addFailed", "Could not add that entry."));
  }

  function confirmDelete(): void {
    if (!pendingDelete) return;

    let result: ReturnType<typeof editor.deleteInventoryEntry>;
    try {
      result = editor.deleteInventoryEntry({ kind: pendingDelete.kind, slot: pendingDelete.slot });
    } catch (error) {
      if (error instanceof EquippedGearDeleteError) {
        // Refused before any write: nothing changed, so there is nothing to re-render.
        toast.error(t("inventoryTools.equippedGearDeleteBy", {
          characters: error.characterIds.map((id) => localizeCharacterName(t, id, characterName(id))).join(", "),
          name: pendingDelete.label,
        }));
      } else {
        // Unexpected failure: the editor rolls back, but re-read the save to be safe.
        notifyChange();
        toast.error(localizeDomainError(error, t));
      }
      setPendingDelete(null);
      return;
    }

    if (result.deleted > 0) {
      track("feature_used", { feature: "inventory_delete" });
      commitMutation(t("inventoryTools.deleted", { defaultValue: "Removed {{name}}.", name: pendingDelete.label }));
      setPendingDelete(null);
      return;
    }

    toast.error(result.messages[0] || t("inventoryTools.deleteFailed", "Could not remove that entry."));
    setPendingDelete(null);
  }

  return (
    <>
      <DialogShell
        open={open}
        width={760}
        title={t("inventoryTools.title", "Inventory Manager")}
        description={t("inventoryTools.description", "Add one selected entry, filter owned entries by type, or remove entries from this save. Bulk Add remains available for full-category fills.")}
        onClose={onClose}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={onClose}>{t("common.close", "Close")}</GameButton>
            <GameButton variant="primary" icon={Icons.Plus} sfx={null} disabled={!selectedCatalogEntry} onClick={handleAdd}>
              {t("common.add", "Add")}
            </GameButton>
          </>
        )}
      >
        <SectionTitle>{t("inventoryTools.add", { defaultValue: "Add Entry" })}</SectionTitle>
        <div className="rb-rows">
          <SelectRow
            label={t("inventoryTools.kind", "Inventory Kind")}
            value={kind}
            options={[
              { value: "generic" as const, label: t("inventoryTools.items", "Items / Gear") },
              { value: "materia" as const, label: t("inventoryTools.materia", "Materia") },
              { value: "weapon" as const, label: t("inventoryTools.weapons", "Weapons") },
            ]}
            onChange={(nextKind) => {
              setKind(nextKind);
              setSelectedIndex(null);
            }}
          />
          {kind === "generic" && (
            <SelectRow
              label={t("inventoryTools.type", "Filter by Type")}
              value={itemType}
              options={[
                { value: ALL_TYPES, label: t("common.all", "All") },
                ...itemTypes
                  .filter((entry) => entry.index !== 0x3 && entry.index !== 0x6)
                  .map((entry) => ({ value: entry.index, label: entry.name })),
              ]}
              onChange={(value) => {
                setItemType(value);
                setSelectedIndex(null);
              }}
            />
          )}
          {kind === "materia" && (
            <SelectRow
              label={t("inventoryTools.type", "Filter by Type")}
              value={materiaType}
              options={[
                { value: ALL_TYPES, label: t("common.all", "All") },
                ...materiaTypes.map((entry) => ({ value: entry.index, label: entry.name })),
              ]}
              onChange={(value) => {
                setMateriaType(value);
                setSelectedIndex(null);
              }}
            />
          )}
          <SelectRow
            label={t("inventoryTools.entry", "Entry")}
            value={selectedValue}
            options={catalog.map((entry) => ({ value: entry.index, label: entry.label }))}
            onChange={setSelectedIndex}
          />
          {kind === "generic" && (
            <NumberRow
              label={t("inventory.quantity", "Quantity")}
              value={quantity}
              min={1}
              max={99}
              onCommit={setQuantity}
            />
          )}
          {kind === "materia" && (
            <>
              <SelectRow
                label={t("bulkInventory.materiaLevel", "Materia Level")}
                value={materiaLevelMode}
                options={[
                  { value: "max" as const, label: t("bulkInventory.maxLevelAp", "Max Level + AP") },
                  { value: "specific" as const, label: t("bulkInventory.specificLevel", "Specific Level") },
                ]}
                onChange={setMateriaLevelMode}
              />
              <NumberRow
                label={t("bulkInventory.level", "Level")}
                value={materiaLevel}
                min={1}
                max={5}
                disabled={materiaLevelMode !== "specific"}
                onCommit={setMateriaLevel}
              />
            </>
          )}
        </div>

        <div className="rb-inv-owned">
          <SectionTitle aside={<Badge>{visibleEntries.length}</Badge>}>{t("inventoryTools.owned", "Owned Entries")}</SectionTitle>
          <SearchField
            value={query}
            onValueChange={setQuery}
            placeholder={t("editor.searchPlaceholder", "Search...")}
          />
        </div>

        {visibleEntries.length === 0 ? (
          <EmptyState icon={Icons.Package} title={t("inventoryTools.noEntries", "No entries match the current filters.")} />
        ) : (
          <VirtualList
            items={visibleEntries}
            itemHeight={46}
            height={Math.min(visibleEntries.length * 46 + 4, 320)}
            renderItem={(entry) => (
              <div className="rb-inv-row-wrap">
                <div className="rb-inv-row">
                  {entry.icon ? (
                    <Thumb className="rb-inv-row__icon" src={entry.icon} />
                  ) : (
                    <span className="rb-inv-row__icon--placeholder"><Icons.Package size={14} aria-hidden /></span>
                  )}
                  <span className="rb-inv-row__text">
                    <span className="rb-inv-row__name">{entry.label}</span>
                    <span className="rb-inv-row__meta">
                      {entry.typeLabel ? `${entry.typeLabel} · ` : ""}
                      {t("common.slot", { defaultValue: "Slot {{number}}", number: entry.slot + 1 })}
                      {entry.quantity !== undefined ? ` · ${t("inventory.quantity", "Quantity")} ${entry.quantity}` : ""}
                      {entry.level !== undefined ? ` · ${t("inventoryTools.levelShort", { level: entry.level })}` : ""}
                    </span>
                  </span>
                  <span className="rb-inv-row__id">0x{entry.index.toString(16)}</span>
                  <GameButton size="sm" variant="danger" icon={Icons.Trash2} sfx={null} aria-label={t("inventoryTools.deleteNamed", { name: entry.label, slot: entry.slot + 1 })} onClick={() => setPendingDelete(entry)}>
                    {t("common.delete", "Delete")}
                  </GameButton>
                </div>
              </div>
            )}
          />
        )}
      </DialogShell>

      <DialogShell
        open={!!pendingDelete}
        title={t("inventoryTools.deleteTitle", "Delete Entry?")}
        onClose={() => setPendingDelete(null)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => setPendingDelete(null)}>{t("common.cancel", "Cancel")}</GameButton>
            <GameButton variant="danger" icon={Icons.Trash2} sfx={null} onClick={confirmDelete}>{t("common.delete", "Delete")}</GameButton>
          </>
        )}
      >
        <div className="rb-callout-box rb-callout-box--danger">
          <Icons.AlertTriangle size={16} aria-hidden />
          <span>{t("inventoryTools.deleteBody", { defaultValue: "Remove {{name}} from this save? Equipped materia will also be removed from character slots.", name: pendingDelete?.label ?? "" })}</span>
        </div>
      </DialogShell>
    </>
  );
}

function buildExistingEntries(snapshot: InventorySnapshot, t: TFunction): ExistingEntry[] {
  const itemByIndex = new Map(itemList.map((entry) => [entry.index, entry]));
  const itemTypeByIndex = new Map(itemTypes.map((entry) => [entry.index, entry.name]));
  const materiaByIndex = new Map(materiaList.map((entry) => [entry.index, entry]));
  const materiaTypeByIndex = new Map(materiaTypes.map((entry) => [entry.index, entry.name]));
  const weaponByIndex = new Map(weaponList.map((entry) => [entry.index, entry.name]));

  return [
    ...snapshot.items.map((entry): ExistingEntry => {
      const item = itemByIndex.get(entry.index);

      return {
        icon: getItemVisualByIndex(entry.index)?.src,
        index: entry.index,
        kind: "generic",
        label: item?.name ?? `Item 0x${entry.index.toString(16)}`,
        quantity: entry.quantity,
        slot: entry.slot,
        type: entry.type,
        typeLabel: itemTypeByIndex.get(entry.type),
      };
    }),
    ...snapshot.materia.map((entry): ExistingEntry => {
      const materia = materiaByIndex.get(entry.index);

      return {
        ap: entry.ap,
        icon: getMateriaVisualByIndex(entry.index)?.src,
        index: entry.index,
        kind: "materia",
        label: materia?.name ?? `Materia 0x${entry.index.toString(16)}`,
        level: entry.level,
        slot: entry.slot,
        type: materia?.type,
        typeLabel: materia?.type !== undefined ? materiaTypeByIndex.get(materia.type) : undefined,
      };
    }),
    ...snapshot.weapons.map((entry): ExistingEntry => ({
      icon: getWeaponVisualByIndex(entry.index)?.src,
      index: entry.index,
      kind: "weapon",
      label: weaponByIndex.get(entry.index) ?? `Weapon 0x${entry.index.toString(16)}`,
      slot: entry.slot,
      type: 0x3,
      typeLabel: t("inventoryTools.weapons"),
    })),
  ];
}
