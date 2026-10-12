/**
 * Operations — presets, guarded resets (Queen's Blood / World Intel), save
 * import and diff, all first-class and deep-linkable. Guarded and reset
 * operations keep the exact-change preview before anything is written.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { Chip, DialogShell, GameButton, PillHeader, SubHeader } from "../components/ui";
import { type Preset, type PresetPreview, presets } from "../domain/rebirth/presets";
import { useHints } from "../input/hints";
import { DIFF_PARAM, IMPORT_PARAM } from "../layouts/EditorLayout";
import { localizeDashboardLabel, localizeRisk, localizeValue } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";

export default function OperationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { editor, notifyChange, createBackup } = useSave();
  const [confirmPreset, setConfirmPreset] = useState<Preset | null>(null);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.back", "Back") },
  ]);

  const confirmPreview = useMemo<PresetPreview | null>(() => {
    if (!confirmPreset?.preview) return null;
    try {
      return confirmPreset.preview(editor);
    } catch {
      return null;
    }
  }, [confirmPreset, editor]);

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
      toast.success(t("presets.applied", { label: localizePresetLabel(t, preset) }));
    } catch (error) {
      toast.error(t("presets.applyFailed", {
        defaultValue: "Could not apply {{label}}: {{message}}",
        label: localizePresetLabel(t, preset),
        message: error instanceof Error ? error.message : String(error),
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
      <div className="rb-page__head">
        <PillHeader>{t("sections.operations", "Operations")}</PillHeader>
        <Chip tone="warn">{t("operations.previewRequired", "Preview before apply")}</Chip>
        <div className="rb-page__head-actions">
          <GameButton size="sm" description={t("shell.backupOriginalDesc", "Write a timestamped backup copy of the original, unedited save file")} onClick={() => void createBackup()}>
            {t("shell.backup", "Backup")}
          </GameButton>
        </div>
      </div>

      <p className="rb-muted" style={{ margin: "0 0 16px", fontSize: 12.5 }}>
        {t("operations.intro", "Safe presets apply immediately. Guarded and reset operations show the exact byte-level changes before anything is written. Create a backup first.")}
      </p>

      {/* Transfer & compare */}
      <div className="rb-grid" style={{ marginBottom: 18 }}>
        <div className="rb-panel rb-panel--pad">
          <SubHeader>{t("operations.importTitle", "Import From Another Save")}</SubHeader>
          <p className="rb-muted" style={{ margin: "6px 0 10px", fontSize: 12.5 }}>
            {t("operations.importDesc", "Copy selected sections from a source save after reviewing the transfer.")}
          </p>
          <GameButton variant="primary" size="sm" onClick={() => navigate(`?${IMPORT_PARAM}=1`)}>
            ◇ {t("operations.openImport", "Open Import")}
          </GameButton>
        </div>
        <div className="rb-panel rb-panel--pad">
          <SubHeader>{t("operations.diffTitle", "Save Diff / Snapshot")}</SubHeader>
          <p className="rb-muted" style={{ margin: "6px 0 10px", fontSize: 12.5 }}>
            {t("operations.diffDesc", "Compare the current save against a snapshot before deciding what to keep.")}
          </p>
          <GameButton size="sm" onClick={() => navigate(`?${DIFF_PARAM}=1`)}>
            ◇ {t("operations.openDiff", "Open Save Diff")}
          </GameButton>
        </div>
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
      />

      {resetPresets.length > 0 && (
        <div
          className="rb-panel rb-panel--pad"
          style={{ margin: "-6px 0 16px", borderLeft: "3px solid var(--rb-warn)" }}
        >
          <p className="rb-muted" style={{ margin: 0, fontSize: 12 }}>
            ⚠ {t("presets.resetDisabledNote")}
          </p>
        </div>
      )}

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
              disabled={confirmPreview !== null && confirmPreview.changes.length === 0}
              onClick={() => confirmPreset && applyPreset(confirmPreset)}
            >
              {t("presets.applyAnyway")}
            </GameButton>
          </>
        )}
      >
        {confirmPreset && (
          <>
            <p style={{ margin: "0 0 4px", fontWeight: 700 }}>{localizePresetLabel(t, confirmPreset)}</p>
            <p className="rb-muted" style={{ margin: "0 0 10px", fontSize: 12.5 }}>{localizePresetDescription(t, confirmPreset)}</p>

            {confirmPreview && (
              confirmPreview.changes.length === 0 ? (
                <p className="rb-muted" style={{ fontSize: 12.5 }}>{t("presets.preview.noChanges")}</p>
              ) : (
                <>
                  <SubHeader>{t("presets.preview.title", { count: confirmPreview.changes.length })}</SubHeader>
                  <div className="rb-panel" style={{ maxHeight: 240, overflowY: "auto", padding: "6px 12px" }}>
                    {confirmPreview.changes.map((change, index) => (
                      <div key={`${change.label}-${index}`} style={{ display: "flex", gap: 10, alignItems: "baseline", padding: "3px 0", fontSize: 12 }}>
                        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={change.label}>
                          {change.i18nKey ? t(change.i18nKey, { defaultValue: change.label }) : change.label}
                        </span>
                        <span className="rb-faint" style={{ whiteSpace: "nowrap" }}>
                          {localizeValue(t, change.before)} → <span style={{ color: "var(--rb-cyan)" }}>{localizeValue(t, change.after)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                  {confirmPreview.alreadyApplied > 0 && (
                    <p className="rb-faint" style={{ fontSize: 11.5, margin: "6px 0 0" }}>
                      {t("presets.preview.alreadyApplied", { count: confirmPreview.alreadyApplied })}
                    </p>
                  )}
                </>
              )
            )}

            <p style={{ margin: "12px 0 0", fontSize: 12.5, color: "var(--rb-warn)" }}>
              ⚠ {confirmPreset.category === "reset" ? t("presets.resetNotice") : t("presets.guardedNotice")}
            </p>
          </>
        )}
      </DialogShell>
    </div>
  );
}

function PresetGroup({ title, description, tone, presets: groupPresets, onApply }: {
  title: string;
  description?: string;
  tone: "safe" | "guarded" | "reset";
  presets: Preset[];
  onApply: (preset: Preset) => void;
}) {
  const { t } = useTranslation();
  if (!groupPresets.length) return null;

  const accent = tone === "safe" ? "var(--rb-cyan)" : tone === "guarded" ? "var(--rb-warn)" : "var(--rb-red)";

  return (
    <div className="rb-panel" style={{ marginBottom: 16, borderLeft: `3px solid ${accent}` }}>
      <div style={{ padding: "12px 16px 4px" }}>
        <SubHeader>{title}</SubHeader>
        {description && <p className="rb-muted" style={{ margin: "4px 0 0", fontSize: 12 }}>{description}</p>}
      </div>
      <div style={{ padding: "6px 16px 14px", display: "grid", gap: 8 }}>
        {groupPresets.map((preset) => (
          <div
            key={preset.id}
            style={{
              display: "flex",
              gap: 14,
              alignItems: "center",
              flexWrap: "wrap",
              padding: "8px 10px",
              background: "rgba(8, 15, 30, 0.5)",
              border: "1px solid var(--rb-border-soft)",
            }}
          >
            <div style={{ flex: "1 1 320px", minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontWeight: 700, fontSize: 13.5 }}>{localizePresetLabel(t, preset)}</span>
                {preset.category === "reset" ? (
                  <Chip tone="red">{t("presets.resetChip")}</Chip>
                ) : preset.risk === "guarded" ? (
                  <Chip tone="warn">{localizeRisk(t, preset.risk)}</Chip>
                ) : null}
              </div>
              <span className="rb-muted" style={{ fontSize: 12 }}>{localizePresetDescription(t, preset)}</span>
            </div>
            <GameButton
              size="sm"
              sfx={preset.risk === "guarded" ? "modal_open" : null}
              variant={tone === "reset" ? "danger" : tone === "guarded" ? "warn" : "primary"}
              description={localizePresetDescription(t, preset)}
              onClick={() => onApply(preset)}
            >
              {t("common.apply")}
            </GameButton>
          </div>
        ))}
      </div>
    </div>
  );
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
