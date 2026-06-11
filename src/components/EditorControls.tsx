import SearchIcon from "@mui/icons-material/Search";
import {
  Autocomplete,
  Box,
  Checkbox,
  Chip,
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
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { getCurrentGameJson, readCondition } from "../core/editorContext";
import { getIntMax, getIntMin, objToArrayKeyValue, round } from "../core/format";
import { playSfx } from "../sfx";
import type { IntOperationConvert, ObjectKeyValue, ResourceGroups } from "../core/types";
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
    <Stack spacing={1.5}>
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

const ItemRenderer = memo(function ItemRenderer({ item, editor, query, showHidden, onChange, depth }: ItemRendererProps) {
  const handleOnChange = useCallback(() => onChange(), [onChange]);

  if (isHidden(item, showHidden) || !matchesQuery(item, query, editor, showHidden)) {
    return null;
  }

      switch (item.type) {
        case "tabs":
          return <TabsRenderer editor={editor} item={item as ItemTabs} query={query} showHidden={showHidden} onChange={handleOnChange} depth={depth} />;
        case "section":
          return <SectionRenderer editor={editor} item={item as ItemSection} query={query} showHidden={showHidden} onChange={handleOnChange} depth={depth} />;
        case "group":
          return <GroupRenderer editor={editor} item={item as ItemGroup} query={query} showHidden={showHidden} onChange={handleOnChange} depth={depth} />;
        case "bitflags":
          return <BitflagsRenderer editor={editor} item={item as ItemBitflags} query={query} showHidden={showHidden} onChange={handleOnChange} />;
        case "variable":
          return <IntField editor={editor} item={item as ItemInt} onChange={handleOnChange} compact={false} />;
    case "message":
      return (
        <Typography variant="body2" color="text.secondary">
          {item.message}
        </Typography>
      );
    default:
      return null;
  }
});

function TabsRenderer({ item, editor, query, showHidden, onChange, depth }: SharedEditorProps & { depth: number; item: ItemTabs }) {
  const { t } = useTranslation();
  const visibleTabs = useMemo(
    () =>
      item.items
        .map((tab, index) => {
          const label = getTabLabel(item, tab.name, index, t);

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
    [editor, item, query, showHidden, t],
  );
  const [selectedIndex, setSelectedIndex] = useState(item.defaultIndex || 0);
  const selected = visibleTabs.find((entry) => entry.index === selectedIndex) || visibleTabs[0];

  if (!visibleTabs.length) {
    return null;
  }

  const inventoryPicker = isInventoryPickerResource(item.resource);
  const largeSelector = visibleTabs.length > 24 && !(inventoryPicker && !showHidden);

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "minmax(0, 1fr)",
          lg: inventoryPicker
            ? "minmax(320px, 380px) minmax(0, 1fr)"
            : "minmax(230px, 300px) minmax(0, 1fr)",
        },
        gridTemplateRows: "max-content auto",
        gap: { xs: 1.5, lg: 0 },
      }}
      data-depth={depth}
      data-resource={item.resource}
    >
      {largeSelector ? (
        <Autocomplete
          size="small"
          disableClearable
          value={selected || null}
          options={visibleTabs}
          getOptionLabel={(option) => option.label}
          isOptionEqualToValue={(a, b) => a.index === b.index}
          onChange={(_event, value) => { if (value) { playSfx("tab"); setSelectedIndex(value.index); } }}
          sx={{ width: "min(100%, 640px)" }}
          renderOption={(props, option) => (
            <Box component="li" {...props}>
              <ResourceLabel label={option.label} visual={option.visual} />
            </Box>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              label={item.resource ? t("editor.entry") : t("editor.section")}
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
          sx={item.vertical ? {
            borderRight: { lg: "1px solid rgba(165, 231, 255, 0.2)" },
            borderBottom: { xs: "1px solid rgba(165, 231, 255, 0.2)", lg: "none" },
            overflowY: "auto",
            maxHeight: { xs: "none", lg: "calc(100vh - 120px)" },
            position: { xs: "static", lg: "sticky" },
            top: { lg: 0 },
            minWidth: { xs: 0, lg: 280 },
          } : {}}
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

      <Box sx={{
        gridColumn: largeSelector ? "1 / -1" : undefined,
        p: item.vertical || largeSelector ? 2 : { xs: 0, sm: "0 12px" },
        borderLeft: { xs: "none", lg: inventoryPicker && !largeSelector ? "1px solid rgba(165, 231, 255, 0.32)" : "none" },
        minWidth: 0,
        pt: { xs: 0.5, lg: 2 },
      }}>
        {selected && (
          <Stack spacing={1.25}>
            {selected.visual && shouldShowResourcePreview(selected.visual) && (
              <ResourcePreview label={selected.label} visual={selected.visual} />
            )}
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
    <Box
      sx={{
        position: "relative",
        p: 1.5,
        pt: 0,
        overflow: "hidden",
        "&::before": {
          content: '""',
          position: "absolute",
          left: 0, top: 0, bottom: 0,
          width: 3,
          background: "linear-gradient(to bottom, #82f4ff, transparent)",
          opacity: depth === 1 ? 0.7 : depth === 2 ? 0.3 : 0,
          transition: "opacity 150ms",
        },
      }}
      data-depth={depth}
    >
      {item.name && (
        <Typography
          variant="subtitle2"
          sx={{
            position: "sticky",
            top: 0,
            fontSize: "0.7rem",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "primary.main",
            px: 1.5,
            py: 1,
            pl: 0,
            zIndex: 1,
          }}
        >
          {stripHtml(item.name)}
        </Typography>
      )}
      <Box sx={item.flex ? { display: "flex", flexDirection: "column", pt: 2 } : { display: "grid", gap: 2 }}>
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
    <Box sx={{
      position: "relative",
      p: "10px 14px 6px",
      borderRadius: 1,
      border: "1px solid rgba(165, 231, 255, 0.12)",
      "&::before": {
        content: '""',
        position: "absolute",
        left: 0, top: 0, bottom: 0,
        width: 3,
        borderRadius: "1px 0 0 1px",
        background: "linear-gradient(to bottom, rgba(130, 244, 255, 0.6), transparent)",
      },
    }}>
      {item.name && (
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Typography variant="caption" sx={{ color: "rgba(220, 245, 255, 0.65)" }}>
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
    <Box sx={{ position: "relative", p: "10px 14px 6px" }}>
      {prepared.name && (
        <Typography variant="caption" sx={{ color: "rgba(220, 245, 255, 0.65)" }}>
          {stripHtml(prepared.name)}
        </Typography>
      )}
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "8px 12px" }}>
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
  const { t } = useTranslation();
  const prepared = editor.prepareItem(item);
  const gameJson = getCurrentGameJson();
  const value = editor.readInt(prepared);
  const label = prepared.name ? stripHtml(prepared.name) : compact ? compactLabel(prepared, t) : `0x${prepared.offset.toHex()}`;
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
    const emptyOption = getEmptyResourceOption(resourceOptions.options);

    return (
      <Autocomplete
        sx={compact ? { width: 92 } : {}}
        size="small"
        disabled={prepared.disabled}
        disableClearable={!emptyOption}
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
          const nextOption = option || emptyOption;

          if (!nextOption) {
            return;
          }

          playSfx("select");
          editor.writeInt(prepared, Number(nextOption.key));
          onChange();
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
        sx={compact ? { width: 92 } : {}}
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
  const { t } = useTranslation();
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleQueryChange(value: string): void {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => playSfx("typing"), 300);
    onQueryChange(value);
  }
  return (
    <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} sx={{ alignItems: { xs: "stretch", md: "center" } }}>
      <TextField
        size="small"
        placeholder={t("editor.searchPlaceholder")}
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
        <ToggleButton value="standard">{t("editor.parsed")}</ToggleButton>
        <ToggleButton value="all">{t("editor.showHiddenFields")}</ToggleButton>
      </ToggleButtonGroup>
    </Stack>
  );
}

export function SectionSummary({ items, editor }: { editor: RebirthSaveEditor; items: Item[] }) {
  const { t } = useTranslation();
  const counts = useMemo(() => countItems(items, editor), [editor, items]);

  const parts: string[] = [];
  if (counts.variables > 0) parts.push(t("editor.fieldsCount", { count: counts.variables }));
  if (counts.bitflags > 0) parts.push(t("editor.flagsCount", { count: counts.bitflags }));

  if (!parts.length) return null;

  return (
    <Typography variant="caption" sx={{ color: "rgba(220, 245, 255, 0.45)", letterSpacing: "0.04em" }}>
      {parts.join("  ·  ")}
    </Typography>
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

function getTabLabel(parent: ItemTabs, name: string | undefined, index: number, t: ReturnType<typeof useTranslation>["t"]): string {
  if (name) {
    return stripHtml(name);
  }

  if (parent.resource) {
    const resource = getCurrentGameJson().resources?.[parent.resource];

    if (resource && typeof resource !== "string" && !Array.isArray(resource)) {
      return resource[index] || t("common.slot", { number: index + 1 });
    }
  }

  if (parent.enumeration) {
    return parent.enumeration.format(index + 1);
  }

  return parent.indexes ? t("common.slot", { number: index + 1 }) : t("editor.section", { defaultValue: "Section" }) + ` ${index + 1}`;
}

function getPreviewSx(visual: ResourceVisual): object {
  const isChar = visual.kind === "character" || visual.kind === "outfit";
  const isCard = visual.kind === "card";
  const isMateria = visual.kind === "materia";
  if (isChar || isCard) {
    return {
      "--resource-preview-size": isChar ? "clamp(120px, 28vw, 164px)" : "clamp(112px, 24vw, 152px)",
      background: "none",
      p: 0,
      borderRadius: isChar ? 0 : "6px",
    };
  }
  if (isMateria) {
    return {
      "--resource-preview-size": "clamp(34px, 5vw, 42px)",
      borderRadius: "999px",
      background: "linear-gradient(145deg, rgba(17, 60, 120, 0.88), rgba(1, 9, 24, 0.92))",
      border: "1px solid rgba(165, 231, 255, 0.22)",
      p: 0.35,
    };
  }
  return {
    "--resource-preview-size": "clamp(58px, 10vw, 82px)",
    borderRadius: "6px",
    background: "linear-gradient(145deg, rgba(17, 60, 120, 0.88), rgba(1, 9, 24, 0.92))",
    border: "1px solid rgba(165, 231, 255, 0.22)",
    p: 1,
  };
}

function getPreviewImgSx(visual: ResourceVisual): object {
  const size = "var(--resource-preview-size, 128px)";
  if (visual.kind === "materia") {
    return {
      width: size,
      height: size,
      maxWidth: "100%",
      maxHeight: "100%",
      objectFit: "contain",
      display: "block",
      margin: "0 auto",
    };
  }
  return {
    width: "min(100%, var(--resource-preview-size, 128px))",
    height: size,
    maxWidth: "100%",
    maxHeight: "100%",
    objectFit: "contain",
  };
}

function getIconShape(visual: ResourceVisual): object {
  if (visual.kind === "materia") return { borderRadius: "999px" };
  if (visual.kind === "card" || visual.kind === "character" || visual.kind === "outfit") return { borderRadius: "6px" };
  return { borderRadius: "4px", clipPath: "polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%)" };
}

function ResourcePreview({ label, visual }: { label: string; visual: ResourceVisual }) {
  return (
    <Box
      sx={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
        overflow: "hidden",
        gap: "12px",
        width: "fit-content",
        maxWidth: "100%",
        flex: "0 0 auto",
        "--resource-accent": visual.accent,
        ...getPreviewSx(visual),
      }}
    >
      <Box component="img" src={visual.src} alt={label} sx={getPreviewImgSx(visual)} />
    </Box>
  );
}

function shouldShowResourcePreview(visual: ResourceVisual): boolean {
  return visual.kind !== "materia";
}

function ResourceLabel({ label, visual }: { label: string; visual?: ResourceVisual }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "10px", alignItems: "center" }}>
      {visual && <ResourceIcon visual={visual} />}
      <Box sx={{ minWidth: 0, display: "grid", gap: "1px" }}>
        <Typography component="span" sx={{ fontSize: "0.8125rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
          {label}
        </Typography>
        {visual && (
          <Typography component="span" sx={{ fontSize: "0.6875rem", color: "rgba(255,255,255,0.5)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.2 }}>
            {visual.label}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

function ResourceIcon({ compact = false, visual }: { compact?: boolean; visual: ResourceVisual }) {
  const size = visual.kind === "materia" ? (compact ? 22 : 28) : compact ? 28 : 38;
  return (
    <Box
      sx={{
        width: size,
        justifyItems: 'center',
        height: size,
        overflow: "hidden",
        flexShrink: 0,
        position: "relative",
        background: "linear-gradient(145deg, rgba(5, 17, 38, 0.82), rgba(0, 0, 0, 0.65))",
        border: "1px solid",
        borderColor: visual.accent ? "transparent" : "rgba(165, 231, 255, 0.3)",
        "--resource-accent": visual.accent,
        ...getIconShape(visual),
      }}
    >
      <Box
        component="img"
        src={visual.src}
        alt=""
        sx={visual.kind === "materia"
          ? { width: "200%", height: "200%", objectFit: "contain", display: "block", position: 'relative', bottom: '13px' }
          : { width: "100%", height: "100%", maxWidth: "100%", maxHeight: "100%", objectFit: "contain", display: "block" }
        }
      />
    </Box>
  );
}

function isInventoryPickerResource(resource?: string): boolean {
  return resource === "inventoryMateriaNames" || resource === "inventoryItemNames";
}

function isHiddenInventoryTab(resource: string | undefined, label: string, showHidden: boolean): boolean {
  return !showHidden && isInventoryPickerResource(resource) && (label === "-" || /^Slot \d+$/u.test(label) || /^スロット \d+$/u.test(label));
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

function compactLabel(item: ItemInt, t: ReturnType<typeof useTranslation>["t"]): string {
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

  return item.suffix || item.prefix || t("editor.value");
}

function getEmptyResourceOption(options: ObjectKeyValue<string>[]): ObjectKeyValue<string> | undefined {
  return options.find((option) => option.value.trim() === "-")
    ?? options.find((option) => Number(option.key) === 0xffffffff)
    ?? options.find((option) => Number(option.key) === 0x10);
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
