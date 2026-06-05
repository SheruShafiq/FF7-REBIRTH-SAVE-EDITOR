import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { type Preset, presets } from "../domain/rebirth/presets";
import { localizeDashboardLabel, localizeRisk } from "../i18nUtils";
import { playSfx } from "../sfx";

interface PresetsPanelProps {
  open: boolean;
  editor: RebirthSaveEditor;
  onClose: () => void;
  onChange: () => void;
}

function PresetRow({
  preset,
  onApply,
}: {
  preset: Preset;
  onApply: (preset: Preset) => void;
}) {
  const { t } = useTranslation();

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
          {preset.risk === "guarded" && (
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
        color={preset.risk === "guarded" ? "warning" : "primary"}
        size="small"
        onClick={() => onApply(preset)}
        startIcon={<AutoFixHighIcon />}
        sx={{ whiteSpace: "nowrap" }}
      >
        {t("common.apply")}
      </Button>
    </Stack>
  );
}

export function PresetsPanel({ open, editor, onClose, onChange }: PresetsPanelProps) {
  const { t } = useTranslation();
  const [confirmPreset, setConfirmPreset] = useState<Preset | null>(null);
  const [lastApplied, setLastApplied] = useState<string | null>(null);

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
      {/* Confirmation dialog for guarded presets */}
      <Dialog open={!!confirmPreset} onClose={() => setConfirmPreset(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <WarningAmberIcon color="warning" />
            <Typography variant="h6">{t("presets.applyGuardedTitle")}</Typography>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>{confirmPreset ? localizePresetLabel(t, confirmPreset) : ""}</strong>
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {confirmPreset ? localizePresetDescription(t, confirmPreset) : ""}
          </Typography>
          <Alert severity="warning" sx={{ mt: 2 }}>
            {t("presets.guardedNotice")}
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { playSfx("cancel"); setConfirmPreset(null); }}>{t("common.cancel")}</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={() => confirmPreset && applyPreset(confirmPreset)}
          >
            {t("presets.applyAnyway")}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Main panel dialog */}
      <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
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
              .filter((p) => p.risk === "safe")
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
              .filter((p) => p.risk === "guarded")
              .map((preset) => (
                <Box key={preset.id}>
                  <PresetRow preset={preset} onApply={handleApplyRequest} />
                  <Divider />
                </Box>
              ))}
          </Box>
        </DialogContent>

        <DialogActions>
          <Button onClick={() => { playSfx("modal_close"); onClose(); }}>{t("common.close")}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function localizePresetLabel(t: ReturnType<typeof useTranslation>["t"], preset: Preset): string {
  const region = regionLabelFromWorldIntelPreset(preset.id);
  if (region) {
    return t("presets.dynamic.worldIntelCompleted.label", { region: localizeDashboardLabel(t, region) });
  }

  return t(`presets.items.${preset.id}.label`, { defaultValue: preset.label });
}

function localizePresetDescription(t: ReturnType<typeof useTranslation>["t"], preset: Preset): string {
  const region = regionLabelFromWorldIntelPreset(preset.id);
  if (region) {
    return t("presets.dynamic.worldIntelCompleted.description", { region: localizeDashboardLabel(t, region) });
  }

  return t(`presets.items.${preset.id}.description`, { defaultValue: preset.description });
}

function regionLabelFromWorldIntelPreset(id: string): string | undefined {
  const slug = id.replace(/^world-intel-completed-/u, "");
  if (slug === id) {
    return undefined;
  }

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

  return regions[slug];
}
