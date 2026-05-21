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

import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { type Preset, presets } from "../domain/rebirth/presets";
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
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      spacing={1.5}
      sx={{ py: 1.5, alignItems: { sm: "flex-start" } }}
    >
      <Box sx={{ flex: 1 }}>
        <Stack direction="row" spacing={0.75} sx={{ mb: 0.25, alignItems: "center" }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {preset.label}
          </Typography>
          {preset.risk === "guarded" && (
            <Chip
              size="small"
              icon={<WarningAmberIcon />}
              label="Guarded"
              color="warning"
              variant="outlined"
            />
          )}
        </Stack>
        <Typography variant="caption" color="text.secondary">
          {preset.description}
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
        Apply
      </Button>
    </Stack>
  );
}

export function PresetsPanel({ open, editor, onClose, onChange }: PresetsPanelProps) {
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
    setLastApplied(preset.label);
    setConfirmPreset(null);
  }

  return (
    <>
      {/* Confirmation dialog for guarded presets */}
      <Dialog open={!!confirmPreset} onClose={() => setConfirmPreset(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <WarningAmberIcon color="warning" />
            <Typography variant="h6">Apply Guarded Preset?</Typography>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>{confirmPreset?.label}</strong>
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {confirmPreset?.description}
          </Typography>
          <Alert severity="warning" sx={{ mt: 2 }}>
            Guarded presets modify values that may be cross-checked by the game. Review your save before continuing.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { playSfx("cancel"); setConfirmPreset(null); }}>Cancel</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={() => confirmPreset && applyPreset(confirmPreset)}
          >
            Apply Anyway
          </Button>
        </DialogActions>
      </Dialog>

      {/* Main panel dialog */}
      <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
        <DialogTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <AutoFixHighIcon color="primary" />
            <Typography variant="h6" sx={{ flex: 1 }}>
              Presets & Quick Apply
            </Typography>
          </Stack>
        </DialogTitle>

        <DialogContent dividers>
          {lastApplied && (
            <Alert severity="success" sx={{ mb: 2 }} onClose={() => setLastApplied(null)}>
              Applied: {lastApplied}
            </Alert>
          )}

          {/* Group presets by risk */}
          <Typography variant="overline" color="text.secondary">
            Safe Presets
          </Typography>
          {presets
            .filter((p) => p.risk === "safe")
            .map((preset) => (
              <Box key={preset.id}>
                <PresetRow preset={preset} onApply={handleApplyRequest} />
                <Divider />
              </Box>
            ))}

          <Box sx={{ mt: 2 }}>
            <Typography variant="overline" color="warning.main">
              Guarded Presets
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>
              These presets require confirmation — the game may validate the written values.
            </Typography>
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
          <Button onClick={() => { playSfx("modal_close"); onClose(); }}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
