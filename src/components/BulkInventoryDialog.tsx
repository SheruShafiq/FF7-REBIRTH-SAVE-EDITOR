/**
 * Bulk Add dialog — deep-linkable via ?bulk=<category>. Verified inventory
 * writers; guarded categories stay clearly labeled and risky ones disabled.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import type { BulkAddCategory, BulkAddOptions, BulkAddResult } from "../core/model";
import { useSave } from "../providers/SaveProvider";
import { localizeBulkCategoryLabel } from "../i18nUtils";
import { playSfx } from "../sfx";
import "./dialogs.css";
import { DialogShell, GameButton, Icons, NumberRow, SectionTitle, SelectRow, ToggleRow } from "./ui";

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
    track("feature_used", { feature: "bulk_add" });
    notifyChange();
  }

  return (
    <DialogShell
      open={open}
      width={560}
      title={t("bulkInventory.title")}
      description={t("bulkInventory.intro", "Adds every safe entry in the selected category, optionally with duplicate copies. Use Add / Delete on the inventory pages when you only want one specific item, materia, or weapon.")}
      onClose={onClose}
      actions={(
        <>
          <GameButton sfx="cancel" onClick={onClose}>{t("common.close", "Close")}</GameButton>
          <GameButton variant="primary" icon={Icons.Plus} sfx={null} disabled={isBulkAddDisabled} onClick={handleBulkAdd}>
            {t("bulkInventory.addAll")}
          </GameButton>
        </>
      )}
    >
      <SectionTitle>{t("bulkInventory.options", { defaultValue: "Options" })}</SectionTitle>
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
        <div className="rb-callout-box rb-callout-box--info">
          <Icons.Info size={16} aria-hidden />
          <span>{t("bulkInventory.queensBloodInfo")}</span>
        </div>
      )}

      {options.category === "keyItems" && (
        <div className="rb-callout-box rb-callout-box--warning">
          <Icons.AlertTriangle size={16} aria-hidden />
          <span>{t("bulkInventory.keyItemsWarning")}</span>
        </div>
      )}

      {isTreasureTrove && (
        <div className="rb-callout-box rb-callout-box--danger">
          <Icons.AlertTriangle size={16} aria-hidden />
          <span>{currentCategory?.id === "treasureTrove" ? t("bulkInventory.treasureDisabledReason") : currentCategory?.disabledReason || t("bulkInventory.treasureBlocked")}</span>
        </div>
      )}

      {result && (
        <div className={`rb-callout-box rb-callout-box--${result.skippedNoSpace > 0 || result.skippedInvalid > 0 ? "warning" : "success"}`} role="status">
          {result.skippedNoSpace > 0 || result.skippedInvalid > 0
            ? <Icons.AlertTriangle size={16} aria-hidden />
            : <Icons.CircleCheck size={16} aria-hidden />}
          <span>
            {t("bulkInventory.result", {
              added: result.added,
              label: currentCategory ? localizeBulkCategoryLabel(t, currentCategory.id, currentCategory.label) : "",
              skippedExisting: result.skippedExisting,
              skippedNoSpace: result.skippedNoSpace,
              updated: result.updated,
            })}
          </span>
        </div>
      )}
    </DialogShell>
  );
}
