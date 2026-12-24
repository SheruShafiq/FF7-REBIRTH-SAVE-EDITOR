/**
 * Generic page for template-backed sections (General, Characters, Materia,
 * Inventory, Queen's Blood, …). PageHeader + search toolbar + raw-fields toggle +
 * SchemaEditor rows; sections with bulk-add support surface it as a real
 * button instead of a buried drawer.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import { InventoryManagerDialog } from "../components/InventoryManagerDialog";
import { routeForSection } from "../app/routes";
import { SchemaEditor } from "../components/schema/SchemaEditor";
import { EmptyState, GameButton, Icons, PageHeader, SearchField, Toolbar } from "../components/ui";
import type { BulkAddCategory } from "../core/model";
import { useDescriptionHandlers } from "../input/description";
import { useHints } from "../input/hints";
import { BULK_PARAM } from "../layouts/EditorLayout";
import { localizeSectionLabel } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { playSfx, useTypingSfx } from "../sfx";
import "./pages-a.css";

const BULK_CATEGORY_BY_SECTION: Partial<Record<string, BulkAddCategory>> = {
  weapons: "weapons",
  materia: "materia",
  inventory: "items",
  "item-transmuter": "transmuterChips",
};

export default function SchemaSectionPage({ sectionId }: { sectionId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  /** Field chosen in the search window. */
  const target = (location.state as { field?: string } | null)?.field;
  const fieldsRef = useRef<HTMLDivElement>(null);
  const { editor, sections, notifyChange, revision } = useSave();
  const [query, setQuery] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [inventoryManagerOpen, setInventoryManagerOpen] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const playTyping = useTypingSfx();

  const section = sections.find((entry) => entry.id === sectionId);
  const route = routeForSection(sectionId);
  const bulkCategory = BULK_CATEGORY_BY_SECTION[sectionId];
  const hasInventoryManager = sectionId === "inventory" || sectionId === "materia" || sectionId === "item-transmuter";
  const inventoryManagerKind = sectionId === "materia" ? "materia" : "generic";
  const inventoryManagerItemType = sectionId === "item-transmuter" ? 0xa : undefined;

  // Runs again when another field is chosen while this page is already open.
  useEffect(() => {
    if (!target) return;
    const row = fieldsRef.current?.querySelector<HTMLElement>(`[data-field="${CSS.escape(target)}"]`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "center" });
  }, [target, location.key]);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "adjust", label: t("hints.adjust", "Change value") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.overview", "Overview") },
  ]);

  // Prefer the route's label so e.g. the "party" section reads "Characters & Gear".
  const label = route
    ? t(route.labelKey, route.fallback)
    : section ? localizeSectionLabel(t, section.id, section.label) : sectionId;
  const description = route ? t(route.descriptionKey, route.descriptionFallback) : undefined;

  const showHiddenHandlers = useDescriptionHandlers(t("editor.showHiddenDesc", "Reveal unmapped/raw fields. Edit these with care."));
  const counts = useMemo(() => (section ? countLeaves(section.items) : { fields: 0, flags: 0 }), [section]);

  if (!section) {
    return (
      <div className="rb-page">
        <PageHeader title={label} description={description} />
        <EmptyState icon={Icons.Info} title={t("editor.sectionMissing", "This section is not available in the loaded save.")} />
      </div>
    );
  }

  function handleQueryChange(value: string): void {
    playTyping();
    setQuery(value);
  }

  const meta = [
    counts.fields > 0 ? t("editor.fieldsCount", { count: counts.fields }) : "",
    counts.flags > 0 ? t("editor.flagsCount", { count: counts.flags }) : "",
  ].filter(Boolean).join("  ·  ");

  const actions = (bulkCategory || hasInventoryManager || sectionId === "materia") && (
    <>
      {bulkCategory && (
        <GameButton
          variant="primary"
          icon={Icons.Package}
          description={t("bulk.openDesc", "Add many entries to this category at once")}
          onClick={() => navigate(`?${BULK_PARAM}=${bulkCategory}`, { replace: false })}
        >
          {t("bulk.open", "Bulk Add")}
        </GameButton>
      )}
      {hasInventoryManager && (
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
      )}
      {sectionId === "materia" && (
        <GameButton
          icon={Icons.Gem}
          description={t("tools.materiaLoadouts.description", "Capture, edit, preview, and apply materia builds.")}
          onClick={() => { playSfx("nav"); navigate("/materia/loadouts"); }}
        >
          {t("sections.materiaLoadouts", "Materia Loadouts")}
        </GameButton>
      )}
    </>
  );

  const showHiddenDesc = t("editor.showHiddenDesc", "Reveal unmapped/raw fields. Edit these with care.");

  return (
    <div className="rb-page" data-section={sectionId}>
      <PageHeader title={label} description={description} meta={meta || undefined} actions={actions || undefined} />

      <Toolbar>
        <SearchField
          value={query}
          onValueChange={handleQueryChange}
          placeholder={t("editor.searchPlaceholder")}
        />
        <button
          type="button"
          className="rb-toolbar__toggle"
          data-nav=""
          aria-pressed={showHidden}
          title={showHiddenDesc}
          {...showHiddenHandlers}
          onClick={() => { playSfx(showHidden ? "toggle_off" : "toggle_on"); setShowHidden((v) => !v); }}
        >
          {showHidden ? <Icons.Eye size={15} aria-hidden /> : <Icons.EyeOff size={15} aria-hidden />}
          {t("editor.showHiddenFields")}
        </button>
      </Toolbar>

      <div ref={fieldsRef}>
        <SchemaEditor
          key={target ? location.key : ""}
          editor={editor}
          items={section.items}
          query={deferredQuery}
          showHidden={showHidden}
          onChange={notifyChange}
          rev={revision}
          target={target}
          onClearQuery={() => setQuery("")}
        />
      </div>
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
