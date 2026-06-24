/**
 * Generic page for template-backed sections (General, Characters, Materia,
 * Inventory, Queen's Blood, …). Pill header + search + raw-fields toggle +
 * SchemaEditor rows; sections with bulk-add support surface it as a real
 * button instead of a buried drawer.
 */
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import { InventoryManagerDialog } from "../components/InventoryManagerDialog";
import { routeForSection } from "../app/routes";
import { SchemaEditor } from "../components/schema/SchemaEditor";
import { GameButton, PillHeader, SearchField } from "../components/ui";
import type { BulkAddCategory } from "../core/model";
import { useHints } from "../input/hints";
import { BULK_PARAM } from "../layouts/EditorLayout";
import { localizeSectionLabel } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";

const BULK_CATEGORY_BY_SECTION: Partial<Record<string, BulkAddCategory>> = {
  weapons: "weapons",
  materia: "materia",
  inventory: "items",
  "item-transmuter": "transmuterChips",
};

export default function SchemaSectionPage({ sectionId: sectionIdProp }: { sectionId?: string }) {
  const params = useParams();
  const sectionId = sectionIdProp ?? params.sectionId ?? "";
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { editor, sections, notifyChange, revision } = useSave();
  const [query, setQuery] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [inventoryManagerOpen, setInventoryManagerOpen] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const section = sections.find((entry) => entry.id === sectionId);
  const route = routeForSection(sectionId);
  const bulkCategory = BULK_CATEGORY_BY_SECTION[sectionId];
  const hasInventoryManager = sectionId === "inventory" || sectionId === "materia" || sectionId === "item-transmuter";
  const inventoryManagerKind = sectionId === "materia" ? "materia" : "generic";
  const inventoryManagerItemType = sectionId === "item-transmuter" ? 0xa : undefined;

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "adjust", label: t("hints.adjust", "Change value") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.back", "Back") },
  ]);

  // Prefer the route's label so e.g. the "party" section reads "Characters & Gear".
  const label = route
    ? t(route.labelKey, route.fallback)
    : section ? localizeSectionLabel(t, section.id, section.label) : sectionId;
  const description = route ? t(route.descriptionKey, route.descriptionFallback) : undefined;

  const counts = useMemo(() => (section ? countLeaves(section.items) : { fields: 0, flags: 0 }), [section]);

  if (!section) {
    return (
      <div className="rb-page">
        <PillHeader>{label}</PillHeader>
        <p className="rb-muted">{t("editor.sectionMissing", "This section is not available in the loaded save.")}</p>
      </div>
    );
  }

  function handleQueryChange(value: string): void {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => playSfx("typing"), 300);
    setQuery(value);
  }

  return (
    <div className="rb-page" data-section={sectionId}>
      <div className="rb-page__head">
        <PillHeader>{label}</PillHeader>
        <span className="rb-faint" style={{ fontSize: 11.5, marginLeft: "auto" }}>
          {counts.fields > 0 && t("editor.fieldsCount", { count: counts.fields })}
          {counts.fields > 0 && counts.flags > 0 && "  ·  "}
          {counts.flags > 0 && t("editor.flagsCount", { count: counts.flags })}
        </span>
        <div className="rb-page__head-actions">
          {bulkCategory && (
            <GameButton
              size="sm"
              variant="primary"
              description={t("bulk.openDesc", "Add many entries to this category at once")}
              onClick={() => navigate(`?${BULK_PARAM}=${bulkCategory}`, { replace: false })}
            >
              ◇ {t("bulk.open", "Bulk Add")}
            </GameButton>
          )}
          {hasInventoryManager && (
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
          )}
          {sectionId === "materia" && (
            <GameButton size="sm" description={t("tools.materiaLoadouts.description", "Capture, edit, preview, and apply materia builds.")} onClick={() => { playSfx("nav"); navigate("/materia/loadouts"); }}>
              {t("sections.materiaLoadouts", "Materia Loadouts")}
            </GameButton>
          )}
        </div>
      </div>

      {description && (
        <p className="rb-muted" style={{ margin: "0 0 12px", fontSize: 12.5 }}>{description}</p>
      )}

      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <SearchField
          value={query}
          onValueChange={handleQueryChange}
          placeholder={t("editor.searchPlaceholder")}
          style={{ flex: "1 1 240px", maxWidth: 420 }}
        />
        <button
          type="button"
          className={`rb-toggle-pill${showHidden ? " rb-toggle-pill--on" : ""}`}
          data-nav=""
          aria-pressed={showHidden}
          title={t("editor.showHiddenDesc", "Reveal unmapped/raw fields. Edit these with care.")}
          onMouseEnter={() => undefined}
          onClick={() => { playSfx(showHidden ? "toggle_off" : "toggle_on"); setShowHidden((v) => !v); }}
        >
          <span className="rb-toggle-pill__dot" aria-hidden />
          {t("editor.showHiddenFields")}
        </button>
      </div>

      <SchemaEditor
        editor={editor}
        items={section.items}
        query={deferredQuery}
        showHidden={showHidden}
        onChange={notifyChange}
        rev={revision}
      />
      {inventoryManagerOpen && (
        <InventoryManagerDialog
          key={sectionId}
          defaultKind={inventoryManagerKind}
          defaultItemType={inventoryManagerItemType}
          open
          onClose={() => setInventoryManagerOpen(false)}
        />
      )}
    </div>
  );
}

function countLeaves(items: import("../core/types").Item[]): { fields: number; flags: number } {
  return items.reduce(
    (count, item) => {
      if (item.type === "variable") count.fields += 1;
      else if (item.type === "bitflags") count.flags += item.flags.filter((flag) => !flag.hidden).length;
      if ("items" in item) {
        const child = countLeaves(item.items as import("../core/types").Item[]);
        count.fields += child.fields;
        count.flags += child.flags;
      }
      return count;
    },
    { fields: 0, flags: 0 },
  );
}
