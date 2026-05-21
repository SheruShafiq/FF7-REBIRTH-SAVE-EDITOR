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
import { useMemo, useRef, useState } from "react";

import { getWeaponVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { playSfx } from "../sfx";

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
  const [query, setQuery] = useState("");
  const [showEmpty, setShowEmpty] = useState(false);
  const [revision, setRevision] = useState(0);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  return (
    <Stack spacing={2} className="weapons-panel">
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "stretch", sm: "center" }, flexWrap: "wrap" }}
      >
        <TextField
          size="small"
          placeholder="Filter by weapon name…"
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
          {occupiedCount} / 128 slots occupied
        </Typography>
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={showEmpty}
              onChange={(e) => { playSfx(e.target.checked ? "toggle_on" : "toggle_off"); setShowEmpty(e.target.checked); }}
            />
          }
          label={<Typography variant="body2">Show empty slots</Typography>}
        />
      </Stack>

      <Typography variant="body2" color="text.secondary" className="weapons-panel-hint">
        Each row is an inventory slot. Use the dropdown to assign a weapon to that slot, or{" "}
        <strong>×</strong> to remove it.
      </Typography>

      <Stack spacing={0.5} className="weapon-slot-list">
        {visibleSlots.map((slot) => (
          <WeaponSlotRow
            key={slot.slotIndex}
            slot={slot}
            weaponOptions={weaponOptions}
            onWeaponChange={(option) => handleChange(slot.slotIndex, option)}
            onClear={() => handleClear(slot.slotIndex)}
          />
        ))}
        {visibleSlots.length === 0 && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ py: 3, textAlign: "center" }}
          >
            No weapon slots match your filter.
          </Typography>
        )}
      </Stack>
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
  const isEmpty = slot.weaponIndex === EMPTY_INDEX;
  const visual = isEmpty ? undefined : getWeaponVisualByIndex(slot.weaponIndex);
  const selected = isEmpty
    ? null
    : (weaponOptions.find((o) => o.key === slot.weaponIndex) ?? null);

  return (
    <Box className={`weapon-slot-row${isEmpty ? " weapon-slot-empty" : ""}`}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Typography
          variant="caption"
          color="text.secondary"
          className="weapon-slot-number"
          title={`Inventory slot ${slot.slotIndex + 1}`}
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
                  <Box
                    className="resource-icon resource-icon-weapon resource-icon-compact"
                    sx={optVisual ? { "--resource-accent": optVisual.accent } : undefined}
                  >
                    {optVisual && <Box component="img" src={optVisual.src} alt="" />}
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
              label={`Slot ${slot.slotIndex + 1}`}
              placeholder={isEmpty ? "Empty — pick a weapon to add" : undefined}
              slotProps={{
                ...params.slotProps,
                input: {
                  ...params.slotProps.input,
                  startAdornment: (
                    <>
                      <InputAdornment position="start">
                        <Box
                          className="resource-icon resource-icon-weapon resource-icon-compact"
                          sx={visual ? { "--resource-accent": visual.accent } : undefined}
                        >
                          {visual && <Box component="img" src={visual.src} alt="" />}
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
          <Tooltip title="Remove from inventory">
            <IconButton size="small" onClick={onClear} aria-label="Remove weapon from slot">
              <ClearIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    </Box>
  );
}
