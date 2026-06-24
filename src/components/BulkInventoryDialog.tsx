/**
 * Bulk Add dialog — deep-linkable via ?bulk=<category>. Verified inventory
 * writers; guarded categories stay clearly labeled and risky ones disabled.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { BulkAddCategory, BulkAddOptions, BulkAddResult } from "../core/model";
import { useSave } from "../providers/SaveProvider";
import { localizeBulkCategoryLabel } from "../i18nUtils";
import { playSfx } from "../sfx";
import { DialogShell, GameButton, NumberRow, SelectRow, ToggleRow } from "./ui";

interface BulkInventoryDialogProps {
  open: boolean;
  category?: BulkAddCategory;
  onClose: () => void;
}

const defaultOptions: BulkAddOptions = {
  allowDuplicates: false,
  category: "weapons",
  copiesPerEntry: 1,
  materiaLevelMode: "max",
  materiaTargetLevel: 1,
};

export function BulkInventoryDialog({ open, category, onClose }: BulkInventoryDialogProps) {
  const { t } = useTranslation();
  const { editor, notifyChange } = useSave();
  const [options, setOptions] = useState<BulkAddOptions>(() => ({
    ...defaultOptions,
    category: category || defaultOptions.category,
  }));
  const [result, setResult] = useState<BulkAddResult | undefined>();

  const categories = editor.getBulkAddCategories();
  const currentCategory = categories.find((c) => c.id === options.category);
  const isMateria = options.category === "materia";
  const isQueensBlood = options.category === "queensBloodCards";
  const isTreasureTrove = options.category === "treasureTrove";
  const isBulkAddDisabled = Boolean(currentCategory?.disabledReason);

  function updateOptions(patch: Partial<BulkAddOptions>): void {
    setOptions((current) => ({ ...current, ...patch }));
  }

  function handleBulkAdd(): void {
    playSfx("bulk_add");
    const nextResult = editor.bulkAdd({
      ...options,
      copiesPerEntry: Math.max(1, Math.floor(options.copiesPerEntry || 1)),
      materiaTargetLevel: Math.max(1, Math.floor(options.materiaTargetLevel || 1)),
    });
    setResult(nextResult);
    notifyChange();
  }

  return (
    <DialogShell
      open={open}
      width={560}
      title={t("bulkInventory.title")}
      onClose={onClose}
      actions={(
        <>
          <GameButton sfx="cancel" onClick={onClose}>{t("common.close", "Close")}</GameButton>
          <GameButton variant="primary" sfx={null} disabled={isBulkAddDisabled} onClick={handleBulkAdd}>
            ◇ {t("bulkInventory.addAll")}
          </GameButton>
        </>
      )}
    >
      <p className="rb-muted" style={{ margin: "0 0 12px", fontSize: 12.5 }}>
        {t("bulkInventory.intro", "Adds every safe entry in the selected category, optionally with duplicate copies. Use Add / Delete on the inventory pages when you only want one specific item, materia, or weapon.")}
      </p>

      <div className="rb-rows">
        <SelectRow
          label={t("bulkInventory.category")}
          value={options.category}
          options={categories.map((entry) => ({
            value: entry.id,
            label: localizeBulkCategoryLabel(t, entry.id, entry.label),
          }))}
          description={currentCategory?.disabledReason}
          onChange={(value) => updateOptions({ category: value })}
        />
        <ToggleRow
          label={t("bulkInventory.allowDuplicates")}
          checked={options.allowDuplicates}
          description={t("bulkInventory.allowDuplicatesDesc", "Add extra copies of entries you already own.")}
          onChange={(checked) => updateOptions({ allowDuplicates: checked })}
        />
        <NumberRow
          label={t("bulkInventory.copies")}
          value={options.copiesPerEntry}
          min={1}
          max={99}
          disabled={!options.allowDuplicates}
          onCommit={(value) => updateOptions({ copiesPerEntry: value })}
        />
        {isMateria && (
          <>
            <SelectRow
              label={t("bulkInventory.materiaLevel")}
              value={options.materiaLevelMode}
              options={[
                { value: "max" as const, label: t("bulkInventory.maxLevelAp") },
                { value: "specific" as const, label: t("bulkInventory.specificLevel") },
              ]}
              onChange={(value) => updateOptions({ materiaLevelMode: value })}
            />
            <NumberRow
              label={t("bulkInventory.level")}
              value={options.materiaTargetLevel}
              min={1}
              max={5}
              disabled={options.materiaLevelMode !== "specific"}
              onCommit={(value) => updateOptions({ materiaTargetLevel: value })}
            />
          </>
        )}
      </div>

      {isQueensBlood && (
        <p style={{ margin: "12px 0 0", fontSize: 12.5, color: "var(--rb-cyan)" }}>
          {t("bulkInventory.queensBloodInfo")}
        </p>
      )}

      {isTreasureTrove && (
        <p style={{ margin: "12px 0 0", fontSize: 12.5, color: "var(--rb-red)" }}>
          ⚠ {currentCategory?.id === "treasureTrove" ? t("bulkInventory.treasureDisabledReason") : currentCategory?.disabledReason || t("bulkInventory.treasureBlocked")}
        </p>
      )}

      {result && (
        <p style={{ margin: "12px 0 0", fontSize: 12.5, color: result.skippedNoSpace > 0 || result.skippedInvalid > 0 ? "var(--rb-warn)" : "var(--rb-green)" }}>
          {t("bulkInventory.result", {
            added: result.added,
            label: currentCategory ? localizeBulkCategoryLabel(t, currentCategory.id, currentCategory.label) : "",
            skippedExisting: result.skippedExisting,
            skippedNoSpace: result.skippedNoSpace,
            updated: result.updated,
          })}
        </p>
      )}
    </DialogShell>
  );
}
