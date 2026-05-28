import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import KeyboardDoubleArrowUpIcon from "@mui/icons-material/KeyboardDoubleArrowUp";
import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";

import type { BulkAddCategory, BulkAddOptions, BulkAddResult } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { playSfx } from "../sfx";

interface BulkInventoryPanelProps {
  editor: RebirthSaveEditor;
  onBulkAdd: () => void;
  preferredCategory?: BulkAddCategory;
}

const defaultOptions: BulkAddOptions = {
  allowDuplicates: false,
  category: "weapons",
  copiesPerEntry: 1,
  materiaLevelMode: "max",
  materiaTargetLevel: 1,
};

export function BulkInventoryPanel({ editor, onBulkAdd, preferredCategory }: BulkInventoryPanelProps) {
  const [options, setOptions] = useState<BulkAddOptions>(() => ({
    ...defaultOptions,
    category: preferredCategory || defaultOptions.category,
  }));
  const [result, setResult] = useState<BulkAddResult | undefined>();
  const categories = editor.getBulkAddCategories();
  const currentCategory = categories.find((c) => c.id === options.category);
  const isMateria = options.category === "materia";
  const isQueensBlood = options.category === "queensBloodCards";
  const isTreasureTrove = options.category === "treasureTrove";
  const canPrioritize = currentCategory?.kind === "generic";

  function updateOptions(patch: Partial<BulkAddOptions>): void {
    setOptions((current) => ({
      ...current,
      ...patch,
    }));
  }

  function handleBulkAdd(): void {
    playSfx("bulk_add");
    const nextResult = editor.bulkAdd({
      ...options,
      copiesPerEntry: Math.max(1, Math.floor(options.copiesPerEntry || 1)),
      materiaTargetLevel: Math.max(1, Math.floor(options.materiaTargetLevel || 1)),
    });

    setResult(nextResult);
    onBulkAdd();
  }

  return (
    <Box className="bulk-panel">
      <Stack className="bulk-panel-row" direction={{ xs: "column", lg: "row" }} spacing={1.5} sx={{ alignItems: { xs: "stretch", lg: "center" } }}>
        <Box className="bulk-panel-copy">
          <Typography variant="subtitle2">Bulk Inventory</Typography>
        </Box>

        <TextField
          className="bulk-category-field"
          select
          size="small"
          label="Category"
          value={options.category}
          onChange={(event) => { playSfx("select"); updateOptions({ category: event.target.value as BulkAddCategory }); }}
          sx={{ minWidth: 210 }}
        >
          {categories.map((category) => (
            <MenuItem key={category.id} value={category.id}>
              {category.label}
            </MenuItem>
          ))}
        </TextField>

        <FormControlLabel
          control={
            <Switch
              checked={options.allowDuplicates}
              onChange={(event) => { playSfx(event.target.checked ? "toggle_on" : "toggle_off"); updateOptions({ allowDuplicates: event.target.checked }); }}
            />
          }
          label="Allow duplicates"
        />

        <TextField
          className="bulk-copies-field"
          size="small"
          type="number"
          label="Copies"
          value={options.copiesPerEntry}
          disabled={!options.allowDuplicates}
          onChange={(event) => { playSfx(Number(event.target.value) >= options.copiesPerEntry ? "value_up" : "value_down"); updateOptions({ copiesPerEntry: Number(event.target.value) }); }}
          slotProps={{
            htmlInput: {
              min: 1,
              max: 99,
            },
          }}
          sx={{ width: 112 }}
        />

        {isMateria && (
          <>
            <TextField
              className="bulk-materia-mode-field"
              select
              size="small"
              label="Materia level"
              value={options.materiaLevelMode}
              onChange={(event) => { playSfx("select"); updateOptions({ materiaLevelMode: event.target.value as BulkAddOptions["materiaLevelMode"] }); }}
              sx={{ minWidth: 150 }}
            >
              <MenuItem value="max">Max level/AP</MenuItem>
              <MenuItem value="specific">Specific level</MenuItem>
            </TextField>
            <TextField
              className="bulk-materia-level-field"
              size="small"
              type="number"
              label="Level"
              value={options.materiaTargetLevel}
              disabled={options.materiaLevelMode !== "specific"}
              onChange={(event) => { playSfx(Number(event.target.value) >= options.materiaTargetLevel ? "value_up" : "value_down"); updateOptions({ materiaTargetLevel: Number(event.target.value) }); }}
              slotProps={{
                htmlInput: {
                  min: 1,
                  max: 5,
                },
              }}
              sx={{ width: 110 }}
            />
          </>
        )}

        <Button startIcon={<AutoAwesomeIcon />} variant="contained" onClick={handleBulkAdd}>
          Add All
        </Button>

        {canPrioritize && (
          <Button
            startIcon={<KeyboardDoubleArrowUpIcon />}
            variant="outlined"
            onClick={() => {
              playSfx("bulk_add");
              editor.prioritizeCategory(options.category);
              onBulkAdd();
            }}
          >
            Prioritize in Battle
          </Button>
        )}
      </Stack>

      {isQueensBlood && (
        <Alert severity="info" className="bulk-result">
          Queen&apos;s Blood cards are tied to defeating NPC opponents. All NPC defeat records will be automatically synced when cards are added.
        </Alert>
      )}

      {isTreasureTrove && (
        <Alert severity="warning" className="bulk-result">
          Treasure Trove trophies are awarded for completing Chadley&apos;s challenges. Adding them without completing the related content may cause instability.
        </Alert>
      )}

      {result && (
        <Alert severity={result.skippedNoSpace > 0 || result.skippedInvalid > 0 ? "warning" : "success"} className="bulk-result">
          {result.messages[0]}
        </Alert>
      )}
    </Box>
  );
}
