import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ScienceIcon from "@mui/icons-material/Science";
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  MenuItem,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { useMemo, useState } from "react";

import type { ExperimentalProgressCandidate, ExperimentalProgressCategory } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import type { GilgameshIslandState } from "../domain/rebirth/experimentalProgress";
import { playSfx } from "../sfx";

interface ExperimentalProgressPanelProps {
  editor: RebirthSaveEditor;
  onChange: () => void;
}

const categoryLabels: Record<ExperimentalProgressCategory, string> = {
  questStory: "Quest / Story Candidates",
  regionalEvents: "Regional Event Flags",
  unknownProgressBits: "Unknown Progress Bits",
  rawProgressValues: "Raw Progress Values",
};

const categoryOrder = Object.keys(categoryLabels) as ExperimentalProgressCategory[];
const INITIAL_CANDIDATE_ROWS = 24;
type ExperimentalProgressReport = ReturnType<RebirthSaveEditor["getExperimentalProgressReport"]>;

export function ExperimentalProgressPanel({ editor, onChange }: ExperimentalProgressPanelProps) {
  const [activeCategory, setActiveCategory] = useState<ExperimentalProgressCategory>("questStory");
  const [expandedCategories, setExpandedCategories] = useState<Partial<Record<ExperimentalProgressCategory, boolean>>>({});
  const [islandState, setIslandState] = useState<GilgameshIslandState>("retry");
  const [gilgameshResult, setGilgameshResult] = useState<ReturnType<RebirthSaveEditor["applyGilgameshResetCandidate"]> | null>(null);
  const [diagnosticsStatus, setDiagnosticsStatus] = useState<string>("");
  const [progressReport, setProgressReport] = useState<ExperimentalProgressReport | null>(null);
  const candidates = useMemo(
    () => progressReport?.candidates.filter((candidate) => candidate.category === activeCategory) ?? [],
    [activeCategory, progressReport],
  );
  const expanded = expandedCategories[activeCategory] === true;
  const visibleCandidates = useMemo(
    () => expanded ? candidates : candidates.slice(0, INITIAL_CANDIDATE_ROWS),
    [candidates, expanded],
  );
  const hiddenCandidateCount = candidates.length - visibleCandidates.length;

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

      {/* ── Gilgamesh Island state selector ─────────────────────────────── */}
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
            left: 0, top: 0, bottom: 0,
            width: 3,
            background: "linear-gradient(180deg, rgba(255, 165, 40, 0.9), rgba(255, 165, 40, 0.12))",
          },
        }}
      >
        <Typography variant="subtitle2" sx={{ mb: 0.5, color: "rgba(255, 200, 100, 0.92)" }}>
          Gilgamesh Island — Rebattle
        </Typography>
        <Typography variant="body2" sx={{ mb: 1, color: "rgba(220, 245, 255, 0.72)" }}>
          Resets island quest, encounter triggers, scene actor state, and world objects. Leaves inventory rewards, materia, port/place discoveries, and Genji flags alone.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" } }}>
          <ToggleButtonGroup
            value={islandState}
            exclusive
            size="small"
            onChange={(_e, v) => { if (v) setIslandState(v as GilgameshIslandState); }}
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
            : "Sets state to island arrival — redo all 3 protorelic battles AND the Gilgamesh fight."}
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
        <>
      <Tabs
        value={activeCategory}
        onChange={(_event, value) => { playSfx("tab"); setActiveCategory(value); }}
        variant="scrollable"
        allowScrollButtonsMobile
        sx={{ borderBottom: "1px solid rgba(165, 231, 255, 0.18)", mb: 1 }}
      >
        {categoryOrder.map((category) => (
          <Tab
            key={category}
            value={category}
            label={categoryLabels[category]}
          />
        ))}
      </Tabs>

      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, my: 1 }}>
        {progressReport.ranges.map((range) => (
          <Box key={range.id} sx={{
            p: "4px 10px",
            borderRadius: 0,
            border: "1px solid",
            borderColor: range.id === activeCategory ? "rgba(130, 244, 255, 0.45)" : "rgba(165, 231, 255, 0.12)",
            background: range.id === activeCategory ? "rgba(130, 244, 255, 0.08)" : "rgba(0, 8, 24, 0.28)",
          }}>
            <Typography variant="caption">{range.label}</Typography>
            <Typography variant="caption" color="text.secondary">
            {range.range} — {range.nonZeroBytes} nonzero — {range.candidateCount} shown
            </Typography>
          </Box>
        ))}
      </Box>

      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between", mb: 0.75 }}>
        <Typography variant="caption" color="text.secondary">
          Showing {visibleCandidates.length} of {candidates.length} candidates
        </Typography>
        {candidates.length > INITIAL_CANDIDATE_ROWS && (
          <Button
            size="small"
            variant="text"
            startIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            onClick={() => setExpandedCategories((current) => ({ ...current, [activeCategory]: !expanded }))}
          >
            {expanded ? "Show fewer" : `Show all ${candidates.length}`}
          </Button>
        )}
      </Stack>

      <Box sx={{ overflowX: "auto", border: "1px solid rgba(165, 231, 255, 0.12)", background: "rgba(0, 8, 24, 0.24)" }}>
        <Table size="small" sx={{ minWidth: 760 }}>
          <TableHead>
            <TableRow>
              <TableCell>Candidate</TableCell>
              <TableCell>Value</TableCell>
              <TableCell>Offset</TableCell>
              <TableCell>Confidence</TableCell>
              <TableCell>Nearby Known Fields</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visibleCandidates.map((candidate) => (
              <TableRow key={candidate.id}>
                <TableCell sx={{ minWidth: 240 }}>
                  <Stack spacing={0.25}>
                    <Typography variant="body2">{candidate.label}</Typography>
                    {!candidate.editable && (
                      <Typography variant="caption" color="text.secondary">
                        Locked
                      </Typography>
                    )}
                  </Stack>
                </TableCell>
                <TableCell sx={{ minWidth: 140 }}>{renderEditor(candidate, handleCandidateChange)}</TableCell>
                <TableCell sx={{ whiteSpace: "nowrap" }}>
                  <Typography variant="body2" sx={{ fontFamily: '"Cascadia Mono", "Consolas", monospace' }}>
                    {candidate.hexOffset}
                    {candidate.bit !== undefined ? `.${candidate.bit}` : ""}
                  </Typography>
                </TableCell>
                <TableCell sx={{ whiteSpace: "nowrap" }}>
                  <Chip
                    size="small"
                    color={candidate.confidence === "high" ? "primary" : candidate.confidence === "medium" ? "secondary" : "default"}
                    label={candidate.confidence}
                  />
                </TableCell>
                <TableCell sx={{ minWidth: 220 }}>
                  <Stack spacing={0.5} divider={<Divider flexItem />}>
                    {(candidate.nearbyLabels.length ? candidate.nearbyLabels : ["No nearby schema label"]).map((label) => (
                      <Typography key={label} variant="caption" color="text.secondary">
                        {label}
                      </Typography>
                    ))}
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
            {hiddenCandidateCount > 0 && (
              <TableRow>
                <TableCell colSpan={5}>
                  <Button
                    size="small"
                    variant="text"
                    startIcon={<ExpandMoreIcon />}
                    onClick={() => setExpandedCategories((current) => ({ ...current, [activeCategory]: true }))}
                  >
                    Show {hiddenCandidateCount} more candidates
                  </Button>
                </TableCell>
              </TableRow>
            )}
            {!candidates.length && (
              <TableRow>
                <TableCell colSpan={5}>
                  <Typography variant="body2" color="text.secondary">
                    No candidates in this range.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Box>
        </>
      )}
    </Box>
  );
}

function renderEditor(
  candidate: ExperimentalProgressCandidate,
  onChange: (candidate: ExperimentalProgressCandidate, value: boolean | number) => void,
) {
  if (candidate.dataType === "bit") {
    return (
      <Tooltip title={candidate.editable ? "" : "Locked until verified"}>
        <span>
          <TextField
            select
            size="small"
            value={candidate.currentValue ? "1" : "0"}
            disabled={!candidate.editable}
            onChange={(event) => onChange(candidate, event.target.value === "1")}
            slotProps={{
              htmlInput: {
                "data-testid": candidate.editable ? "experimental-candidate-toggle" : undefined,
              },
            }}
          >
            <MenuItem value="1">Set</MenuItem>
            <MenuItem value="0">Clear</MenuItem>
          </TextField>
        </span>
      </Tooltip>
    );
  }

  return (
    <TextField
      size="small"
      type="number"
      value={candidate.currentValue}
      disabled={!candidate.editable}
      onChange={(event) => onChange(candidate, Number(event.target.value))}
      slotProps={{
        htmlInput: {
          min: 0,
          max: 255,
          "data-testid": "experimental-raw-value",
        },
      }}
      sx={{ width: 96 }}
    />
  );
}
