import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { type Preset, type PresetPreview, presets } from "../domain/rebirth/presets";
import { localizeDashboardLabel, localizeRisk, localizeValue } from "../i18nUtils";
import { playSfx } from "../sfx";

interface PresetsPanelProps {
  editor: RebirthSaveEditor;
  onChange: () => void;
  onClose?: () => void;
  onOpenDiff?: () => void;
  onOpenImport?: () => void;
  open?: boolean;
  mode?: "dialog" | "page";
}

function PresetRow({
  preset,
  onApply,
}: {
  preset: Preset;
  onApply: (preset: Preset) => void;
}) {
  const { t } = useTranslation();
  const isReset = preset.category === "reset";

  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      spacing={1.5}
      sx={{ py: 1.5, alignItems: { sm: "flex-start" } }}
    >
      <Box sx={{ flex: 1 }}>
        <Stack direction="row" spacing={0.75} sx={{ mb: 0.25, alignItems: "center" }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {localizePresetLabel(t, preset)}
          </Typography>
          {isReset ? (
            <Chip
              size="small"
              icon={<RestartAltIcon />}
              label={t("presets.resetChip")}
              color="error"
              variant="outlined"
            />
          ) : preset.risk === "guarded" && (
            <Chip
              size="small"
              icon={<WarningAmberIcon />}
              label={localizeRisk(t, preset.risk)}
              color="warning"
              variant="outlined"
            />
          )}
        </Stack>
        <Typography variant="caption" color="text.secondary">
          {localizePresetDescription(t, preset)}
        </Typography>
      </Box>
      <Button
        variant={preset.risk === "guarded" ? "outlined" : "contained"}
        color={isReset ? "error" : preset.risk === "guarded" ? "warning" : "primary"}
        size="small"
        onClick={() => onApply(preset)}
        startIcon={isReset ? <RestartAltIcon /> : <AutoFixHighIcon />}
        sx={{ whiteSpace: "nowrap" }}
      >
        {t("common.apply")}
      </Button>
    </Stack>
  );
}

function PresetPreviewList({ preview }: { preview: PresetPreview }) {
  const { t } = useTranslation();

  if (preview.changes.length === 0) {
    return (
      <Alert severity="info" sx={{ mt: 2 }}>
        {t("presets.preview.noChanges")}
      </Alert>
    );
  }

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="overline" sx={{ fontSize: 10, letterSpacing: "0.1em", color: "text.secondary" }}>
        {t("presets.preview.title", { count: preview.changes.length })}
      </Typography>
      <Box
        sx={{
          mt: 0.5,
          maxHeight: 220,
          overflowY: "auto",
          border: "1px solid rgba(165, 231, 255, 0.18)",
          background: "rgba(0, 8, 24, 0.35)",
          px: 1.5,
          py: 0.75,
        }}
      >
        {preview.changes.map((change, index) => (
          <Stack
            key={`${change.label}-${index}`}
            direction="row"
            spacing={1}
            sx={{ py: 0.4, alignItems: "center", justifyContent: "space-between" }}
          >
            <Typography variant="caption" sx={{ flex: 1, minWidth: 0 }} noWrap title={change.label}>
              {change.i18nKey ? t(change.i18nKey, { defaultValue: change.label }) : change.label}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
              {localizeValue(t, change.before)} → {localizeValue(t, change.after)}
            </Typography>
          </Stack>
        ))}
      </Box>
      {preview.alreadyApplied > 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
          {t("presets.preview.alreadyApplied", { count: preview.alreadyApplied })}
        </Typography>
      )}
    </Box>
  );
}

export function PresetsPanel({ editor, mode = "dialog", onChange, onClose, onOpenDiff, onOpenImport, open = false }: PresetsPanelProps) {
  const { t } = useTranslation();
  const [confirmPreset, setConfirmPreset] = useState<Preset | null>(null);
  const [lastApplied, setLastApplied] = useState<string | null>(null);

  const confirmPreview = useMemo<PresetPreview | null>(() => {
    if (!confirmPreset?.preview) {
      return null;
    }

    try {
      return confirmPreset.preview(editor);
    } catch {
      return null;
    }
  }, [confirmPreset, editor]);

  function handleApplyRequest(preset: Preset): void {
    if (preset.risk === "guarded") {
      playSfx("modal_open");
      setConfirmPreset(preset);
    } else {
      applyPreset(preset);
    }
  }

  function applyPreset(preset: Preset): void {
    playSfx("confirm");
    preset.apply(editor);
    onChange();
    setLastApplied(localizePresetLabel(t, preset));
    setConfirmPreset(null);
  }

  return (
    <>
      {/* Confirmation dialog for guarded presets and reset operations */}
      <Dialog open={!!confirmPreset} onClose={() => setConfirmPreset(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            {confirmPreset?.category === "reset" ? (
              <RestartAltIcon color="error" />
            ) : (
              <WarningAmberIcon color="warning" />
            )}
            <Typography variant="h6">
              {confirmPreset?.category === "reset" ? t("presets.applyResetTitle") : t("presets.applyGuardedTitle")}
            </Typography>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>{confirmPreset ? localizePresetLabel(t, confirmPreset) : ""}</strong>
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {confirmPreset ? localizePresetDescription(t, confirmPreset) : ""}
          </Typography>
          {confirmPreview && <PresetPreviewList preview={confirmPreview} />}
          <Alert severity="warning" sx={{ mt: 2 }}>
            {confirmPreset?.category === "reset" ? t("presets.resetNotice") : t("presets.guardedNotice")}
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { playSfx("cancel"); setConfirmPreset(null); }}>{t("common.cancel")}</Button>
          <Button
            variant="contained"
            color={confirmPreset?.category === "reset" ? "error" : "warning"}
            disabled={confirmPreview !== null && confirmPreview.changes.length === 0}
            onClick={() => confirmPreset && applyPreset(confirmPreset)}
          >
            {t("presets.applyAnyway")}
          </Button>
        </DialogActions>
      </Dialog>

      {mode === "page" && (
        <Stack spacing={2}>
          {lastApplied && (
            <Alert severity="success" onClose={() => setLastApplied(null)}>
              {t("presets.applied", { label: lastApplied })}
            </Alert>
          )}

          <Alert severity="info">
            Operations are first-class tools now. Safe presets apply immediately; guarded and reset operations still require preview before apply.
          </Alert>

          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
            }}
          >
            <Card>
              <CardHeader
                avatar={<UploadFileIcon color="primary" />}
                title="Import From Another Save"
                subheader="Copy selected sections from a source save after reviewing the transfer."
                slotProps={{ subheader: { sx: { color: "text.secondary" } } }}
              />
              <CardContent>
                <Button startIcon={<UploadFileIcon />} variant="contained" onClick={onOpenImport}>
                  Open Import
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader
                avatar={<CompareArrowsIcon color="primary" />}
                title="Save Diff / Snapshot"
                subheader="Compare the current save against a snapshot before deciding what to keep."
                slotProps={{ subheader: { sx: { color: "text.secondary" } } }}
              />
              <CardContent>
                <Button startIcon={<CompareArrowsIcon />} variant="outlined" onClick={onOpenDiff}>
                  Open Save Diff
                </Button>
              </CardContent>
            </Card>
          </Box>

          <PresetGroup
            accent="rgba(130, 244, 255, 0.65)"
            title={t("presets.safePresets")}
            presets={presets.filter((p) => p.risk === "safe" && p.category !== "reset")}
            onApply={handleApplyRequest}
          />
          <PresetGroup
            accent="rgba(255, 165, 40, 0.8)"
            description={t("presets.guardedPresetsDescription")}
            title={t("presets.guardedPresets")}
            titleColor="rgba(255, 200, 100, 0.88)"
            presets={presets.filter((p) => p.risk === "guarded" && p.category !== "reset")}
            onApply={handleApplyRequest}
            sx={{ borderColor: "rgba(255, 165, 40, 0.28)", background: "rgba(120, 55, 0, 0.10)" }}
          />
          <PresetGroup
            accent="rgba(255, 105, 105, 0.8)"
            description={t("presets.resetOperationsDescription")}
            title={t("presets.resetOperations")}
            titleColor="rgba(255, 150, 150, 0.9)"
            presets={presets.filter((p) => p.category === "reset")}
            onApply={handleApplyRequest}
            sx={{ borderColor: "rgba(255, 90, 90, 0.30)", background: "rgba(120, 0, 10, 0.10)" }}
          />
        </Stack>
      )}

      {/* Main panel dialog */}
      <Dialog open={mode === "dialog" && open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
        <DialogTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <AutoFixHighIcon color="primary" />
            <Typography variant="h6" sx={{ flex: 1 }}>
              {t("presets.title")}
            </Typography>
          </Stack>
        </DialogTitle>

        <DialogContent dividers>
          {lastApplied && (
            <Alert severity="success" sx={{ mb: 2 }} onClose={() => setLastApplied(null)}>
              {t("presets.applied", { label: lastApplied })}
            </Alert>
          )}

          {/* Group presets by risk */}
          <Box sx={{
            mb: 2,
            border: "1px solid rgba(165, 231, 255, 0.18)",
            background: "rgba(0, 8, 24, 0.35)",
            position: "relative",
            "&::before": {
              content: '""',
              position: "absolute",
              left: 0, top: 0, bottom: 0,
              width: 3,
              background: "linear-gradient(180deg, rgba(130, 244, 255, 0.65), transparent)",
            },
          }}>
            <Typography variant="overline" sx={{ display: "block", px: 2, pt: 1.5, pb: 0.5, color: "primary.main", fontSize: 10, letterSpacing: "0.1em" }}>
              {t("presets.safePresets")}
            </Typography>
            {presets
              .filter((p) => p.risk === "safe" && p.category !== "reset")
              .map((preset) => (
                <Box key={preset.id}>
                  <PresetRow preset={preset} onApply={handleApplyRequest} />
                  <Divider />
                </Box>
              ))}
          </Box>

          <Box sx={{
            border: "1px solid rgba(255, 165, 40, 0.28)",
            background: "rgba(120, 55, 0, 0.10)",
            position: "relative",
            "&::before": {
              content: '""',
              position: "absolute",
              left: 0, top: 0, bottom: 0,
              width: 3,
              background: "linear-gradient(180deg, rgba(255, 165, 40, 0.8), transparent)",
            },
          }}>
            <Box sx={{ px: 2, pt: 1.5, pb: 0.5 }}>
              <Typography variant="overline" sx={{ color: "rgba(255, 200, 100, 0.88)", fontSize: 10, letterSpacing: "0.1em" }}>
                {t("presets.guardedPresets")}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
                {t("presets.guardedPresetsDescription")}
              </Typography>
            </Box>
            {presets
              .filter((p) => p.risk === "guarded" && p.category !== "reset")
              .map((preset) => (
                <Box key={preset.id}>
                  <PresetRow preset={preset} onApply={handleApplyRequest} />
                  <Divider />
                </Box>
              ))}
          </Box>

          {/* Reset operations – clear progress so content can be replayed */}
          <Box sx={{
            mt: 2,
            border: "1px solid rgba(255, 90, 90, 0.30)",
            background: "rgba(120, 0, 10, 0.10)",
            position: "relative",
            "&::before": {
              content: '""',
              position: "absolute",
              left: 0, top: 0, bottom: 0,
              width: 3,
              background: "linear-gradient(180deg, rgba(255, 105, 105, 0.8), transparent)",
            },
          }}>
            <Box sx={{ px: 2, pt: 1.5, pb: 0.5 }}>
              <Typography variant="overline" sx={{ color: "rgba(255, 150, 150, 0.9)", fontSize: 10, letterSpacing: "0.1em" }}>
                {t("presets.resetOperations")}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
                {t("presets.resetOperationsDescription")}
              </Typography>
            </Box>
            {presets
              .filter((p) => p.category === "reset")
              .map((preset) => (
                <Box key={preset.id}>
                  <PresetRow preset={preset} onApply={handleApplyRequest} />
                  <Divider />
                </Box>
              ))}
          </Box>
        </DialogContent>

        <DialogActions>
          <Button onClick={() => { playSfx("modal_close"); onClose?.(); }}>{t("common.close")}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function PresetGroup({
  accent,
  description,
  onApply,
  presets: groupPresets,
  sx,
  title,
  titleColor = "primary.main",
}: {
  accent: string;
  description?: string;
  onApply: (preset: Preset) => void;
  presets: Preset[];
  sx?: object;
  title: string;
  titleColor?: string;
}) {
  return (
    <Box sx={{
      border: "1px solid rgba(165, 231, 255, 0.18)",
      background: "rgba(0, 8, 24, 0.35)",
      position: "relative",
      "&::before": {
        content: '""',
        position: "absolute",
        left: 0,
        top: 0,
        bottom: 0,
        width: 3,
        background: `linear-gradient(180deg, ${accent}, transparent)`,
      },
      ...sx,
    }}>
      <Box sx={{ px: 2, pt: 1.5, pb: 0.5 }}>
        <Typography variant="overline" sx={{ color: titleColor, fontSize: 10, letterSpacing: "0.1em" }}>
          {title}
        </Typography>
        {description && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
            {description}
          </Typography>
        )}
      </Box>
      {groupPresets.map((preset) => (
        <Box key={preset.id}>
          <PresetRow preset={preset} onApply={onApply} />
          <Divider />
        </Box>
      ))}
    </Box>
  );
}

function localizePresetLabel(t: ReturnType<typeof useTranslation>["t"], preset: Preset): string {
  const dynamic = dynamicWorldIntelPreset(preset.id);
  if (dynamic) {
    return t(`presets.dynamic.${dynamic.key}.label`, {
      defaultValue: preset.label,
      region: localizeDashboardLabel(t, dynamic.region),
    });
  }

  return t(`presets.items.${preset.id}.label`, { defaultValue: preset.label });
}

function localizePresetDescription(t: ReturnType<typeof useTranslation>["t"], preset: Preset): string {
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
