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
    const label = kind === "party" ? "Party" : "Gauntlet";

    try {
      await navigator.clipboard.writeText(diagnosticsJson(kind));
      setDiagnosticsStatus(`${label} diagnostics copied.`);
    } catch {
      setDiagnosticsStatus(`${label} diagnostics could not be copied in this environment; use Export JSON instead.`);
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
    setDiagnosticsStatus(`${kind === "party" ? "Party" : "Gauntlet"} diagnostics exported.`);
  }

  return (
    <Box>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <ScienceIcon fontSize="small" />
          <Typography variant="subtitle2">Experimental Progress</Typography>
        </Stack>
        {progressReport ? (
          <>
            <Chip size="small" label={`${progressReport.summary.totalCandidates} candidates`} />
            <Chip size="small" color="primary" label={`${progressReport.summary.highConfidence} high confidence`} />
            <Chip size="small" color="secondary" label={`${progressReport.summary.editableCandidates} editable`} />
          </>
        ) : (
          <Chip size="small" label="Candidate scan deferred" />
        )}
      </Stack>

      <Alert severity="warning">
        Unknown quest/story meanings are not asserted unless the surrounding save map is strong enough.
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
          Gilgamesh Island - Rebattle
        </Typography>
        <Typography variant="body2" sx={{ mb: 1, color: "rgba(220, 245, 255, 0.72)" }}>
          Resets island quest, encounter triggers, scene actor state, and world objects. Leaves inventory rewards, materia, port/place discoveries, and Genji flags alone.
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
              Retry Gilgamesh
            </ToggleButton>
            <ToggleButton value="gauntlet" disabled sx={{ px: 2, fontSize: "0.75rem" }}>
              Redo Full Gauntlet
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
            Apply
          </Button>
        </Stack>
        <Typography variant="caption" sx={{ display: "block", mt: 0.75, color: "rgba(220, 245, 255, 0.6)" }}>
          {islandState === "retry"
            ? "Sets state to just before the Gilgamesh boss fight (after completing all 3 protorelic battles)."
            : "Sets state to island arrival - redo all 3 protorelic battles and the Gilgamesh fight."}
        </Typography>
        {gilgameshResult && (
          <Typography variant="caption" sx={{ display: "block", mt: 0.5 }}>
            Last applied: changed {gilgameshResult.changed}/{gilgameshResult.total} bytes;{" "}
            {gilgameshResult.alreadyTarget} were already at target.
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
          Diagnostics
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Read-only reports for legacy party false leads and the parked full gauntlet reset. These do not modify the save.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <Button size="small" variant="outlined" startIcon={<ContentCopyIcon />} onClick={() => { void handleCopyDiagnostics("party"); }}>
            Copy Party JSON
          </Button>
          <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => handleExportDiagnostics("party")}>
            Export Party JSON
          </Button>
          <Button size="small" variant="outlined" startIcon={<ContentCopyIcon />} onClick={() => { void handleCopyDiagnostics("gauntlet"); }}>
            Copy Gauntlet JSON
          </Button>
          <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => handleExportDiagnostics("gauntlet")}>
            Export Gauntlet JSON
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
            Hidden Progress Candidates
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Candidate scanning is deferred so the Experimental tab can open without blocking Gilgamesh reset tools.
          </Typography>
          <Button size="small" variant="outlined" startIcon={<ScienceIcon />} onClick={loadProgressReport}>
            Scan Progress Candidates
          </Button>
        </Box>
      ) : (
        <Suspense
          fallback={(
            <Box sx={{ border: "1px solid rgba(165, 231, 255, 0.16)", p: 1.5, background: "rgba(0, 8, 24, 0.34)" }}>
              <Typography variant="body2" color="text.secondary">
                Loading candidate table...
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
