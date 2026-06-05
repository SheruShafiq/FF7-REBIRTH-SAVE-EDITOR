import CloseIcon from "@mui/icons-material/Close";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { hasDesktopBridge } from "../adapters/fileAdapter";
import type { DiffResult, SectionDiff } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { localizeSectionLabel, localizeValue } from "../i18nUtils";

interface SaveDiffPanelProps {
  open: boolean;
  editor: RebirthSaveEditor;
  snapshotBytes: ArrayBuffer | null;
  onClose: () => void;
  onSnapshotTaken: (bytes: ArrayBuffer) => void;
}

function SectionDiffTable({ diff }: { diff: SectionDiff }) {
  const { t } = useTranslation();

  return (
    <Box sx={{
      mb: 2,
      position: "relative",
      pl: 1.5,
      "&::before": {
        content: '""',
        position: "absolute",
        left: 0, top: 0, bottom: 0,
        width: 3,
        background: "linear-gradient(180deg, rgba(130, 244, 255, 0.65), transparent)",
      },
    }}>
      <Stack direction="row" spacing={1} sx={{ mb: 0.5, alignItems: "center" }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
          {localizeSectionLabel(t, diff.sectionId || "", diff.sectionLabel)}
        </Typography>
        <Chip size="small" label={t("saveDiff.changeCount", { count: diff.changes.length, plural: diff.changes.length === 1 ? "" : "s" })} />
      </Stack>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>{t("saveDiff.field")}</TableCell>
            <TableCell>{t("saveDiff.snapshot")}</TableCell>
            <TableCell>{t("saveDiff.current")}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {diff.changes.map((change, i) => (
            <TableRow key={i}>
              <TableCell sx={{ maxWidth: 300, wordBreak: "break-word" }}>{change.label}</TableCell>
              <TableCell sx={{ color: "error.main" }}>{localizeValue(t, change.oldValue)}</TableCell>
              <TableCell sx={{ color: "success.main" }}>{localizeValue(t, change.newValue)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Divider sx={{ mt: 1 }} />
    </Box>
  );
}

export function SaveDiffPanel({
  open,
  editor,
  snapshotBytes,
  onClose,
  onSnapshotTaken,
}: SaveDiffPanelProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleTakeSnapshot(): void {
    const bytes = editor.snapshot();
    onSnapshotTaken(bytes);
  }

  function handleDiff(): DiffResult | null {
    if (!snapshotBytes) return null;
    return editor.diffAgainstBuffer(snapshotBytes);
  }

  const diff = open && snapshotBytes ? handleDiff() : null;
  const totalChanges = diff?.reduce((a, s) => a + s.changes.length, 0) ?? 0;

  async function handleLoadSnapshotFile(file: File): Promise<void> {
    const buf = await file.arrayBuffer();
    onSnapshotTaken(buf);
  }

  return (
    <>
      <input
        ref={fileInputRef}
        hidden
        type="file"
        accept=".sav"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLoadSnapshotFile(f);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }}
      />
      <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
        <DialogTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <CompareArrowsIcon />
            <Typography variant="h6" sx={{ flex: 1 }}>
              {t("saveDiff.title")}
            </Typography>
            <IconButton size="small" onClick={onClose} aria-label={t("saveDiff.close")}>
              <CloseIcon />
            </IconButton>
          </Stack>
        </DialogTitle>

        <DialogContent dividers>
          {/* Snapshot controls */}
          <Stack direction="row" spacing={1.5} sx={{ mb: 3, flexWrap: "wrap" }}>
            <Button variant="outlined" size="small" onClick={handleTakeSnapshot}>
              {t("saveDiff.takeSnapshot")}
            </Button>
            {!hasDesktopBridge() && (
              <Button variant="outlined" size="small" onClick={() => fileInputRef.current?.click()}>
                {t("saveDiff.loadSnapshot")}
              </Button>
            )}
            {snapshotBytes && (
              <Chip
                size="small"
                color="primary"
                label={t("saveDiff.snapshotSize", { size: (snapshotBytes.byteLength / 1024).toFixed(0) })}
              />
            )}
          </Stack>

          {/* Diff results */}
          {!snapshotBytes && (
            <Box sx={{ textAlign: "center", py: 4 }}>
              <Typography color="text.secondary">
                {t("saveDiff.noSnapshot")}
              </Typography>
            </Box>
          )}

          {snapshotBytes && diff && diff.length === 0 && (
            <Box sx={{ textAlign: "center", py: 4 }}>
              <Typography color="text.secondary">{t("saveDiff.noChanges")}</Typography>
            </Box>
          )}

          {snapshotBytes && diff && diff.length > 0 && (
            <>
              <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: "center" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {t("saveDiff.sectionCount", { count: diff.length, plural: diff.length === 1 ? "" : "s" })}
                </Typography>
                <Chip size="small" color="warning" label={t("saveDiff.totalChanges", { count: totalChanges })} />
              </Stack>
              {diff.map((section) => (
                <SectionDiffTable key={section.sectionLabel} diff={section} />
              ))}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
