/**
 * Bulk Add dialog — deep-linkable via ?bulk=<category>. Always shows what the
 * button would add before anything is written. Risky categories are disabled.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import type { BulkAddCategory, BulkAddOptions, BulkAddResult } from "../core/model";
import { dryRun } from "../domain/rebirth/dryRun";
import { ITEM_SLOTS, MATERIA_SLOTS, WEAPON_SLOTS } from "../domain/rebirth/saveLayout";
import { localizeDomainError } from "../domainErrors";
import { useSave } from "../providers/SaveProvider";
import { localizeBulkCategoryLabel } from "../i18nUtils";
import { useToast } from "../providers/toastContext";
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
  const { editor, notifyChange, revision } = useSave();
  const toast = useToast();
  const [options, setOptions] = useState<BulkAddOptions>(() => ({
    ...defaultOptions,
    category: category || defaultOptions.category,
  }));
  const [done, setDone] = useState<{ category: BulkAddCategory; result: BulkAddResult } | undefined>();

  const categories = editor.getBulkAddCategories();
  const currentCategory = categories.find((c) => c.id === options.category);
  const isMateria = options.category === "materia";
  const isQueensBlood = options.category === "queensBloodCards";
  const isTreasureTrove = options.category === "treasureTrove";
  const isBulkAddDisabled = Boolean(currentCategory?.disabledReason);

  const preview = useMemo(() => {
    void revision; // the preview depends on what the save holds now
    if (isBulkAddDisabled) return undefined;
    try {
      return dryRun(editor, () => {
        const result = editor.bulkAdd(options);
        const { items, materia, weapons } = editor.getInventorySnapshot();
        const [used, total] = options.category === "weapons"
          ? [weapons.length, WEAPON_SLOTS]
          : options.category === "materia" ? [materia.length, MATERIA_SLOTS] : [items.length, ITEM_SLOTS];
        return { result, free: total - used, total };
      });
    } catch (error) {
      return { error: localizeDomainError(error, t) };
    }
  }, [editor, isBulkAddDisabled, options, revision, t]);
  const previewResult = preview && "result" in preview ? preview : undefined;
  const nothingToDo = !previewResult || previewResult.result.added + previewResult.result.updated === 0;

  function updateOptions(patch: Partial<BulkAddOptions>): void {
    setOptions((current) => ({ ...current, ...patch }));
    setDone(undefined);
  }

  function categoryLabel(id: BulkAddCategory): string {
    return localizeBulkCategoryLabel(t, id, categories.find((entry) => entry.id === id)?.label ?? "");
  }

  function handleBulkAdd(): void {
    playSfx("bulk_add");
    try {
      setDone({ category: options.category, result: editor.bulkAdd(options) });
      track("feature_used", { feature: "bulk_add" });
    } catch (error) {
      toast.error(localizeDomainError(error, t));
    }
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
          <GameButton variant="primary" icon={Icons.Plus} sfx={null} disabled={nothingToDo} onClick={handleBulkAdd}>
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
            label: categoryLabel(entry.id),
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

      {previewResult && !done && (
        <div className={`rb-callout-box rb-callout-box--${previewResult.result.skippedNoSpace > 0 ? "warning" : "info"}`} role="status">
          {previewResult.result.skippedNoSpace > 0 ? <Icons.AlertTriangle size={16} aria-hidden /> : <Icons.Info size={16} aria-hidden />}
          <span>
            {[
              !nothingToDo && t("bulkInventory.preview", {
                added: previewResult.result.added,
                updated: previewResult.result.updated,
                skippedExisting: previewResult.result.skippedExisting,
                free: previewResult.free,
                total: previewResult.total,
              }),
              previewResult.result.skippedNoSpace > 0 && t("bulkInventory.previewNoSpace", { count: previewResult.result.skippedNoSpace }),
              nothingToDo && previewResult.result.skippedNoSpace === 0 && t("bulkInventory.previewNothing"),
            ].filter(Boolean).join(" ")}
          </span>
        </div>
      )}

      {preview && "error" in preview && (
        <div className="rb-callout-box rb-callout-box--danger" role="alert">
          <Icons.AlertTriangle size={16} aria-hidden />
          <span>{preview.error}</span>
        </div>
      )}

      {done && (
        <div className={`rb-callout-box rb-callout-box--${done.result.skippedNoSpace > 0 || done.result.skippedInvalid > 0 ? "warning" : "success"}`} role="status">
          {done.result.skippedNoSpace > 0 || done.result.skippedInvalid > 0
            ? <Icons.AlertTriangle size={16} aria-hidden />
            : <Icons.CircleCheck size={16} aria-hidden />}
          <span>
            {t("bulkInventory.result", {
              added: done.result.added,
              label: categoryLabel(done.category),
              skippedExisting: done.result.skippedExisting,
              skippedNoSpace: done.result.skippedNoSpace,
              updated: done.result.updated,
            })}
          </span>
        </div>
      )}
    </DialogShell>
  );
}
