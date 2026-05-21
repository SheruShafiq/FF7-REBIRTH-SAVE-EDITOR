import SearchIcon from "@mui/icons-material/Search";
import {
  Autocomplete,
  Box,
  Checkbox,
  Chip,
  Divider,
  FormControlLabel,
  InputAdornment,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { useMemo, useRef, useState } from "react";

import { getCurrentGameJson, readCondition } from "../core/editorContext";
import { getIntMax, getIntMin, objToArrayKeyValue, round } from "../core/format";
import { playSfx } from "../sfx";
import type { IntOperationConvert, ResourceGroups } from "../core/types";
import { getResourceVisual, type ResourceVisual } from "../domain/rebirth/inventoryVisualAssets";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import type {
  Item,
  ItemBitflags,
  ItemGroup,
  ItemInt,
  ItemSection,
  ItemTabs,
} from "../core/types";

interface EditorControlsProps {
  editor: RebirthSaveEditor;
  items: Item[];
  query: string;
  showHidden: boolean;
  onChange: () => void;
}

export function EditorControls(props: EditorControlsProps) {
  return (
    <Stack spacing={1.5} className="editor-control-stack">
      {props.items.map((item, index) => (
        <ItemRenderer key={`${item.type}-${"id" in item ? item.id : ""}-${index}`} {...props} item={item} depth={0} />
      ))}
    </Stack>
  );
}

type SharedEditorProps = Omit<EditorControlsProps, "items">;

interface ItemRendererProps extends SharedEditorProps {
  depth: number;
  item: Item;
}

function ItemRenderer({ item, editor, query, showHidden, onChange, depth }: ItemRendererProps) {
  if (isHidden(item, showHidden) || !matchesQuery(item, query, editor, showHidden)) {
    return null;
  }

  switch (item.type) {
    case "tabs":
      return <TabsRenderer editor={editor} item={item as ItemTabs} query={query} showHidden={showHidden} onChange={onChange} depth={depth} />;
    case "section":
      return <SectionRenderer editor={editor} item={item as ItemSection} query={query} showHidden={showHidden} onChange={onChange} depth={depth} />;
    case "group":
      return <GroupRenderer editor={editor} item={item as ItemGroup} query={query} showHidden={showHidden} onChange={onChange} depth={depth} />;
    case "bitflags":
      return <BitflagsRenderer editor={editor} item={item as ItemBitflags} query={query} showHidden={showHidden} onChange={onChange} />;
    case "variable":
      return <IntField editor={editor} item={item as ItemInt} onChange={onChange} compact={false} />;
    case "message":
      return (
        <Typography variant="body2" color="text.secondary">
          {item.message}
        </Typography>
      );
    default:
      return null;
  }
}

function TabsRenderer({ item, editor, query, showHidden, onChange, depth }: SharedEditorProps & { depth: number; item: ItemTabs }) {
  const visibleTabs = useMemo(
    () =>
      item.items
        .map((tab, index) => {
          const label = getTabLabel(item, tab.name, index);

          return {
            tab,
            index,
            label,
            visual: getResourceVisual(item.resource, index, label),
          };
        })
        .filter(({ label, tab }) => {
          if (isHiddenInventoryTab(item.resource, label, showHidden)) {
            return false;
          }

          return (!tab.hidden || showHidden) && matchesItems(tab.items, query, editor, showHidden);
        }),
    [editor, item, query, showHidden],
  );
  const [selectedIndex, setSelectedIndex] = useState(item.defaultIndex || 0);
  const selected = visibleTabs.find((entry) => entry.index === selectedIndex) || visibleTabs[0];

  if (!visibleTabs.length) {
    return null;
  }

  const inventoryPicker = isInventoryPickerResource(item.resource);
  const largeSelector = visibleTabs.length > 24 && !(inventoryPicker && !showHidden);

  return (
    <Box className={inventoryPicker ? "editor-tabs inventory-editor-tabs" : "editor-tabs"} data-depth={depth} data-resource={item.resource}>
      {largeSelector ? (
        <Autocomplete
          size="small"
          value={selected || null}
          options={visibleTabs}
          getOptionLabel={(option) => option.label}
          isOptionEqualToValue={(a, b) => a.index === b.index}
          onChange={(_event, value) => { playSfx("tab"); setSelectedIndex(value!.index); }}
          renderOption={(props, option) => (
            <Box component="li" {...props}>
              <ResourceLabel label={option.label} visual={option.visual} />
            </Box>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              label={item.resource ? "Entry" : "Section"}
              slotProps={{
                ...params.slotProps,
                input: {
                  ...params.slotProps.input,
                  startAdornment: (
                    <>
                      {selected?.visual ? (
                        <InputAdornment position="start">
                          <ResourceIcon visual={selected.visual} compact />
                        </InputAdornment>
                      ) : (
                        <InputAdornment position="start">
                          <SearchIcon fontSize="small" />
                        </InputAdornment>
                      )}
                      {params.slotProps.input.startAdornment}
                    </>
                  ),
                },
              }}
            />
          )}
        />
      ) : (
        <Tabs
        scrollButtons={false}
          value={selected?.index ?? visibleTabs[0].index}
          onChange={(_event, value) => { playSfx("tab"); setSelectedIndex(value); }}
          orientation={item.vertical ? "vertical" : "horizontal"}
          variant="scrollable"
          allowScrollButtonsMobile
          className={item.vertical ? "vertical-tabs" : ""}
          // sx={{
          //   pt: '6px'
          // }}
        >
          {visibleTabs.map(({ index, label, tab, visual }) => (
            <Tab sx={{
              maxWidth: '100%'
            }}
              key={index}
              value={index}
              label={<ResourceLabel label={label} visual={visual} />}
              disabled={tab.disabled || readCondition(tab.disableTabIf)}
            />
          ))}
        </Tabs>
      )}

      <Box className={`${item.vertical || largeSelector ? "tab-panel vertical-panel" : "tab-panel"}${inventoryPicker ? " inventory-detail-panel" : ""}`}>
        {selected && (
          <Stack spacing={1.25}>
            {selected.visual && <ResourcePreview label={selected.label} visual={selected.visual} />}
            {selected.tab.items.map((child, index) => (
              <ItemRenderer
                key={`${selected.index}-${child.type}-${"id" in child ? child.id : ""}-${index}`}
                editor={editor}
                item={child}
                query={query}
                showHidden={showHidden}
                onChange={onChange}
                depth={depth + 1}
              />
            ))}
          </Stack>
        )}
      </Box>
    </Box>
  );
}

function SectionRenderer({ item, editor, query, showHidden, onChange, depth }: SharedEditorProps & { depth: number; item: ItemSection }) {
  return (
    <Box className="editor-section" data-depth={depth}>
      {item.name && (
        <Typography className="section-title" variant="subtitle2">
          {stripHtml(item.name)}
        </Typography>
      )}
      <Box className={item.flex ? "field-grid" : "field-stack"}>
        {item.items.map((child, index) => (
          <ItemRenderer
            key={`${child.type}-${"id" in child ? child.id : ""}-${index}`}
            editor={editor}
            item={child}
            query={query}
            showHidden={showHidden}
            onChange={onChange}
            depth={depth + 1}
          />
        ))}
      </Box>
    </Box>
  );
}

function GroupRenderer({ item, editor, query, showHidden, onChange }: SharedEditorProps & { depth: number; item: ItemGroup }) {
  const visibleItems = item.items.filter((child) => !isHidden(child, showHidden) && matchesQuery(child, query, editor, showHidden));

  if (!visibleItems.length) {
    return null;
  }

  return (
    <Box className="group-field">
      {item.name && (
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Typography variant="caption" className="control-label">
            {stripHtml(item.name)}
          </Typography>
          {item.mode && <Chip size="small" label={item.mode} />}
        </Stack>
      )}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
        {visibleItems.map((child, index) => (
          <IntField key={`${child.offset}-${child.id || ""}-${index}`} editor={editor} item={child} onChange={onChange} compact />
        ))}
      </Stack>
    </Box>
  );
}

function BitflagsRenderer({ item, editor, query, showHidden, onChange }: Pick<EditorControlsProps, "editor" | "query" | "showHidden" | "onChange"> & { item: ItemBitflags }) {
  const prepared = editor.prepareItem(item);
  const flags = editor.readBitflags(prepared).filter((flag) => {
    if (flag.hidden && !showHidden) {
      return false;
    }

    return !query || flag.label.toLowerCase().includes(query.toLowerCase()) || prepared.name?.toLowerCase().includes(query.toLowerCase());
  });

  if (!flags.length) {
    return null;
  }

  return (
    <Box className="bitflag-panel">
      {prepared.name && (
        <Typography variant="caption" className="control-label">
          {stripHtml(prepared.name)}
        </Typography>
      )}
      <Box className="bitflag-grid">
        {flags.map((flag) => (
          <FormControlLabel
            key={`${flag.offset}-${flag.bit}-${flag.label}`}
            control={
              <Checkbox
                size="small"
                checked={flag.checked}
                disabled={prepared.disabled || flag.disabled}
                onChange={(event) => {
                  playSfx(event.target.checked ? "toggle_on" : "toggle_off");
                  editor.writeBitflag(prepared, flag, event.target.checked);
                  onChange();
                }}
              />
            }
            label={stripHtml(flag.label)}
          />
        ))}
      </Box>
    </Box>
  );
}

interface IntFieldProps {
  compact: boolean;
  editor: RebirthSaveEditor;
  item: ItemInt;
  onChange: () => void;
}

function IntField({ item, editor, onChange, compact }: IntFieldProps) {
  const prepared = editor.prepareItem(item);
  const gameJson = getCurrentGameJson();
  const value = editor.readInt(prepared);
  const label = prepared.name ? stripHtml(prepared.name) : compact ? compactLabel(prepared) : `0x${prepared.offset.toHex()}`;
  const resourceKey = prepared.resource;
  const resource = resourceKey ? gameJson.resources?.[resourceKey] : undefined;
  const resourceOrder = resourceKey ? gameJson.resourcesOrder?.[resourceKey] : undefined;
  const groups = resourceKey ? (gameJson.resourcesGroups?.[resourceKey] as ResourceGroups | undefined) : undefined;
  const resourceOptions = useMemo(() => {
    if (!resource || typeof resource === "string" || Array.isArray(resource)) {
      return undefined;
    }

    const options = objToArrayKeyValue<string>(resource, resourceOrder);

    return {
      optionByKey: new Map(options.map((option) => [Number(option.key), option] as const)),
      options,
    };
  }, [resource, resourceOrder]);
  const optionGroups = useMemo(() => buildOptionGroupMap(groups), [groups]);

  if (resourceOptions) {
    const selected = resourceOptions.optionByKey.get(Number(value)) || null;
    const selectedVisual = selected && resourceKey ? getResourceVisual(resourceKey, Number(selected.key), selected.value) : undefined;

    return (
      <Autocomplete
        className={compact ? "compact-field" : ""}
        size="small"
        disabled={prepared.disabled}
        options={resourceOptions.options}
        value={selected}
        getOptionLabel={(option) => option.value}
        groupBy={(option) => optionGroups.get(Number(option.key)) || ""}
        isOptionEqualToValue={(a, b) => a.key === b.key}
        renderOption={(props, option) => (
          <Box component="li" {...props}>
            <ResourceLabel label={option.value} visual={getResourceVisual(resourceKey, Number(option.key), option.value)} />
          </Box>
        )}
        onChange={(_event, option) => {
          if (option) {
            playSfx("select");
            editor.writeInt(prepared, Number(option.key));
            onChange();
          }
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={label}
            slotProps={{
              ...params.slotProps,
              input: {
                ...params.slotProps.input,
                startAdornment: (
                  <>
                    {selectedVisual && (
                      <InputAdornment position="start">
                        <ResourceIcon visual={selectedVisual} compact />
                      </InputAdornment>
                    )}
                    {params.slotProps.input.startAdornment}
                  </>
                ),
              },
            }}
          />
        )}
      />
    );
  }

  const displayValue = prepared.dataType === "float32" ? round(value, 3) : value;

  return (
    <Tooltip title={prepared.hint || ""} disableHoverListener={!prepared.hint}>
      <TextField
        className={compact ? "compact-field" : ""}
        size="small"
        type="number"
        label={label}
        value={displayValue}
        disabled={prepared.disabled}
        slotProps={{
          htmlInput: {
            min: getIntMin(prepared),
            max: getIntMax(prepared),
            step: prepared.step || (prepared.dataType === "float32" ? 0.001 : 1),
            "data-testid": prepared.test ? "tested-field" : undefined,
          },
        }}
        onChange={(event) => {
          playSfx(Number(event.target.value) >= Number(displayValue) ? "value_up" : "value_down");
          editor.writeInt(prepared, event.target.value);
          onChange();
        }}
      />
    </Tooltip>
  );
}

export function EditorToolbar({
  query,
  showHidden,
  onQueryChange,
  onShowHiddenChange,
}: {
  onQueryChange: (value: string) => void;
  onShowHiddenChange: (value: boolean) => void;
  query: string;
  showHidden: boolean;
}) {
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleQueryChange(value: string): void {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => playSfx("typing"), 300);
    onQueryChange(value);
  }
  return (
    <Stack className="editor-toolbar" direction={{ xs: "column", md: "row" }} spacing={1.5} sx={{ alignItems: { xs: "stretch", md: "center" } }}>
      <TextField
        size="small"
        placeholder="Search"
        value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          },
        }}
      />
      <ToggleButtonGroup
        exclusive
        size="small"
        value={showHidden ? "all" : "standard"}
        onChange={(_event, value) => value && (playSfx(value === "all" ? "toggle_on" : "toggle_off"), onShowHiddenChange(value === "all"))}
      >
        <ToggleButton value="standard">Parsed</ToggleButton>
        <ToggleButton value="all">Experimental (MEMORY VIEW)</ToggleButton>
      </ToggleButtonGroup>
    </Stack>
  );
}

export function SectionSummary({ items, editor }: { editor: RebirthSaveEditor; items: Item[] }) {
  const counts = useMemo(() => countItems(items, editor), [editor, items]);

  return (
    <Stack direction="row" spacing={1} divider={<Divider orientation="vertical" flexItem />}>
      <Typography variant="caption">{counts.variables} values</Typography>
      <Typography variant="caption">{counts.bitflags} flags</Typography>
      <Typography variant="caption">{counts.groups} groups</Typography>
    </Stack>
  );
}

function countItems(items: Item[], editor: RebirthSaveEditor): { bitflags: number; groups: number; variables: number } {
  return items.reduce(
    (count, item) => {
      if (item.type === "variable") {
        count.variables += 1;
      } else if (item.type === "bitflags") {
        count.bitflags += (item as ItemBitflags).flags.filter((flag) => !flag.hidden).length;
      } else if (item.type === "group") {
        count.groups += 1;
      }

      if ("items" in item) {
        const childCount = countItems(item.items as Item[], editor);
        count.variables += childCount.variables;
        count.bitflags += childCount.bitflags;
        count.groups += childCount.groups;
      }

      return count;
    },
    { bitflags: 0, groups: 0, variables: 0 },
  );
}

function getTabLabel(parent: ItemTabs, name: string | undefined, index: number): string {
  if (name) {
    return stripHtml(name);
  }

  if (parent.resource) {
    const resource = getCurrentGameJson().resources?.[parent.resource];

    if (resource && typeof resource !== "string" && !Array.isArray(resource)) {
      return resource[index] || `Slot ${index + 1}`;
    }
  }

  if (parent.enumeration) {
    return parent.enumeration.format(index + 1);
  }

  return parent.indexes ? `Slot ${index + 1}` : `Section ${index + 1}`;
}

function ResourcePreview({ label, visual }: { label: string; visual: ResourceVisual }) {
  return (
    <Box
      className={`resource-preview resource-preview-${visual.kind} resource-tone-${visual.tone}`}
      sx={{ "--resource-accent": visual.accent }}
    >
      <Box component="img" src={visual.src} alt={label} />
    </Box>
  );
}

function ResourceLabel({ label, visual }: { label: string; visual?: ResourceVisual }) {
  return (
    <Box className="resource-label">
      {visual && <ResourceIcon visual={visual} />}
      <Box className="resource-label-copy">
        <Typography component="span" className="resource-label-name">
          {label}
        </Typography>
        {visual && (
          <Typography component="span" className="resource-label-kind">
            {visual.label}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

function ResourceIcon({ compact = false, visual }: { compact?: boolean; visual: ResourceVisual }) {
  return (
    <Box
      className={`resource-icon resource-icon-${visual.kind} resource-tone-${visual.tone}${compact ? " resource-icon-compact" : ""}`}
      sx={{ "--resource-accent": visual.accent }}
    >
      <Box component="img" src={visual.src} alt="" />
    </Box>
  );
}

function isInventoryPickerResource(resource?: string): boolean {
  return resource === "inventoryMateriaNames" || resource === "inventoryItemNames";
}

function isHiddenInventoryTab(resource: string | undefined, label: string, showHidden: boolean): boolean {
  return !showHidden && isInventoryPickerResource(resource) && (label === "-" || /^Slot \d+$/u.test(label));
}

function buildOptionGroupMap(groups?: ResourceGroups): Map<number, string> {
  const optionGroups = new Map<number, string>();

  groups?.forEach((group) => {
    group.options.forEach((value) => {
      optionGroups.set(value, group.name);
    });
  });

  return optionGroups;
}

function compactLabel(item: ItemInt): string {
  const conversion = item.operations?.find((operation) => "convert" in operation) as
    | { convert: IntOperationConvert }
    | undefined;

  if (conversion) {
    switch (conversion.convert.to) {
      case "hours":
        return "hh";
      case "minutes":
        return "mm";
      case "seconds":
        return "ss";
      case "milliseconds":
        return "ms";
      default:
        return conversion.convert.to;
    }
  }

  return item.suffix || item.prefix || "Value";
}

function isHidden(item: Item, showHidden: boolean): boolean {
  return Boolean("hidden" in item && item.hidden && !showHidden);
}

function matchesItems(items: Item[], query: string, editor: RebirthSaveEditor, showHidden: boolean): boolean {
  return !query || items.some((item) => matchesQuery(item, query, editor, showHidden));
}

function matchesQuery(item: Item, query: string, editor: RebirthSaveEditor, showHidden: boolean): boolean {
  if (!query) {
    return true;
  }

  const needle = query.toLowerCase();
  const label = [
    "name" in item ? item.name : "",
    "id" in item ? item.id : "",
    item.type,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (label.includes(needle)) {
    return true;
  }

  if (item.type === "bitflags") {
    return (item as ItemBitflags).flags.some((flag) => (!flag.hidden || showHidden) && flag.label.toLowerCase().includes(needle));
  }

  if ("items" in item) {
    return matchesItems(item.items as Item[], query, editor, showHidden);
  }

  if (item.type === "variable" && (item as ItemInt).resource) {
    const resource = getCurrentGameJson().resources?.[(item as ItemInt).resource!];

    return Boolean(resource && typeof resource !== "string" && !Array.isArray(resource) && Object.values(resource).some((value) => value.toLowerCase().includes(needle)));
  }

  return false;
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, "");
}
