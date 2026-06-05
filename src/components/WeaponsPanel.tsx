import ClearIcon from "@mui/icons-material/Clear";
import SearchIcon from "@mui/icons-material/Search";
import {
  Autocomplete,
  Box,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { getWeaponVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { playSfx } from "../sfx";

const WEAPON_ROW_HEIGHT = 54;
const WEAPON_ICON_SX = {
  width: 28,
  height: 28,
  overflow: "hidden",
  flexShrink: 0,
  position: "relative" as const,
  background: "linear-gradient(145deg, rgba(5, 17, 38, 0.82), rgba(0, 0, 0, 0.65))",
  border: "1px solid rgba(165, 231, 255, 0.3)",
  borderRadius: "4px",
  clipPath: "polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%)",
};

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

interface WeaponsPanelProps {
  editor: RebirthSaveEditor;
  onChange: () => void;
}

export function WeaponsPanel({ editor, onChange }: WeaponsPanelProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [showEmpty, setShowEmpty] = useState(false);
  const [revision, setRevision] = useState(0);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listParentRef = useRef<HTMLDivElement>(null);

  function handleQueryChange(value: string): void {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => playSfx("typing"), 300);
    setQuery(value);
  }

  const weaponOptions: WeaponOption[] = useMemo(() => {
    const resource = editor.getWeaponsResourceMap();
    const groups = editor.getWeaponsGroups();

    const groupFor = (idx: number): string =>
      groups.find((g) => g.options.includes(idx))?.name ?? "Other";

    return Object.entries(resource)
      .filter(([k]) => Number(k) !== EMPTY_INDEX)
      .map(([k, v]) => ({ key: Number(k), label: v as string, group: groupFor(Number(k)) }));
  }, [editor]);

  const slots: WeaponSlot[] = useMemo(() => {
    const resource = editor.getWeaponsResourceMap();
    return Array.from({ length: 128 }, (_, i) => {
      const weaponIndex = editor.getWeaponSlotIndex(i);
      return {
        slotIndex: i,
        weaponIndex,
        weaponName:
          weaponIndex === EMPTY_INDEX ? "" : ((resource[weaponIndex] as string) ?? "Unknown"),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, revision]);

  const visibleSlots = useMemo(
    () =>
      slots.filter((slot) => {
        if (!showEmpty && slot.weaponIndex === EMPTY_INDEX) return false;
        if (query && !slot.weaponName.toLowerCase().includes(query.toLowerCase())) return false;
        return true;
      }),
    [slots, showEmpty, query],
  );

  const occupiedCount = useMemo(
    () => slots.filter((s) => s.weaponIndex !== EMPTY_INDEX).length,
    [slots],
  );

  function handleChange(slotIndex: number, option: WeaponOption | null): void {
    if (!option) return;
    playSfx("select");
    editor.setWeaponSlot(slotIndex, option.key);
    onChange();
    setRevision((r) => r + 1);
  }

  function handleClear(slotIndex: number): void {
    playSfx("clear");
    editor.setWeaponSlot(slotIndex, EMPTY_INDEX);
    onChange();
    setRevision((r) => r + 1);
  }

  // TanStack Virtual exposes instance methods that React Compiler intentionally skips.
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: visibleSlots.length,
    getScrollElement: () => listParentRef.current,
    estimateSize: () => WEAPON_ROW_HEIGHT,
    overscan: 12,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastItem = virtualItems[virtualItems.length - 1];
  const prevLastIndexRef = useRef(-1);
  if (lastItem && lastItem.index >= visibleSlots.length - 1 && prevLastIndexRef.current !== lastItem.index) {
    prevLastIndexRef.current = lastItem.index;
    playSfx("bumper");
  }

  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "stretch", sm: "center" }, flexWrap: "wrap" }}
      >
        <TextField
          size="small"
          placeholder={t("weapons.filter")}
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
          sx={{ flex: 1, maxWidth: 340 }}
        />
        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
          {t("weapons.occupiedSlots", { occupied: occupiedCount, total: 128 })}
        </Typography>
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={showEmpty}
              onChange={(e) => { playSfx(e.target.checked ? "toggle_on" : "toggle_off"); setShowEmpty(e.target.checked); }}
            />
          }
          label={<Typography variant="body2">{t("weapons.showEmptySlots")}</Typography>}
        />
      </Stack>

      <Typography variant="body2" color="text.secondary">
        {t("weapons.usage")}
      </Typography>

      <Box
        ref={listParentRef}
        sx={{
          height: "calc(100vh - 300px)",
          minHeight: 300,
          overflowY: "auto",
          position: "relative",
          "&::-webkit-scrollbar": { width: 6 },
          "&::-webkit-scrollbar-track": { background: "transparent" },
          "&::-webkit-scrollbar-thumb": { background: "rgba(130, 244, 255, 0.18)", borderRadius: 3 },
        }}
      >
        <Box sx={{ height: rowVirtualizer.getTotalSize(), position: "relative" }}>
          {virtualItems.map((virtualItem) => {
            const slot = visibleSlots[virtualItem.index];
            return (
              <Box
                key={virtualItem.key}
                data-index={virtualItem.index}
                ref={rowVirtualizer.measureElement}
                sx={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${virtualItem.start}px)`,
                  pb: 0.5,
                }}
              >
                <WeaponSlotRow
                  slot={slot}
                  weaponOptions={weaponOptions}
                  onWeaponChange={(option) => handleChange(slot.slotIndex, option)}
                  onClear={() => handleClear(slot.slotIndex)}
                />
              </Box>
            );
          })}
        </Box>
        {visibleSlots.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
            {t("weapons.noMatches")}
          </Typography>
        )}
      </Box>
    </Stack>
  );
}

interface WeaponSlotRowProps {
  slot: WeaponSlot;
  weaponOptions: WeaponOption[];
  onWeaponChange: (option: WeaponOption | null) => void;
  onClear: () => void;
}

function WeaponSlotRow({ slot, weaponOptions, onWeaponChange, onClear }: WeaponSlotRowProps) {
  const { t } = useTranslation();
  const isEmpty = slot.weaponIndex === EMPTY_INDEX;
  const visual = isEmpty ? undefined : getWeaponVisualByIndex(slot.weaponIndex);
  const selected = isEmpty
    ? null
    : (weaponOptions.find((o) => o.key === slot.weaponIndex) ?? null);

  return (
    <Box sx={{
      p: "4px 6px",
      borderRadius: 1,
      border: "1px solid rgba(165, 231, 255, 0.1)",
      background: isEmpty ? "transparent" : "rgba(0, 18, 46, 0.4)",
    }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ width: 28, textAlign: "right", flexShrink: 0, fontFamily: '"Cascadia Mono", "Consolas", monospace', fontSize: "0.65rem" }}
          title={t("weapons.inventorySlot", { number: slot.slotIndex + 1 })}
        >
          {slot.slotIndex + 1}
        </Typography>

        <Autocomplete
          size="small"
          sx={{ flex: 1 }}
          options={weaponOptions}
          value={selected}
          getOptionLabel={(o) => o.label}
          groupBy={(o) => o.group}
          isOptionEqualToValue={(a, b) => a.key === b.key}
          renderOption={(props, option) => {
            const optVisual = getWeaponVisualByIndex(option.key);
            return (
              <Box component="li" {...props}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Box sx={{ ...WEAPON_ICON_SX, ...(optVisual ? { "--resource-accent": optVisual.accent } : {}) }}>
                    {optVisual && <Box component="img" src={optVisual.src} alt="" sx={{ width: "100%", height: "100%", objectFit: "contain" }} />}
                  </Box>
                  <span>{option.label}</span>
                </Stack>
              </Box>
            );
          }}
          onChange={(_, option) => onWeaponChange(option)}
          renderInput={(params) => (
            <TextField
              {...params}
              label={t("common.slot", { number: slot.slotIndex + 1 })}
              placeholder={isEmpty ? t("weapons.emptyPlaceholder") : undefined}
              slotProps={{
                ...params.slotProps,
                input: {
                  ...params.slotProps.input,
                  startAdornment: (
                    <>
                      <InputAdornment position="start">
                        <Box sx={{ ...WEAPON_ICON_SX, ...(visual ? { "--resource-accent": visual.accent } : {}) }}>
                          {visual && <Box component="img" src={visual.src} alt="" sx={{ width: "100%", height: "100%", objectFit: "contain" }} />}
                        </Box>
                      </InputAdornment>
                      {params.slotProps.input.startAdornment}
                    </>
                  ),
                },
              }}
            />
          )}
        />

        {!isEmpty && (
          <Tooltip title={t("weapons.removeFromInventory")}>
            <IconButton size="small" onClick={onClear} aria-label={t("weapons.removeWeaponFromSlot")}>
              <ClearIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    </Box>
  );
}
