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
import { lazy, Suspense, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ExperimentalProgressCandidate } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { GILGAMESH_PHASES, GILGAMESH_VERIFIED_TARGETS } from "../domain/rebirth/gilgameshPhases";

const gilgameshActions = [
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[0], key: "redoGauntlet" },
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[1], key: "refightGilgamesh" },
] as const;

interface ExperimentalProgressPanelProps {
  editor: RebirthSaveEditor;
  onChange: () => void;
}

type ExperimentalProgressReport = ReturnType<RebirthSaveEditor["getExperimentalProgressReport"]>;

const ExperimentalCandidateTable = lazy(async () => import("./ExperimentalCandidateTable").then((m) => ({ default: m.ExperimentalCandidateTable })));

export function ExperimentalProgressPanel({ editor, onChange }: ExperimentalProgressPanelProps) {
  const { t } = useTranslation();
  const [targetPhase, setTargetPhase] = useState(1);
  const [phaseRevision, setPhaseRevision] = useState(0);
  const [phaseResult, setPhaseResult] = useState<ReturnType<RebirthSaveEditor["applyGilgameshPhaseRevert"]> | null>(null);
  const [diagnosticsStatus, setDiagnosticsStatus] = useState<string>("");
  const [progressReport, setProgressReport] = useState<ExperimentalProgressReport | null>(null);

  const phasePreview = useMemo(() => {
    void phaseRevision;
    try {
      return editor.previewGilgameshPhaseRevert(targetPhase);
    } catch {
      return null;
    }
  }, [editor, targetPhase, phaseRevision]);

  function loadProgressReport(): void {
    setProgressReport(editor.getExperimentalProgressReport());
  }

  function handleCandidateChange(candidate: ExperimentalProgressCandidate, value: boolean | number): void {
    editor.writeExperimentalCandidate(candidate.id, value);
    loadProgressReport();
    onChange();
  }

  function handlePhaseRevert(): void {
    setPhaseResult(editor.applyGilgameshPhaseRevert(targetPhase));
    setPhaseRevision((revision) => revision + 1);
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
          {t("experimentalProgress.gilgameshPhases.title")}
        </Typography>
        <Typography variant="body2" sx={{ mb: 1, color: "rgba(220, 245, 255, 0.72)" }}>
          {t("experimentalProgress.gilgameshPhases.description")}
        </Typography>

        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", mb: 1 }}>
          <Chip
            size="small"
            color={phasePreview?.detection.detectedIndex !== null && phasePreview?.detection.detectedIndex !== undefined ? "primary" : "default"}
            label={
              phasePreview?.detection.detectedIndex !== null && phasePreview?.detection.detectedIndex !== undefined
                ? t("experimentalProgress.gilgameshPhases.detected", {
                  label: t(`experimentalProgress.gilgameshPhases.items.${GILGAMESH_PHASES[phasePreview.detection.detectedIndex].id}.label`, {
                    defaultValue: GILGAMESH_PHASES[phasePreview.detection.detectedIndex].label,
                  }),
                })
                : t("experimentalProgress.gilgameshPhases.detectedUnknown")
            }
          />
        </Stack>

        <ToggleButtonGroup
          value={targetPhase}
          exclusive
          size="small"
          onChange={(_event, value) => { if (value !== null) setTargetPhase(value as number); }}
          sx={{ bgcolor: "background.paper", borderRadius: 1, flexWrap: "wrap" }}
        >
          {gilgameshActions.map((action) => (
            <ToggleButton key={action.key} value={action.targetIndex} sx={{ px: 2, fontSize: "0.75rem" }}>
              {t(`experimentalProgress.gilgameshPhases.options.${action.key}.label`)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <Typography variant="caption" sx={{ display: "block", mt: 0.75, color: "rgba(220, 245, 255, 0.6)" }}>
          {t(`experimentalProgress.gilgameshPhases.options.${gilgameshActions.find((action) => action.targetIndex === targetPhase)?.key ?? "redoGauntlet"}.description`)}
        </Typography>

        {phasePreview && (
          <Typography variant="caption" sx={{ display: "block", mt: 0.5, color: "rgba(220, 245, 255, 0.72)" }}>
            {phasePreview.alreadyAtTarget
              ? t("experimentalProgress.gilgameshPhases.alreadyAtTarget")
              : t("experimentalProgress.gilgameshPhases.previewLine", {
                bytes: phasePreview.byteChanges,
                counters: phasePreview.counterAdjustments.length,
              })}
          </Typography>
        )}
        {phasePreview?.countersSkipped && (
          <Alert severity="warning" sx={{ mt: 0.75 }}>
            {t("experimentalProgress.gilgameshPhases.countersSkipped")}
          </Alert>
        )}

        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" }, mt: 1 }}>
          <Button
            color="warning"
            size="small"
            variant="outlined"
            disabled={!phasePreview || phasePreview.alreadyAtTarget}
            onClick={handlePhaseRevert}
            sx={{ borderColor: "rgba(255, 165, 40, 0.5)", color: "rgba(255, 200, 100, 0.9)", "&:hover": { borderColor: "rgba(255, 165, 40, 0.8)" } }}
          >
            {t("experimentalProgress.gilgameshPhases.apply")}
          </Button>
          <Typography variant="caption" sx={{ color: "rgba(220, 245, 255, 0.5)" }}>
            {t("experimentalProgress.gilgameshPhases.untouchedNote")}
          </Typography>
        </Stack>

        {phaseResult && (
          <Typography variant="caption" sx={{ display: "block", mt: 0.5 }}>
            {t("experimentalProgress.gilgameshPhases.applied", {
              bytes: phaseResult.bytesChanged,
              counters: phaseResult.countersAdjusted,
            })}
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
