import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import ScienceIcon from "@mui/icons-material/Science";
import {
  Alert,
  Box,
  Button,
  Chip,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ExperimentalProgressCandidate } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import type { GilgameshIslandState } from "../domain/rebirth/experimentalProgress";

interface ExperimentalProgressPanelProps {
  editor: RebirthSaveEditor;
  onChange: () => void;
}

type ExperimentalProgressReport = ReturnType<RebirthSaveEditor["getExperimentalProgressReport"]>;

const ExperimentalCandidateTable = lazy(async () => import("./ExperimentalCandidateTable").then((m) => ({ default: m.ExperimentalCandidateTable })));

export function ExperimentalProgressPanel({ editor, onChange }: ExperimentalProgressPanelProps) {
  const { t } = useTranslation();
  const [islandState, setIslandState] = useState<GilgameshIslandState>("retry");
  const [gilgameshResult, setGilgameshResult] = useState<ReturnType<RebirthSaveEditor["applyGilgameshResetCandidate"]> | null>(null);
  const [diagnosticsStatus, setDiagnosticsStatus] = useState<string>("");
  const [progressReport, setProgressReport] = useState<ExperimentalProgressReport | null>(null);

  function loadProgressReport(): void {
    setProgressReport(editor.getExperimentalProgressReport());
  }

  function handleCandidateChange(candidate: ExperimentalProgressCandidate, value: boolean | number): void {
    editor.writeExperimentalCandidate(candidate.id, value);
    loadProgressReport();
    onChange();
  }

  function handleGilgameshReset(): void {
    setGilgameshResult(editor.applyGilgameshResetCandidate(islandState));
    if (progressReport) {
      loadProgressReport();
    }
    onChange();
  }

  function diagnosticsJson(kind: "gauntlet" | "party"): string {
    const payload = kind === "party"
      ? editor.getPartyFormationDiagnostics()
      : editor.getGilgameshGauntletDiagnostics();

    return JSON.stringify(payload, null, 2);
  }

  async function handleCopyDiagnostics(kind: "gauntlet" | "party"): Promise<void> {
    const label = kind === "party" ? t("experimentalProgress.party") : t("experimentalProgress.gauntlet");

    try {
      await navigator.clipboard.writeText(diagnosticsJson(kind));
      setDiagnosticsStatus(t("experimentalProgress.diagnosticsCopied", { label }));
    } catch {
      setDiagnosticsStatus(t("experimentalProgress.diagnosticsCopyFailed", { label }));
    }
  }

  function handleExportDiagnostics(kind: "gauntlet" | "party"): void {
    const blob = new Blob([diagnosticsJson(kind)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${kind}-diagnostics.json`;
    link.click();
    URL.revokeObjectURL(url);
    setDiagnosticsStatus(t("experimentalProgress.diagnosticsExported", { label: kind === "party" ? t("experimentalProgress.party") : t("experimentalProgress.gauntlet") }));
  }

  return (
    <Box>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <ScienceIcon fontSize="small" />
          <Typography variant="subtitle2">{t("experimentalProgress.title")}</Typography>
        </Stack>
        {progressReport ? (
          <>
            <Chip size="small" label={t("experimentalProgress.candidates", { count: progressReport.summary.totalCandidates })} />
            <Chip size="small" color="primary" label={t("experimentalProgress.highConfidence", { count: progressReport.summary.highConfidence })} />
            <Chip size="small" color="secondary" label={t("experimentalProgress.editable", { count: progressReport.summary.editableCandidates })} />
          </>
        ) : (
          <Chip size="small" label={t("experimentalProgress.candidateScanDeferred")} />
        )}
      </Stack>

      <Alert severity="warning">
        {t("experimentalProgress.warning")}
      </Alert>

      <Box
        sx={{
          position: "relative",
          overflow: "hidden",
          border: "1px solid rgba(255, 165, 40, 0.38)",
          borderRadius: 0,
          p: 1.5,
          mt: 0.5,
          mb: 0.5,
          background: "linear-gradient(135deg, rgba(120, 55, 0, 0.22), rgba(0, 8, 24, 0.55))",
          "&::before": {
            content: '""',
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: 3,
            background: "linear-gradient(180deg, rgba(255, 165, 40, 0.9), rgba(255, 165, 40, 0.12))",
          },
        }}
      >
        <Typography variant="subtitle2" sx={{ mb: 0.5, color: "rgba(255, 200, 100, 0.92)" }}>
          {t("experimentalProgress.gilgameshRebattle")}
        </Typography>
        <Typography variant="body2" sx={{ mb: 1, color: "rgba(220, 245, 255, 0.72)" }}>
          {t("experimentalProgress.gilgameshDescription")}
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" } }}>
          <ToggleButtonGroup
            value={islandState}
            exclusive
            size="small"
            onChange={(_event, value) => { if (value) setIslandState(value as GilgameshIslandState); }}
            sx={{ bgcolor: "background.paper", borderRadius: 1 }}
          >
            <ToggleButton value="retry" sx={{ px: 2, fontSize: "0.75rem" }}>
              {t("experimentalProgress.retryGilgamesh")}
            </ToggleButton>
            <ToggleButton value="gauntlet" disabled sx={{ px: 2, fontSize: "0.75rem" }}>
              {t("experimentalProgress.redoFullGauntlet")}
            </ToggleButton>
          </ToggleButtonGroup>
          <Button
            color="warning"
            size="small"
            variant="outlined"
            disabled={islandState === "gauntlet"}
            onClick={handleGilgameshReset}
            sx={{ borderColor: "rgba(255, 165, 40, 0.5)", color: "rgba(255, 200, 100, 0.9)", "&:hover": { borderColor: "rgba(255, 165, 40, 0.8)" } }}
          >
            {t("common.apply")}
          </Button>
        </Stack>
        <Typography variant="caption" sx={{ display: "block", mt: 0.75, color: "rgba(220, 245, 255, 0.6)" }}>
          {islandState === "retry"
            ? t("experimentalProgress.stateRetryDescription")
            : t("experimentalProgress.stateGauntletDescription")}
        </Typography>
        {gilgameshResult && (
          <Typography variant="caption" sx={{ display: "block", mt: 0.5 }}>
            {t("experimentalProgress.lastApplied", { already: gilgameshResult.alreadyTarget, changed: gilgameshResult.changed, total: gilgameshResult.total })}
          </Typography>
        )}
      </Box>

      <Box
        sx={{
          border: "1px solid rgba(165, 231, 255, 0.18)",
          borderRadius: 0,
          p: 1.5,
          mb: 1,
          background: "rgba(0, 8, 24, 0.38)",
        }}
      >
        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
          {t("experimentalProgress.diagnostics")}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {t("experimentalProgress.diagnosticsDescription")}
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <Button size="small" variant="outlined" startIcon={<ContentCopyIcon />} onClick={() => { void handleCopyDiagnostics("party"); }}>
            {t("experimentalProgress.copyPartyJson")}
          </Button>
          <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => handleExportDiagnostics("party")}>
            {t("experimentalProgress.exportPartyJson")}
          </Button>
          <Button size="small" variant="outlined" startIcon={<ContentCopyIcon />} onClick={() => { void handleCopyDiagnostics("gauntlet"); }}>
            {t("experimentalProgress.copyGauntletJson")}
          </Button>
          <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => handleExportDiagnostics("gauntlet")}>
            {t("experimentalProgress.exportGauntletJson")}
          </Button>
        </Stack>
        {diagnosticsStatus && (
          <Typography variant="caption" sx={{ display: "block", mt: 0.75 }} color="text.secondary">
            {diagnosticsStatus}
          </Typography>
        )}
      </Box>

      {!progressReport ? (
        <Box
          sx={{
            border: "1px solid rgba(165, 231, 255, 0.16)",
            p: 1.5,
            background: "rgba(0, 8, 24, 0.34)",
          }}
        >
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
            {t("experimentalProgress.hiddenProgressCandidates")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {t("experimentalProgress.scanDeferredDescription")}
          </Typography>
          <Button size="small" variant="outlined" startIcon={<ScienceIcon />} onClick={loadProgressReport}>
            {t("experimentalProgress.scanProgressCandidates")}
          </Button>
        </Box>
      ) : (
        <Suspense
          fallback={(
            <Box sx={{ border: "1px solid rgba(165, 231, 255, 0.16)", p: 1.5, background: "rgba(0, 8, 24, 0.34)" }}>
              <Typography variant="body2" color="text.secondary">
                {t("experimentalProgress.loadingCandidateTable")}
              </Typography>
            </Box>
          )}
        >
          <ExperimentalCandidateTable progressReport={progressReport} onCandidateChange={handleCandidateChange} />
        </Suspense>
      )}
    </Box>
  );
}
