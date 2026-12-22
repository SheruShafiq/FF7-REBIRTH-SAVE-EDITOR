/**
 * Operations — presets, guarded resets (Queen's Blood / World Intel), save
 * import and diff, all first-class and deep-linkable. Guarded and reset
 * operations keep the exact-change preview before anything is written.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { track } from "../analytics";
import { Badge, DialogShell, GameButton, Icons, PageHeader, Panel, SectionTitle } from "../components/ui";
import { dryRun } from "../domain/rebirth/dryRun";
import { type Preset, type PresetPreview, presets } from "../domain/rebirth/presets";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { localizeDomainError } from "../domainErrors";
import { useHints } from "../input/hints";
import { DIFF_PARAM, IMPORT_PARAM } from "../layouts/EditorLayout";
import { localizeDashboardLabel, localizeRisk, localizeValue } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";
import "./pages-b.css";

export default function OperationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { editor, notifyChange, createBackup } = useSave();
  const [confirmPreset, setConfirmPreset] = useState<Preset | null>(null);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.overview", "Overview") },
  ]);

  const { preview: confirmPreview, error: previewError } = useMemo((): { preview?: PresetPreview; error?: string } => {
    if (!confirmPreset) return {};
    try {
      return { preview: confirmPreset.preview?.(editor) ?? previewByDryRun(editor, confirmPreset) };
    } catch (error) {
      return { error: localizeDomainError(error, t) };
    }
  }, [confirmPreset, editor, t]);

  function handleApplyRequest(preset: Preset): void {
    if (preset.risk === "guarded") {
      setConfirmPreset(preset);
    } else {
      applyPreset(preset);
    }
  }

  function applyPreset(preset: Preset): void {
    playSfx("confirm");
    try {
      preset.apply(editor);
      track("feature_used", { feature: "preset_apply" });
      toast.success(t("presets.applied", { label: localizePresetLabel(t, preset) }));
    } catch (error) {
      toast.error(t("presets.applyFailed", {
        defaultValue: "Could not apply {{label}}: {{message}}",
        label: localizePresetLabel(t, preset),
        message: localizeDomainError(error, t),
      }));
    } finally {
      // A preset may have written some bytes before throwing.
      notifyChange();
      setConfirmPreset(null);
    }
  }

  const safePresets = presets.filter((p) => p.risk === "safe" && p.category !== "reset");
  const guardedPresets = presets.filter((p) => p.risk === "guarded" && p.category !== "reset");
  const resetPresets = presets.filter((p) => p.category === "reset");

  return (
    <div className="rb-page">
      <PageHeader
        title={t("sections.operations", "Operations")}
        badges={<Badge tone="warning" icon={Icons.ShieldAlert}>{t("operations.previewRequired", "Preview before apply")}</Badge>}
        description={t("operations.intro", "Safe presets apply immediately. Guarded and reset operations show the exact byte-level changes before anything is written. Create a backup first.")}
      />

      {/* Transfer, compare & backup */}
      <div className="rb-grid pb-tools">
        <Panel title={t("operations.importTitle", "Import From Another Save")} className="pb-tool">
          <p className="rb-note">{t("operations.importDesc", "Copy selected sections from a source save after reviewing the transfer.")}</p>
          <GameButton variant="primary" size="sm" icon={Icons.Download} onClick={() => navigate(`?${IMPORT_PARAM}=1`)}>
            {t("operations.openImport", "Open Import")}
          </GameButton>
        </Panel>
        <Panel title={t("operations.diffTitle", "Save Diff / Snapshot")} className="pb-tool">
          <p className="rb-note">{t("operations.diffDesc", "Compare the current save against a snapshot before deciding what to keep.")}</p>
          <GameButton size="sm" icon={Icons.ArrowLeftRight} onClick={() => navigate(`?${DIFF_PARAM}=1`)}>
            {t("operations.openDiff", "Open Save Diff")}
          </GameButton>
        </Panel>
        <Panel title={t("operations.backupTitle", "Backup")} className="pb-tool">
          <p className="rb-note">{t("shell.backupOriginalDesc", "Write a timestamped backup copy of the original, unedited save file")}</p>
          <GameButton size="sm" icon={Icons.Archive} description={t("shell.backupOriginalDesc", "Write a timestamped backup copy of the original, unedited save file")} onClick={() => void createBackup()}>
            {t("operations.createBackup", "Create Backup")}
          </GameButton>
        </Panel>
      </div>

      <PresetGroup
        title={t("presets.safePresets")}
        tone="safe"
        presets={safePresets}
        onApply={handleApplyRequest}
      />
      <PresetGroup
        title={t("presets.guardedPresets")}
        description={t("presets.guardedPresetsDescription")}
        tone="guarded"
        presets={guardedPresets}
        onApply={handleApplyRequest}
      />
      <PresetGroup
        title={t("presets.resetOperations")}
        description={t("presets.resetOperationsDescription")}
        tone="reset"
        presets={resetPresets}
        onApply={handleApplyRequest}
        note={t("presets.resetDisabledNote")}
      />

      {/* Guarded/reset confirmation with exact-change preview */}
      <DialogShell
        open={!!confirmPreset}
        width={560}
        title={confirmPreset?.category === "reset" ? t("presets.applyResetTitle") : t("presets.applyGuardedTitle")}
        onClose={() => setConfirmPreset(null)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => setConfirmPreset(null)}>{t("common.cancel")}</GameButton>
            <GameButton
              variant={confirmPreset?.category === "reset" ? "danger" : "warn"}
              sfx={null}
              disabled={!confirmPreview?.changes.length}
              onClick={() => confirmPreset && applyPreset(confirmPreset)}
            >
              {t("presets.applyAnyway")}
            </GameButton>
          </>
        )}
      >
        {confirmPreset && (
          <>
            <div>
              <p className="pb-dialog-title">{localizePresetLabel(t, confirmPreset)}</p>
              <p className="rb-note">{localizePresetDescription(t, confirmPreset)}</p>
            </div>

            {previewError && (
              <div className="rb-callout-box rb-callout-box--danger" role="alert">
                <Icons.AlertTriangle size={16} aria-hidden />
                <span>{t("presets.preview.failed", { message: previewError })}</span>
              </div>
            )}

            {confirmPreview && (
              confirmPreview.changes.length === 0 ? (
                <p className="rb-note">{t("presets.preview.noChanges")}</p>
              ) : (
                <div>
                  <SectionTitle>{t("presets.preview.title", { count: confirmPreview.changes.length })}</SectionTitle>
                  <div className="pb-changes" tabIndex={0} data-nav="" role="region" aria-label={t("presets.preview.title", { count: confirmPreview.changes.length })}>
                    {confirmPreview.changes.map((change, index) => (
                      <div key={`${change.label}-${index}`} className="pb-change">
                        <span className="pb-change__label" title={change.label}>
                          {change.i18nKey ? t(change.i18nKey, { defaultValue: change.label }) : change.label}
                        </span>
                        <span className="pb-change__values">
                          {localizeValue(t, change.before)} → <span className="rb-value-text">{localizeValue(t, change.after)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                  {confirmPreview.alreadyApplied > 0 && (
                    <p className="rb-note rb-faint">
                      {t("presets.preview.alreadyApplied", { count: confirmPreview.alreadyApplied })}
                    </p>
                  )}
                </div>
              )
            )}

            <div className="rb-callout-box rb-callout-box--warning">
              <Icons.AlertTriangle size={16} aria-hidden />
              <span>{confirmPreset.category === "reset" ? t("presets.resetNotice") : t("presets.guardedNotice")}</span>
            </div>
          </>
        )}
      </DialogShell>
    </div>
  );
}

function PresetGroup({ title, description, tone, presets: groupPresets, onApply, note }: {
  title: string;
  description?: string;
  tone: "safe" | "guarded" | "reset";
  presets: Preset[];
  onApply: (preset: Preset) => void;
  note?: string;
}) {
  const { t } = useTranslation();
  if (!groupPresets.length) return null;

  return (
    <Panel
      flush
      className="pb-flush"
      title={title}
      tone={tone === "guarded" ? "warning" : tone === "reset" ? "danger" : "default"}
      aside={<Badge tone={tone === "guarded" ? "warning" : tone === "reset" ? "danger" : "neutral"}>{groupPresets.length}</Badge>}
    >
      {description && <p className="rb-note pb-group-note">{description}</p>}
      {groupPresets.map((preset) => (
        <div key={preset.id} className="pb-preset">
          <div className="pb-preset__text">
            <span className="pb-preset__title">
              {localizePresetLabel(t, preset)}
              {preset.category === "reset" ? (
                <Badge tone="danger">{t("presets.resetChip")}</Badge>
              ) : preset.risk === "guarded" ? (
                <Badge tone="warning">{localizeRisk(t, preset.risk)}</Badge>
              ) : null}
            </span>
            <span className="rb-note">{localizePresetDescription(t, preset)}</span>
          </div>
          <GameButton
            size="sm"
            icon={tone === "reset" ? Icons.RotateCcw : tone === "guarded" ? Icons.ShieldAlert : Icons.Check}
            sfx={preset.risk === "guarded" ? "modal_open" : null}
            variant={tone === "reset" ? "danger" : tone === "guarded" ? "warn" : "default"}
            description={localizePresetDescription(t, preset)}
            aria-label={t("presets.applyNamed", { label: localizePresetLabel(t, preset) })}
            onClick={() => onApply(preset)}
          >
            {t("common.apply")}
          </GameButton>
        </div>
      ))}
      {note && (
        <div className="pb-group-foot">
          <div className="rb-callout-box rb-callout-box--warning">
            <Icons.AlertTriangle size={16} aria-hidden />
            <span>{note}</span>
          </div>
        </div>
      )}
    </Panel>
  );
}

/** For presets without a list of their own: apply on the open save, compare, and put everything back. */
function previewByDryRun(editor: RebirthSaveEditor, preset: Preset): PresetPreview {
  const changes = dryRun(editor, () => {
    const before = editor.snapshot();
    preset.apply(editor);
    return editor.diffAgainstBuffer(before);
  }).flatMap((section) => section.changes);
  return {
    alreadyApplied: 0,
    changes: changes.map((change) => ({ label: change.label, before: change.oldValue, after: change.newValue })),
  };
}

type TFn = ReturnType<typeof useTranslation>["t"];

function localizePresetLabel(t: TFn, preset: Preset): string {
  const dynamic = dynamicWorldIntelPreset(preset.id);
  if (dynamic) {
    return t(`presets.dynamic.${dynamic.key}.label`, {
      defaultValue: preset.label,
      region: localizeDashboardLabel(t, dynamic.region),
    });
  }
  return t(`presets.items.${preset.id}.label`, { defaultValue: preset.label });
}

function localizePresetDescription(t: TFn, preset: Preset): string {
  const dynamic = dynamicWorldIntelPreset(preset.id);
  if (dynamic) {
    return t(`presets.dynamic.${dynamic.key}.description`, {
      defaultValue: preset.description,
      region: localizeDashboardLabel(t, dynamic.region),
    });
  }
  return t(`presets.items.${preset.id}.description`, { defaultValue: preset.description });
}

function dynamicWorldIntelPreset(id: string): { key: string; region: string } | undefined {
  const prefixes: Record<string, string> = {
    "world-intel-completed-": "worldIntelCompleted",
    "world-intel-excavation-reset-": "worldIntelExcavationReset",
    "world-intel-reset-": "worldIntelReset",
  };

  const regions: Record<string, string> = {
    "cosmo-canyon": "Cosmo Canyon",
    corel: "Corel",
    "gilgamesh-island": "Gilgamesh Island",
    gongaga: "Gongaga",
    grasslands: "Grasslands",
    junon: "Junon",
    "meridian-ocean": "Meridian Ocean",
    nibel: "Nibel",
  };

  for (const [prefix, key] of Object.entries(prefixes)) {
    if (id.startsWith(prefix)) {
      const region = regions[id.slice(prefix.length)];
      return region ? { key, region } : undefined;
    }
  }

  return undefined;
}
