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
import type { TFunction } from "i18next";
import { createContext, memo, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { getCurrentGameJson, readCondition } from "../../core/editorContext";
import { fillPlaceholders, getIntMax, getIntMin, objToArrayKeyValue, round } from "../../core/format";
import type {
  IntOperationConvert,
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
import { announce } from "../../input/announce";
import { playSfx } from "../../sfx";
import { EmptyState, GameButton, Icons, ListRow, NumberRow, Panel, RowShell, SearchField, SectionTitle, SelectPopup, Thumb, ToggleRow, VirtualList } from "../ui";
import { useNumberDraft, type NumberMessage } from "../ui/numberInput";
import "../../pages/pages-a.css";

const SELECTOR_LIST_THRESHOLD = 11;

export interface SchemaEditorProps {
  editor: RebirthSaveEditor;
  items: Item[];
  query: string;
  showHidden: boolean;
  onChange: () => void;
  /** Bumped by the host on every edit so memoized leaf rows re-read the save. */
  rev?: number;
  /** Field chosen in the search window (its place in the schema); the tabs around it open. */
  target?: string;
  onClearQuery?: () => void;
}

/**
 * Save revision, delivered by context rather than props: the memoized SchemaItem
 * tree keeps stable props across unrelated re-renders (typing in the host, hints,
 * description bar...), and only items that actually read the save re-render when
 * an edit bumps the revision.
 */
const RevisionContext = createContext(0);
const TargetContext = createContext<string | undefined>(undefined);

export function SchemaEditor({ editor, items, query, showHidden, onChange, rev = 0, target, onClearQuery }: SchemaEditorProps) {
  const { t } = useTranslation();
  const search = query.trim().toLowerCase();

  if (search && !matchesItems(items, { editor, query: search, showHidden, t })) {
    return (
      <Panel>
        <EmptyState
          icon={Icons.Search}
          title={t("editor.noMatches", { defaultValue: "Nothing here matches “{{query}}”.", query: query.trim() })}
          action={onClearQuery && <GameButton icon={Icons.X} onClick={onClearQuery}>{t("editor.clearSearch", "Clear search")}</GameButton>}
        />
      </Panel>
    );
  }

  return (
    <RevisionContext.Provider value={rev}>
      <TargetContext.Provider value={target}>
        <SchemaRows editor={editor} items={items} query={search} showHidden={showHidden} onChange={onChange} />
      </TargetContext.Provider>
    </RevisionContext.Provider>
  );
}

function SchemaRows({ editor, items, query, showHidden, onChange }: Pick<SchemaEditorProps, "editor" | "items" | "query" | "showHidden" | "onChange">) {
  return (
    <div className="rb-stack">
      {items.map((item, index) => (
        <SchemaItem
          key={itemKey(item, index)}
          editor={editor}
          item={item}
          query={query}
          showHidden={showHidden}
          onChange={onChange}
          depth={0}
          trail={String(index)}
        />
      ))}
    </div>
  );
}

interface SchemaItemProps extends Pick<SchemaEditorProps, "editor" | "query" | "showHidden" | "onChange"> {
  item: Item;
  depth: number;
  /** Place in the schema, e.g. "0.3.1": the index of every parent and of the item itself. */
  trail: string;
}

const SchemaItem = memo(function SchemaItem({ editor, item, query, showHidden, onChange, depth, trail }: SchemaItemProps) {
  const { t } = useTranslation();
  // Subscribing re-evaluates prepareItem/visibility (hooks may depend on other fields) after edits.
  useContext(RevisionContext);
  const prepared = editor.prepareItem(item);

  if (isHidden(prepared, showHidden) || !matchesQuery(prepared, { editor, query, showHidden, t })) {
    return null;
  }

  // A heading that matches shows everything below it.
  const childQuery = nameMatches(prepared, query) ? "" : query;

  switch (prepared.type) {
    case "tabs":
      return <TabsBlock editor={editor} item={prepared as ItemTabs} query={childQuery} showHidden={showHidden} onChange={onChange} depth={depth} trail={trail} />;
    case "section":
      return <SectionBlock editor={editor} item={prepared as ItemSection} query={childQuery} showHidden={showHidden} onChange={onChange} depth={depth} trail={trail} />;
    case "group":
      return <GroupRow editor={editor} item={prepared as ItemGroup} showHidden={showHidden} onChange={onChange} trail={trail} />;
    case "bitflags":
      return <BitflagRows editor={editor} item={prepared as ItemBitflags} query={childQuery} showHidden={showHidden} onChange={onChange} trail={trail} />;
    case "variable":
      return <VariableRow editor={editor} item={prepared as ItemInt} onChange={onChange} trail={trail} />;
    case "message":
      return <p className="rb-note schema-message">{prepared.message}</p>;
    default:
      return null;
  }
});

/* --- Sections (gold headers) -------------------------------------------------- */
function SectionBlock({ editor, item, query, showHidden, onChange, depth, trail }: SchemaItemProps & { item: ItemSection }) {
  return (
    <div>
      {item.name && <SectionTitle>{stripHtml(item.name)}</SectionTitle>}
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
            trail={`${trail}.${index}`}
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

function TabsBlock({ editor, item, query, showHidden, onChange, depth, trail }: SchemaItemProps & { item: ItemTabs }) {
  const { t } = useTranslation();
  const revision = useContext(RevisionContext);
  const target = useContext(TargetContext);
  const [selectedIndex, setSelectedIndex] = useState(() => (
    target?.startsWith(`${trail}.`) ? Number(target.slice(trail.length + 1).split(".")[0]) : item.defaultIndex || 0
  ));
  const [listFilter, setListFilter] = useState("");

  const visibleTabs = useMemo<TabEntry[]>(
    () => {
      void revision; // names and hidden states can change with every edit
      return item.items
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
        .filter(({ label, tab }) => tabMatches(item, tab, label, { editor, query, showHidden, t }));
    },
    [editor, item, query, revision, showHidden, t],
  );

  const selected = visibleTabs.find((entry) => entry.index === selectedIndex) ?? visibleTabs[0];

  if (!visibleTabs.length) return null;

  // An entry found by its own name (or one of many like it) shows all its fields.
  const fieldQuery = selected && (isInventoryPickerResource(item.resource) || includesText(selected.label, query)) ? "" : query;
  const useSelectorList = item.items.length > SELECTOR_LIST_THRESHOLD;

  const fields = selected
    ? selected.tab.items.map((child, index) => (
        <SchemaItem
          key={`${selected.index}-${itemKey(child, index)}`}
          editor={editor}
          item={child}
          query={fieldQuery}
          showHidden={showHidden}
          onChange={onChange}
          depth={depth + 1}
          trail={`${trail}.${selected.index}.${index}`}
        />
      ))
    : null;

  // Inline (tab-bar) branch: top-level tab groups get one Panel surface, nested
  // tab groups stay flat inside it (panels are never nested).
  const inlineContent = selected && (
    <div className="rb-rows schema-tab-content">
      {selected.visual && selected.visual.kind !== "materia" && (
        <EntryPreview label={selected.label} visual={selected.visual} />
      )}
      {fields}
    </div>
  );

  if (!useSelectorList) {
    const tabBar = (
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
    );
    if (depth === 0) {
      return (
        <div className="rb-stack">
          {tabBar}
          <Panel>{inlineContent}</Panel>
        </div>
      );
    }
    return (
      <div className="rb-stack rb-stack--sm">
        {tabBar}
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
        {/* At the top level the search box of the page already filters this list. */}
        {depth > 0 && (
          <SearchField
            value={listFilter}
            onValueChange={setListFilter}
            placeholder={t("editor.filterEntries", "Filter entries…")}
            className="schema-list-filter"
          />
        )}
        <VirtualList
          items={filtered}
          itemHeight={44}
          height={Math.min(filtered.length * 44 + 4, 560)}
          renderItem={(entry) => (
            <div className="schema-list-item">
              <ListRow
                icon={entry.visual?.src}
                name={entry.label}
                selected={entry.index === selected?.index}
                onClick={() => { playSfx("tab"); setSelectedIndex(entry.index); }}
              />
            </div>
          )}
        />
        <div className="rb-faint rb-text-xs schema-list-count">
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
    <Panel title={label} className="schema-detail">
      {description && <p className="rb-note">{description}</p>}
      {visual && (
        <div className={`rb-detail__art${visual.kind === "materia" ? " rb-detail__art--orb" : ""}`}>
          {/* The key drops the previous picture while the next one loads */}
          <img key={visual.src} src={visual.src} alt={label} />
        </div>
      )}
      <div className="rb-rows">{children}</div>
    </Panel>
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
    <div className="schema-entry">
      <img
        key={visual.src}
        className={`schema-entry__img${large ? " schema-entry__img--large" : ""}`}
        src={visual.src}
        alt={label}
      />
      <div className="schema-entry__text">
        <div className="schema-entry__name">{label}</div>
        {visual.label && <div className="rb-muted rb-text-sm">{visual.label}</div>}
      </div>
    </div>
  );
}

/* --- Groups (multi-part values like playtime hh:mm:ss) -------------------------- */
function GroupRow({ editor, item, showHidden, onChange, trail }: Omit<SchemaItemProps, "depth" | "query"> & { item: ItemGroup }) {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<Record<number, NumberMessage | null>>({});
  const ref = useRef<HTMLDivElement>(null);
  const visibleItems = item.items
    .map((child, index) => ({ child, index }))
    .filter(({ child }) => !isHidden(child, showHidden));
  if (!visibleItems.length) return null;

  const separator = item.mode === "time" || item.mode === "chrono" ? ":" : item.mode === "fraction" ? "/" : item.mode === "date" ? "-" : " ";
  const label = item.name ? stripHtml(item.name) : "";

  return (
    <div ref={ref} className="rb-contents">
      <RowShell
        label={label}
        description={item.hint}
        role="group"
        fieldKey={trail}
        message={Object.values(messages).find(Boolean)}
        onActivate={() => ref.current?.querySelector("input")?.focus()}
      >
        <span className="rb-group">
          {visibleItems.map(({ child, index }, position) => (
            <GroupPart
              key={`${child.offset}-${index}`}
              editor={editor}
              item={child}
              label={[label, groupPartName(t, item, child, index)].filter(Boolean).join(" ")}
              separator={position < visibleItems.length - 1 ? separator : ""}
              onChange={onChange}
              onMessage={(message) => setMessages((current) => (current[index] === message ? current : { ...current, [index]: message }))}
            />
          ))}
        </span>
      </RowShell>
    </div>
  );
}

const TIME_UNITS = new Set(["hours", "minutes", "seconds", "milliseconds"]);

/** "hours", "minutes" … or "current" and "maximum", so every part has its own name. */
function groupPartName(t: TFunction, group: ItemGroup, part: ItemInt, index: number): string {
  if (part.name) return stripHtml(part.name);
  if (group.mode === "fraction") return index === 0 ? t("editor.parts.current", "current") : t("editor.parts.maximum", "maximum");
  const unit = part.operations
    ?.map((operation) => operation.convert)
    .find((convert): convert is IntOperationConvert => typeof convert === "object")?.to;
  return unit && TIME_UNITS.has(unit) ? t(`editor.parts.${unit}`, unit) : String(index + 1);
}

function GroupPart({ editor, item, label, separator, onChange, onMessage }: {
  editor: RebirthSaveEditor;
  item: ItemInt;
  label: string;
  separator: string;
  onChange: () => void;
  onMessage: (message: NumberMessage | null) => void;
}) {
  const prepared = editor.prepareItem(item) as ItemInt;
  const raw = editor.readInt(prepared);
  const isFloat = prepared.dataType === "float32";
  const value = isFloat ? round(raw, 3) : raw;
  const { inputProps, message } = useNumberDraft({
    value,
    display: String(value),
    min: getIntMin(prepared),
    max: getIntMax(prepared),
    integer: !isFloat,
    onCommit: (next) => {
      playSfx(next > value ? "value_up" : "value_down");
      editor.writeInt(prepared, next);
      onChange();
    },
  });

  useEffect(() => onMessage(message));

  return (
    <>
      <input
        className="rb-group__input"
        style={{ width: `${Math.max(inputProps.value.length + 2, 4)}ch` }}
        disabled={prepared.disabled}
        aria-label={label}
        {...inputProps}
      />
      {separator && <span className="rb-group__sep" aria-hidden>{separator}</span>}
    </>
  );
}

/* --- Bitflags (toggle rows instead of checkbox walls) ---------------------------- */
function BitflagRows({ editor, item, query, showHidden, onChange, trail }: Omit<SchemaItemProps, "depth"> & { item: ItemBitflags }) {
  const prepared = editor.prepareItem(item) as ItemBitflags;
  const flags = editor.readBitflags(prepared).filter((flag) => {
    if (flag.hidden && !showHidden) return false;
    return includesText(flag.label, query);
  });

  if (!flags.length) return null;

  return (
    <div>
      {prepared.name && <SectionTitle>{stripHtml(prepared.name)}</SectionTitle>}
      <div className="rb-rows rb-rows--flags">
        {flags.map((flag) => (
          <ToggleRow
            key={`${flag.offset}-${flag.bit}-${flag.label}`}
            label={stripHtml(flag.label)}
            checked={flag.checked}
            disabled={prepared.disabled || flag.disabled}
            description={prepared.hint}
            fieldKey={`${trail}:${flag.offset}.${flag.bit}`}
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
function VariableRow({ editor, item, onChange, trail }: { editor: RebirthSaveEditor; item: ItemInt; onChange: () => void; trail: string }) {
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
        trail={trail}
      />
    );
  }

  const display = prepared.dataType === "float32" ? round(value, 3) : value;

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
      suffix={prepared.suffix}
      fieldKey={trail}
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
  trail: string;
}

function ResourceSelectRow({ editor, prepared, label, value, resourceKey, resource, onChange, trail }: ResourceSelectRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const valueId = useId();
  const [anchor, setAnchor] = useState<Element | null>(null);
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
    announce(next.value);
  }

  return (
    <>
      <div ref={rowRef} className="rb-contents">
        <RowShell
          label={label}
          description={prepared.hint}
          disabled={prepared.disabled}
          adjustable
          arrowKind="choice"
          hasPopup="listbox"
          valueId={valueId}
          fieldKey={trail}
          onAdjust={cycle}
          onActivate={() => { playSfx("modal_open"); setAnchor(rowRef.current?.querySelector(".rb-row__value") ?? null); }}
        >
          <span className="rb-select-value">
            {selectedVisual && <Thumb className="rb-select-value__icon" src={selectedVisual.src} />}
            <span id={valueId} className="rb-select-value__text">
              {selected?.value ?? String(value)}
            </span>
          </span>
        </RowShell>
      </div>
      {anchor && (
        <SelectPopup
          anchor={anchor}
          label={label}
          options={options.map((option) => ({
            value: Number(option.key),
            label: option.value,
            icon: getResourceVisual(resourceKey, Number(option.key), option.value)?.src,
          }))}
          selectedIndex={selectedIndex}
          groupOf={(option) => groupNames.get(option.value as number)}
          onSelect={(option) => {
            setAnchor(null);
            playSfx("select");
            editor.writeInt(prepared, option.value as number);
            onChange();
          }}
          onClose={() => { playSfx("modal_close"); setAnchor(null); }}
        />
      )}
    </>
  );
}

/* --- helpers (semantics preserved from the old EditorControls) -------------------- */

function itemKey(item: Item, index: number): string {
  return `${item.type}-${"id" in item && item.id ? item.id : ""}-${"offset" in item ? (item as ItemInt).offset : ""}-${index}`;
}

function getTabLabel(parent: ItemTabs, name: string | undefined, index: number, t: TFunction): string {
  if (name) return stripHtml(name);

  if (parent.resource) {
    const resource = getCurrentGameJson().resources?.[parent.resource];
    if (resource && typeof resource !== "string" && !Array.isArray(resource)) {
      return (resource as { [key: number]: string })[index] || t("common.slot", { number: index + 1 });
    }
  }

  if (parent.enumeration) {
    return fillPlaceholders(parent.enumeration, index + 1);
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

interface SearchContext {
  editor: RebirthSaveEditor;
  /** Trimmed and in lower case. */
  query: string;
  showHidden: boolean;
  t: TFunction;
}

function includesText(text: string | undefined, query: string): boolean {
  return !query || Boolean(text && stripHtml(text).toLowerCase().includes(query));
}

function nameMatches(item: Item, query: string): boolean {
  return !query || ("name" in item && Boolean(item.name) && includesText(item.name, query));
}

function matchesItems(items: Item[], search: SearchContext): boolean {
  return !search.query || items.some((item) => {
    if (isHidden(item, search.showHidden)) return false;
    const prepared = "id" in item && item.id ? search.editor.prepareItem(item) : item;
    return !isHidden(prepared, search.showHidden) && matchesQuery(prepared, search);
  });
}

/** A tab stays when its own name or something in it matches. Rows of an inventory only count by name and value. */
function tabMatches(parent: ItemTabs, tab: ItemTabs["items"][number], label: string, search: SearchContext): boolean {
  if (isHiddenInventoryTab(parent.resource, label, search.showHidden)) return false;
  if (tab.hidden && !search.showHidden) return false;
  if (includesText(label, search.query)) return true;
  return isInventoryPickerResource(parent.resource)
    ? valuesMatch(tab.items, search)
    : matchesItems(tab.items, search);
}

function valuesMatch(items: Item[], search: SearchContext): boolean {
  return items.some((item) => {
    if (isHidden(item, search.showHidden)) return false;
    if ("items" in item) return valuesMatch(item.items as Item[], search);
    return item.type === "variable" && valueMatches(item as ItemInt, search);
  });
}

let matchingKeys: { resource: unknown; query: string; keys: Set<number> } | undefined;

/** Keys of a list of names whose name contains the text (remembered, as thousands of rows share one list). */
function keysMatching(resource: Record<number, string>, query: string): Set<number> {
  if (matchingKeys?.resource !== resource || matchingKeys.query !== query) {
    const keys = Object.entries(resource).filter(([, name]) => name.toLowerCase().includes(query)).map(([key]) => Number(key));
    matchingKeys = { resource, query, keys: new Set(keys) };
  }
  return matchingKeys.keys;
}

/** Compares with the name of the value the field has now, not with every name it could have. */
function valueMatches(item: ItemInt, { editor, query }: SearchContext): boolean {
  const resource = item.resource ? getCurrentGameJson().resources?.[item.resource] : undefined;
  if (!resource || typeof resource === "string" || Array.isArray(resource)) return false;
  const keys = keysMatching(resource, query);
  return keys.size > 0 && keys.has(Number(editor.readInt(item)));
}

function matchesQuery(item: Item, search: SearchContext): boolean {
  if (nameMatches(item, search.query)) return true;

  switch (item.type) {
    case "bitflags":
      return (item as ItemBitflags).flags.some((flag) => (!flag.hidden || search.showHidden) && includesText(flag.label, search.query));
    case "tabs":
      return (item as ItemTabs).items.some((tab, index) => tabMatches(item as ItemTabs, tab, getTabLabel(item as ItemTabs, tab.name, index, search.t), search));
    case "variable":
      return valueMatches(item as ItemInt, search);
    default:
      return "items" in item && matchesItems(item.items as Item[], search);
  }
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, "");
}
