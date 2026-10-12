/**
 * Generic renderer for template-driven save sections, replacing the old
 * MUI EditorControls. Pattern follows the in-game Options screen:
 *   - large entry collections (tabs with many slots) → left selector list
 *     (virtualized, icon-rich) + detail rows on the right
 *   - small nested tabs → pill tab rows
 *   - sections → gold subsection headers
 *   - ints/floats → NumberRow with diamond steppers
 *   - resource-backed ints → SelectRow with searchable popup + item icons
 *   - bitflags → On/Off ToggleRows (no more checkbox walls)
 */
import { createContext, memo, useContext, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { getCurrentGameJson, readCondition } from "../../core/editorContext";
import { getIntMax, getIntMin, objToArrayKeyValue, round } from "../../core/format";
import type {
  Item,
  ItemBitflags,
  ItemGroup,
  ItemInt,
  ItemSection,
  ItemTabs,
  ResourceGroups,
} from "../../core/types";
import { getResourceVisual, type ResourceVisual } from "../../domain/rebirth/inventoryVisualAssets";
import type { RebirthSaveEditor } from "../../domain/rebirth/RebirthSaveEditor";
import { playSfx } from "../../sfx";
import { ListRow, NumberRow, PillHeader, RowShell, SearchField, SelectPopup, SubHeader, ToggleRow, VirtualList } from "../ui";

const SELECTOR_LIST_THRESHOLD = 11;

export interface SchemaEditorProps {
  editor: RebirthSaveEditor;
  items: Item[];
  query: string;
  showHidden: boolean;
  onChange: () => void;
  /** Bumped by the host on every edit so memoized leaf rows re-read the save. */
  rev?: number;
}

/**
 * Save revision, delivered by context rather than props: the memoized SchemaItem
 * tree keeps stable props across unrelated re-renders (typing in the host, hints,
 * description bar...), and only items that actually read the save re-render when
 * an edit bumps the revision.
 */
const RevisionContext = createContext(0);

export function SchemaEditor({ editor, items, query, showHidden, onChange, rev = 0 }: SchemaEditorProps) {
  return (
    <RevisionContext.Provider value={rev}>
      <SchemaRows editor={editor} items={items} query={query} showHidden={showHidden} onChange={onChange} />
    </RevisionContext.Provider>
  );
}

function SchemaRows({ editor, items, query, showHidden, onChange }: Omit<SchemaEditorProps, "rev">) {
  return (
    <div className="rb-rows">
      {items.map((item, index) => (
        <SchemaItem
          key={itemKey(item, index)}
          editor={editor}
          item={item}
          query={query}
          showHidden={showHidden}
          onChange={onChange}
          depth={0}
        />
      ))}
    </div>
  );
}

interface SchemaItemProps extends Omit<SchemaEditorProps, "items" | "rev"> {
  item: Item;
  depth: number;
}

const SchemaItem = memo(function SchemaItem({ editor, item, query, showHidden, onChange, depth }: SchemaItemProps) {
  // Subscribing re-evaluates prepareItem/visibility (hooks may depend on other fields) after edits.
  useContext(RevisionContext);
  const prepared = editor.prepareItem(item);

  if (isHidden(prepared, showHidden) || !matchesQuery(prepared, query, editor, showHidden)) {
    return null;
  }

  switch (prepared.type) {
    case "tabs":
      return <TabsBlock editor={editor} item={prepared as ItemTabs} query={query} showHidden={showHidden} onChange={onChange} depth={depth} />;
    case "section":
      return <SectionBlock editor={editor} item={prepared as ItemSection} query={query} showHidden={showHidden} onChange={onChange} depth={depth} />;
    case "group":
      return <GroupRow editor={editor} item={prepared as ItemGroup} query={query} showHidden={showHidden} onChange={onChange} />;
    case "bitflags":
      return <BitflagRows editor={editor} item={prepared as ItemBitflags} query={query} showHidden={showHidden} onChange={onChange} />;
    case "variable":
      return <VariableRow editor={editor} item={prepared as ItemInt} onChange={onChange} />;
    case "message":
      return <p className="rb-muted" style={{ margin: "4px 2px", fontSize: 12.5 }}>{prepared.message}</p>;
    default:
      return null;
  }
});

/* --- Sections (gold headers) -------------------------------------------------- */
function SectionBlock({ editor, item, query, showHidden, onChange, depth }: SchemaItemProps & { item: ItemSection }) {
  return (
    <div>
      {item.name && <SubHeader>{stripHtml(item.name)}</SubHeader>}
      <div className="rb-rows">
        {item.items.map((child, index) => (
          <SchemaItem
            key={itemKey(child, index)}
            editor={editor}
            item={child}
            query={query}
            showHidden={showHidden}
            onChange={onChange}
            depth={depth + 1}
          />
        ))}
      </div>
    </div>
  );
}

/* --- Tabs: selector list for big collections, pill tabs for small ones --------- */
interface TabEntry {
  index: number;
  label: string;
  visual?: ResourceVisual;
  disabled: boolean;
  tab: ItemTabs["items"][number];
}

function TabsBlock({ editor, item, query, showHidden, onChange, depth }: SchemaItemProps & { item: ItemTabs }) {
  const { t } = useTranslation();
  const [selectedIndex, setSelectedIndex] = useState(item.defaultIndex || 0);
  const [listFilter, setListFilter] = useState("");

  const visibleTabs = useMemo<TabEntry[]>(
    () =>
      item.items
        .map((tab, index) => {
          const label = getTabLabel(item, tab.name, index, t);
          return {
            index,
            label,
            visual: getResourceVisual(item.resource, index, label),
            disabled: Boolean(tab.disabled || readCondition(tab.disableTabIf)),
            tab,
          };
        })
        .filter(({ label, tab }) => {
          if (isHiddenInventoryTab(item.resource, label, showHidden)) return false;
          return (!tab.hidden || showHidden) && matchesItems(tab.items, query, editor, showHidden);
        }),
    [editor, item, query, showHidden, t],
  );

  const selected = visibleTabs.find((entry) => entry.index === selectedIndex) ?? visibleTabs[0];

  if (!visibleTabs.length) return null;

  const useSelectorList = visibleTabs.length > SELECTOR_LIST_THRESHOLD;

  const fields = selected
    ? selected.tab.items.map((child, index) => (
        <SchemaItem
          key={`${selected.index}-${itemKey(child, index)}`}
          editor={editor}
          item={child}
          query={query}
          showHidden={showHidden}
          onChange={onChange}
          depth={depth + 1}
        />
      ))
    : null;

  // Inline (pill-tabs) branch keeps the lightweight stacked layout.
  const inlineContent = selected && (
    <div className="rb-rows" style={{ minWidth: 0 }}>
      {selected.visual && selected.visual.kind !== "materia" && (
        <EntryPreview label={selected.label} visual={selected.visual} />
      )}
      {fields}
    </div>
  );

  if (!useSelectorList) {
    return (
      <div>
        <div className="rb-tabs" role="tablist">
          {visibleTabs.map((entry) => (
            <button
              key={entry.index}
              type="button"
              role="tab"
              className="rb-tab"
              data-nav=""
              aria-selected={entry.index === selected?.index}
              disabled={entry.disabled}
              onClick={() => { playSfx("tab"); setSelectedIndex(entry.index); }}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {inlineContent}
      </div>
    );
  }

  const filtered = listFilter
    ? visibleTabs.filter((entry) => entry.label.toLowerCase().includes(listFilter.toLowerCase()))
    : visibleTabs;

  return (
    <div className="rb-split">
      <div className="rb-split__list">
        <SearchField
          value={listFilter}
          onValueChange={setListFilter}
          placeholder={t("editor.filterEntries", "Filter entries…")}
          style={{ marginBottom: 8 }}
        />
        <VirtualList
          items={filtered}
          itemHeight={44}
          height={Math.min(filtered.length * 44 + 4, 560)}
          renderItem={(entry) => (
            <div style={{ padding: "0 0 2px" }}>
              <ListRow
                icon={entry.visual?.src}
                name={entry.label}
                selected={entry.index === selected?.index}
                onClick={() => { playSfx("tab"); setSelectedIndex(entry.index); }}
              />
            </div>
          )}
        />
        <div className="rb-faint" style={{ fontSize: 11, marginTop: 6, textAlign: "right" }}>
          {t("editor.entryCount", { defaultValue: "{{count}} entries", count: filtered.length })}
        </div>
      </div>
      <DetailPanel
        label={selected?.label ?? ""}
        visual={selected?.visual}
        description={detailDescriptionOf(selected)}
      >
        {fields}
      </DetailPanel>
    </div>
  );
}

function DetailPanel({ label, visual, description, children }: {
  label: string;
  visual?: ResourceVisual;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="rb-detail">
      <div className="rb-detail__head">
        <PillHeader>{label}</PillHeader>
      </div>
      {description && <p className="rb-detail__desc">{description}</p>}
      {visual && (
        <div className={`rb-detail__art${visual.kind === "materia" ? " rb-detail__art--orb" : ""}`}>
          <img src={visual.src} alt={label} loading="lazy" />
        </div>
      )}
      <div className="rb-panel rb-panel--pad rb-detail__fields">{children}</div>
    </div>
  );
}

function detailDescriptionOf(entry?: TabEntry): string | undefined {
  if (!entry) return undefined;
  const withHint = entry.tab.items.find(
    (c): c is ItemInt => c.type === "variable" && Boolean((c as ItemInt).hint),
  );
  return withHint ? stripHtml((withHint as ItemInt).hint!) : undefined;
}

function EntryPreview({ label, visual }: { label: string; visual: ResourceVisual }) {
  const large = visual.kind === "character" || visual.kind === "outfit" || visual.kind === "card";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "2px 0 6px" }}>
      <img
        src={visual.src}
        alt={label}
        style={{
          width: large ? 96 : 56,
          height: large ? 96 : 56,
          objectFit: "contain",
          filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.5))",
        }}
      />
      <div>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{label}</div>
        {visual.label && <div className="rb-muted" style={{ fontSize: 12 }}>{visual.label}</div>}
      </div>
    </div>
  );
}

/* --- Groups (multi-part values like playtime hh:mm:ss) -------------------------- */
function GroupRow({ editor, item, showHidden, onChange }: Omit<SchemaItemProps, "depth" | "query"> & { item: ItemGroup; query?: string }) {
  const visibleItems = item.items.filter((child) => !isHidden(child, showHidden));
  if (!visibleItems.length) return null;

  const separator = item.mode === "time" || item.mode === "chrono" ? ":" : item.mode === "fraction" ? "/" : item.mode === "date" ? "-" : " ";

  return (
    <RowShell label={item.name ? stripHtml(item.name) : ""} description={item.hint}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
        {visibleItems.map((child, index) => (
          <GroupPart key={`${child.offset}-${index}`} editor={editor} item={child} separator={index < visibleItems.length - 1 ? separator : ""} onChange={onChange} />
        ))}
      </span>
    </RowShell>
  );
}

function GroupPart({ editor, item, separator, onChange }: { editor: RebirthSaveEditor; item: ItemInt; separator: string; onChange: () => void }) {
  const prepared = editor.prepareItem(item) as ItemInt;
  const value = editor.readInt(prepared);
  const display = prepared.dataType === "float32" ? round(value, 3) : value;

  return (
    <>
      <input
        className="rb-row__input"
        style={{ width: `${Math.max(String(display).length + 1, 3)}ch` }}
        type="text"
        inputMode="numeric"
        disabled={prepared.disabled}
        defaultValue={display}
        key={`${prepared.offset}-${display}`}
        onClick={(event) => event.stopPropagation()}
        onBlur={(event) => {
          const parsed = Number(event.target.value);
          if (!Number.isFinite(parsed) || parsed === value) return;
          playSfx(parsed > value ? "value_up" : "value_down");
          editor.writeInt(prepared, parsed);
          onChange();
        }}
        onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }}
      />
      {separator && <span className="rb-faint">{separator}</span>}
    </>
  );
}

/* --- Bitflags (toggle rows instead of checkbox walls) ---------------------------- */
function BitflagRows({ editor, item, query, showHidden, onChange }: Omit<SchemaItemProps, "depth"> & { item: ItemBitflags }) {
  const prepared = editor.prepareItem(item) as ItemBitflags;
  const flags = editor.readBitflags(prepared).filter((flag) => {
    if (flag.hidden && !showHidden) return false;
    return !query
      || flag.label.toLowerCase().includes(query.toLowerCase())
      || prepared.name?.toLowerCase().includes(query.toLowerCase());
  });

  if (!flags.length) return null;

  return (
    <div>
      {prepared.name && <SubHeader>{stripHtml(prepared.name)}</SubHeader>}
      <div className="rb-rows rb-rows--flags">
        {flags.map((flag) => (
          <ToggleRow
            key={`${flag.offset}-${flag.bit}-${flag.label}`}
            label={stripHtml(flag.label)}
            checked={flag.checked}
            disabled={prepared.disabled || flag.disabled}
            description={prepared.hint}
            onChange={(checked) => {
              editor.writeBitflag(prepared, flag, checked);
              onChange();
            }}
          />
        ))}
      </div>
    </div>
  );
}

/* --- Variables: resource selects and numbers -------------------------------------- */
function VariableRow({ editor, item, onChange }: { editor: RebirthSaveEditor; item: ItemInt; onChange: () => void }) {
  const { t } = useTranslation();
  const prepared = editor.prepareItem(item) as ItemInt;
  const gameJson = getCurrentGameJson();
  const value = editor.readInt(prepared);
  const label = prepared.name ? stripHtml(prepared.name) : `0x${prepared.offset.toString(16)}`;
  const resourceKey = prepared.resource;
  const resource = resourceKey ? gameJson.resources?.[resourceKey] : undefined;

  if (resource && typeof resource !== "string" && !Array.isArray(resource)) {
    return (
      <ResourceSelectRow
        editor={editor}
        prepared={prepared}
        label={label}
        value={value}
        resourceKey={resourceKey!}
        resource={resource}
        onChange={onChange}
      />
    );
  }

  const display = prepared.dataType === "float32" ? round(value, 3) : value;
  const suffix = prepared.suffix ? ` ${prepared.suffix}` : "";

  return (
    <NumberRow
      label={label + (prepared.prefix ? ` (${prepared.prefix})` : "")}
      value={display}
      min={getIntMin(prepared)}
      max={getIntMax(prepared)}
      step={prepared.step || (prepared.dataType === "float32" ? 0.001 : 1)}
      disabled={prepared.disabled}
      description={prepared.hint || (prepared.test ? t("editor.testedField", "Verified field") : undefined)}
      tag={prepared.hex ? `0x${value.toString(16)}` : undefined}
      format={suffix ? (v) => `${v}${suffix}` : undefined}
      onCommit={(next) => {
        editor.writeInt(prepared, next);
        onChange();
      }}
    />
  );
}

interface ResourceSelectRowProps {
  editor: RebirthSaveEditor;
  prepared: ItemInt;
  label: string;
  value: number;
  resourceKey: string;
  resource: { [key: number]: string };
  onChange: () => void;
}

function ResourceSelectRow({ editor, prepared, label, value, resourceKey, resource, onChange }: ResourceSelectRowProps) {
  const [open, setOpen] = useState(false);
  const gameJson = getCurrentGameJson();

  const { options, optionByKey, groupNames } = useMemo(() => {
    const order = gameJson.resourcesOrder?.[resourceKey];
    const groups = gameJson.resourcesGroups?.[resourceKey] as ResourceGroups | undefined;
    const raw = objToArrayKeyValue<string>(resource, order);
    const groupMap = new Map<number, string>();
    groups?.forEach((group) => group.options.forEach((option) => groupMap.set(option, group.name)));
    return {
      options: raw,
      optionByKey: new Map(raw.map((option) => [Number(option.key), option] as const)),
      groupNames: groupMap,
    };
  }, [gameJson, resource, resourceKey]);

  const selected = optionByKey.get(Number(value));
  const selectedVisual = selected ? getResourceVisual(resourceKey, Number(selected.key), selected.value) : undefined;
  const selectedIndex = selected ? options.indexOf(selected) : -1;

  function cycle(delta: number): void {
    if (!options.length) return;
    const next = options[(Math.max(selectedIndex, 0) + delta + options.length) % options.length];
    playSfx("tab");
    editor.writeInt(prepared, Number(next.key));
    onChange();
  }

  const rowId = `${prepared.offset}-${prepared.id ?? ""}`;

  return (
    <>
      <div data-resource-row={rowId} style={{ display: "contents" }}>
        <RowShell
          label={label}
          description={prepared.hint}
          disabled={prepared.disabled}
          adjustable
          onAdjust={cycle}
          onActivate={() => { playSfx("modal_open"); setOpen(true); }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            {selectedVisual && <img src={selectedVisual.src} alt="" style={{ width: 22, height: 22, objectFit: "contain", flexShrink: 0 }} />}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {selected?.value ?? String(value)}
            </span>
          </span>
        </RowShell>
      </div>
      {open && (
        <SelectPopup
          anchor={document.querySelector(`[data-resource-row="${rowId}"] .rb-row__value`)}
          options={options.map((option) => ({
            value: Number(option.key),
            label: option.value,
            icon: getResourceVisual(resourceKey, Number(option.key), option.value)?.src,
          }))}
          selectedIndex={selectedIndex}
          groupOf={(option) => groupNames.get(option.value as number)}
          onSelect={(option) => {
            setOpen(false);
            playSfx("select");
            editor.writeInt(prepared, option.value as number);
            onChange();
          }}
          onClose={() => { playSfx("modal_close"); setOpen(false); }}
        />
      )}
    </>
  );
}

/* --- helpers (semantics preserved from the old EditorControls) -------------------- */

function itemKey(item: Item, index: number): string {
  return `${item.type}-${"id" in item && item.id ? item.id : ""}-${"offset" in item ? (item as ItemInt).offset : ""}-${index}`;
}

function getTabLabel(parent: ItemTabs, name: string | undefined, index: number, t: (key: string, options?: Record<string, unknown>) => string): string {
  if (name) return stripHtml(name);

  if (parent.resource) {
    const resource = getCurrentGameJson().resources?.[parent.resource];
    if (resource && typeof resource !== "string" && !Array.isArray(resource)) {
      return (resource as { [key: number]: string })[index] || t("common.slot", { number: index + 1 });
    }
  }

  if (parent.enumeration) {
    return parent.enumeration.format(index + 1);
  }

  return parent.indexes
    ? t("common.slot", { number: index + 1 })
    : `${t("editor.section", { defaultValue: "Section" })} ${index + 1}`;
}

function isInventoryPickerResource(resource?: string): boolean {
  return resource === "inventoryMateriaNames" || resource === "inventoryItemNames";
}

function isHiddenInventoryTab(resource: string | undefined, label: string, showHidden: boolean): boolean {
  return !showHidden && isInventoryPickerResource(resource) && (label === "-" || /^Slot \d+$/u.test(label) || /^スロット \d+$/u.test(label));
}

function isHidden(item: Item, showHidden: boolean): boolean {
  return Boolean("hidden" in item && item.hidden && !showHidden);
}

function matchesItems(items: Item[], query: string, editor: RebirthSaveEditor, showHidden: boolean): boolean {
  return !query || items.some((item) => matchesQuery(item, query, editor, showHidden));
}

function matchesQuery(item: Item, query: string, editor: RebirthSaveEditor, showHidden: boolean): boolean {
  if (!query) return true;

  const needle = query.toLowerCase();
  const label = [
    "name" in item ? item.name : "",
    "id" in item ? item.id : "",
    item.type,
  ].filter(Boolean).join(" ").toLowerCase();

  if (label.includes(needle)) return true;

  if (item.type === "bitflags") {
    return (item as ItemBitflags).flags.some((flag) => (!flag.hidden || showHidden) && flag.label.toLowerCase().includes(needle));
  }

  if ("items" in item) {
    return matchesItems(item.items as Item[], query, editor, showHidden);
  }

  if (item.type === "variable" && (item as ItemInt).resource) {
    const resource = getCurrentGameJson().resources?.[(item as ItemInt).resource!];
    return Boolean(
      resource
      && typeof resource !== "string"
      && !Array.isArray(resource)
      && Object.values(resource).some((value) => value.toLowerCase().includes(needle)),
    );
  }

  return false;
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, "");
}
