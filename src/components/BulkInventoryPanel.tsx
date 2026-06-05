import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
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
import { useTranslation } from "react-i18next";

import type { BulkAddCategory, BulkAddOptions, BulkAddResult } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { localizeBulkCategoryLabel } from "../i18nUtils";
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
  const { t } = useTranslation();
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
  const isBulkAddDisabled = Boolean(currentCategory?.disabledReason);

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
    <Box>
      <Stack direction={{ xs: "column", lg: "row" }} spacing={1.5} sx={{ alignItems: { xs: "stretch", lg: "center" } }}>
        <Box>
          <Typography variant="subtitle2">{t("bulkInventory.title")}</Typography>
        </Box>

        <TextField
          select
          size="small"
          label={t("bulkInventory.category")}
          value={options.category}
          onChange={(event) => { playSfx("select"); updateOptions({ category: event.target.value as BulkAddCategory }); }}
          sx={{ minWidth: 210 }}
        >
          {categories.map((category) => (
            <MenuItem key={category.id} value={category.id}>
              {localizeBulkCategoryLabel(t, category.id, category.label)}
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
          label={t("bulkInventory.allowDuplicates")}
        />

        <TextField
          size="small"
          type="number"
          label={t("bulkInventory.copies")}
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
              select
              size="small"
              label={t("bulkInventory.materiaLevel")}
              value={options.materiaLevelMode}
              onChange={(event) => { playSfx("select"); updateOptions({ materiaLevelMode: event.target.value as BulkAddOptions["materiaLevelMode"] }); }}
              sx={{ minWidth: 150 }}
            >
              <MenuItem value="max">{t("bulkInventory.maxLevelAp")}</MenuItem>
              <MenuItem value="specific">{t("bulkInventory.specificLevel")}</MenuItem>
            </TextField>
            <TextField
              size="small"
              type="number"
              label={t("bulkInventory.level")}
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

        <Button startIcon={<AutoAwesomeIcon />} variant="contained" onClick={handleBulkAdd} disabled={isBulkAddDisabled}>
          {t("bulkInventory.addAll")}
        </Button>

      </Stack>

      {isQueensBlood && (
        <Alert severity="info">
          {t("bulkInventory.queensBloodInfo")}
        </Alert>
      )}

      {isTreasureTrove && (
        <Alert severity="error">
          {currentCategory?.id === "treasureTrove" ? t("bulkInventory.treasureDisabledReason") : currentCategory?.disabledReason || t("bulkInventory.treasureBlocked")}
        </Alert>
      )}

      {result && (
        <Alert severity={result.skippedNoSpace > 0 || result.skippedInvalid > 0 ? "warning" : "success"}>
          {formatBulkResult(t, result, currentCategory ? localizeBulkCategoryLabel(t, currentCategory.id, currentCategory.label) : "")}
        </Alert>
      )}
    </Box>
  );
}

function formatBulkResult(t: ReturnType<typeof useTranslation>["t"], result: BulkAddResult, label: string): string {
  return t("bulkInventory.result", {
    added: result.added,
    label,
    skippedExisting: result.skippedExisting,
    skippedNoSpace: result.skippedNoSpace,
    updated: result.updated,
  });
}
