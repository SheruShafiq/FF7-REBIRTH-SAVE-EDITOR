import FileUploadIcon from "@mui/icons-material/FileUpload";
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
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { type TransferableSection, transferableSections } from "../domain/rebirth/dashboardDefinitions";
import { validateRebirthSave } from "../domain/rebirth/RebirthSaveEditor";
import { localizeRisk } from "../i18nUtils";
import { playSfx } from "../sfx";

interface SectionImportPanelProps {
  open: boolean;
  editor: RebirthSaveEditor;
  onClose: () => void;
  onChange: () => void;
}

export function SectionImportPanel({ open, editor, onClose, onChange }: SectionImportPanelProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sourceBytes, setSourceBytes] = useState<ArrayBuffer | null>(null);
  const [sourceFilename, setSourceFilename] = useState<string>("");
  const [sourceError, setSourceError] = useState<string>("");
  const [confirmSection, setConfirmSection] = useState<TransferableSection | null>(null);
  const [lastImported, setLastImported] = useState<string | null>(null);

  async function handleSourceFile(file: File): Promise<void> {
    setSourceError("");
    setSourceBytes(null);
    const buf = await file.arrayBuffer();
    const validation = validateRebirthSave(file.name, buf);
    if (!validation.isValid) {
      setSourceError(localizeSourceValidationMessage(t, validation.message));
      return;
    }
    setSourceBytes(buf);
    setSourceFilename(file.name);
  }

  function handleImportRequest(section: TransferableSection): void {
    playSfx("modal_open");
    setConfirmSection(section);
  }

  function confirmImport(): void {
    if (!confirmSection || !sourceBytes) return;
    playSfx("confirm");
    editor.importSection(sourceBytes, confirmSection.byteRanges);
    onChange();
    setLastImported(localizeTransferableSectionLabel(t, confirmSection));
    setConfirmSection(null);
  }

  return (
    <>
      {/* Confirmation dialog */}
      <Dialog open={!!confirmSection} onClose={() => setConfirmSection(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <WarningAmberIcon color="warning" />
            <Typography variant="h6">{t("sectionImport.confirmTitle")}</Typography>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>{confirmSection ? localizeTransferableSectionLabel(t, confirmSection) : ""}</strong>
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {confirmSection ? localizeTransferableSectionDescription(t, confirmSection) : ""}
          </Typography>
          <Alert severity="info" sx={{ mt: 2 }}>
            {t("sectionImport.confirmBody", { filename: sourceFilename })}
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { playSfx("cancel"); setConfirmSection(null); }}>{t("common.cancel")}</Button>
          <Button variant="contained" onClick={confirmImport}>
            {t("common.import")}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Main panel */}
      <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
        <DialogTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <FileUploadIcon color="primary" />
            <Typography variant="h6" sx={{ flex: 1 }}>
              {t("sectionImport.title")}
            </Typography>
          </Stack>
        </DialogTitle>

        <DialogContent dividers>
          {/* Step 1: pick source save */}
          <Typography variant="overline" sx={{ color: "primary.main", fontSize: 10, letterSpacing: "0.1em", display: "block", mb: 1.5 }}>
            {t("sectionImport.selectSource")}
          </Typography>
          <Stack direction="row" spacing={1.5} sx={{ mb: 2, alignItems: "center" }}>
            <Button
              variant="outlined"
              size="small"
              startIcon={<FileUploadIcon />}
              onClick={() => fileInputRef.current?.click()}
            >
              {t("sectionImport.browse")}
            </Button>
            <input
              ref={fileInputRef}
              hidden
              type="file"
              accept=".sav"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleSourceFile(f);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
            />
            {sourceBytes && (
              <Chip size="small" color="success" label={sourceFilename} />
            )}
            {sourceError && (
              <Typography variant="caption" color="error">
                {sourceError}
              </Typography>
            )}
          </Stack>

          <Divider sx={{ mb: 2 }} />

          {/* Step 2: pick sections to import */}
          <Typography variant="overline" sx={{ color: "primary.main", fontSize: 10, letterSpacing: "0.1em", display: "block", mb: 1.5 }}>
            {t("sectionImport.chooseSections")}
          </Typography>

          {lastImported && (
            <Alert severity="success" sx={{ mb: 1.5 }} onClose={() => setLastImported(null)}>
              {t("sectionImport.imported", { label: lastImported })}
            </Alert>
          )}

          <Box sx={{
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
          {transferableSections.map((section) => (
            <Box key={section.id}>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1.5}
                sx={{ py: 1.5, px: 2, alignItems: { sm: "flex-start" } }}
              >
                <Box sx={{ flex: 1 }}>
                  <Stack direction="row" spacing={0.75} sx={{ mb: 0.25, alignItems: "center" }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {localizeTransferableSectionLabel(t, section)}
                    </Typography>
                    <Chip
                      size="small"
                      label={localizeRisk(t, section.risk)}
                      color={section.risk === "safe" ? "success" : "warning"}
                      variant="outlined"
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    {localizeTransferableSectionDescription(t, section)}
                  </Typography>
                </Box>
                <Button
                  variant="outlined"
                  size="small"
                  disabled={!sourceBytes}
                  startIcon={<FileUploadIcon />}
                  onClick={() => handleImportRequest(section)}
                  sx={{ whiteSpace: "nowrap" }}
                >
                  {t("common.import")}
                </Button>
              </Stack>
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

function localizeTransferableSectionLabel(t: ReturnType<typeof useTranslation>["t"], section: TransferableSection): string {
  return t(`sectionImport.sections.${section.id}.label`, { defaultValue: section.label });
}

function localizeTransferableSectionDescription(t: ReturnType<typeof useTranslation>["t"], section: TransferableSection): string {
  return t(`sectionImport.sections.${section.id}.description`, { defaultValue: section.description });
}

function localizeSourceValidationMessage(t: ReturnType<typeof useTranslation>["t"], message: string | undefined): string {
  if (message === 'Works with "ff7rebirth{xxx}.sav" files.') {
    return t("validation.wrongFilename");
  }

  if (message === "The save file is empty.") {
    return t("validation.saveEmpty");
  }

  return message || t("sectionImport.invalidSource");
}
