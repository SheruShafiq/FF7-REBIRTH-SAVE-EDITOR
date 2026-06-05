import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import {
  Box,
  Button,
  Chip,
  Divider,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import type { TFunction } from "i18next";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ExperimentalProgressCandidate, ExperimentalProgressCategory } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { playSfx } from "../sfx";

type ExperimentalProgressReport = ReturnType<RebirthSaveEditor["getExperimentalProgressReport"]>;

interface ExperimentalCandidateTableProps {
  onCandidateChange: (candidate: ExperimentalProgressCandidate, value: boolean | number) => void;
  progressReport: ExperimentalProgressReport;
}

const categoryOrder: ExperimentalProgressCategory[] = ["questStory", "regionalEvents", "unknownProgressBits", "rawProgressValues"];
const INITIAL_CANDIDATE_ROWS = 24;

export function ExperimentalCandidateTable({ onCandidateChange, progressReport }: ExperimentalCandidateTableProps) {
  const { t } = useTranslation();
  const [activeCategory, setActiveCategory] = useState<ExperimentalProgressCategory>("questStory");
  const [expandedCategories, setExpandedCategories] = useState<Partial<Record<ExperimentalProgressCategory, boolean>>>({});
  const candidates = useMemo(
    () => progressReport.candidates.filter((candidate) => candidate.category === activeCategory),
    [activeCategory, progressReport],
  );
  const expanded = expandedCategories[activeCategory] === true;
  const visibleCandidates = useMemo(
    () => expanded ? candidates : candidates.slice(0, INITIAL_CANDIDATE_ROWS),
    [candidates, expanded],
  );
  const hiddenCandidateCount = candidates.length - visibleCandidates.length;
  const activeRange = progressReport.ranges.find((range) => range.id === activeCategory);

  return (
    <>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1}
        sx={{ alignItems: { md: "center" }, justifyContent: "space-between", mb: 1 }}
      >
        <TextField
          select
          size="small"
          label={t("experimentalProgress.candidateGroup")}
          value={activeCategory}
          onChange={(event) => {
            playSfx("select");
            setActiveCategory(event.target.value as ExperimentalProgressCategory);
          }}
          sx={{ minWidth: { xs: "100%", md: 260 } }}
        >
          {categoryOrder.map((category) => (
            <MenuItem key={category} value={category}>
              {t(`experimentalProgress.categories.${category}`)}
            </MenuItem>
          ))}
        </TextField>

        {activeRange && (
          <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap", justifyContent: { md: "flex-end" } }}>
            <Chip size="small" variant="outlined" label={activeRange.range} />
            <Chip size="small" variant="outlined" label={t("experimentalProgress.nonzero", { count: activeRange.nonZeroBytes })} />
            <Chip size="small" variant="outlined" label={t("experimentalProgress.candidates", { count: activeRange.candidateCount })} />
          </Stack>
        )}
      </Stack>

      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between", mb: 0.75 }}>
        <Typography variant="caption" color="text.secondary">
          {t("experimentalProgress.showingCandidates", { visible: visibleCandidates.length, total: candidates.length })}
        </Typography>
        {candidates.length > INITIAL_CANDIDATE_ROWS && (
          <Button
            size="small"
            variant="text"
            startIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            onClick={() => setExpandedCategories((current) => ({ ...current, [activeCategory]: !expanded }))}
          >
            {expanded ? t("experimentalProgress.showFewer") : t("experimentalProgress.showAll", { count: candidates.length })}
          </Button>
        )}
      </Stack>

      <Box sx={{ overflowX: "auto", border: "1px solid rgba(165, 231, 255, 0.12)", background: "rgba(0, 8, 24, 0.24)" }}>
        <Table size="small" sx={{ minWidth: 760 }}>
          <TableHead>
            <TableRow>
              <TableCell>{t("experimentalProgress.candidate")}</TableCell>
              <TableCell>{t("experimentalProgress.value")}</TableCell>
              <TableCell>{t("experimentalProgress.offset")}</TableCell>
              <TableCell>{t("experimentalProgress.confidence")}</TableCell>
              <TableCell>{t("experimentalProgress.nearbyKnownFields")}</TableCell>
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
                        {t("experimentalProgress.locked")}
                      </Typography>
                    )}
                  </Stack>
                </TableCell>
                <TableCell sx={{ minWidth: 140 }}>{renderEditor(candidate, onCandidateChange, t)}</TableCell>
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
                    label={t(`experimentalProgress.confidenceLevel.${candidate.confidence}`)}
                  />
                </TableCell>
                <TableCell sx={{ minWidth: 220 }}>
                  <Stack spacing={0.5} divider={<Divider flexItem />}>
                    {(candidate.nearbyLabels.length ? candidate.nearbyLabels : [t("experimentalProgress.noNearbySchemaLabel")]).map((label) => (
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
                    {t("experimentalProgress.showMore", { count: hiddenCandidateCount })}
                  </Button>
                </TableCell>
              </TableRow>
            )}
            {!candidates.length && (
              <TableRow>
                <TableCell colSpan={5}>
                  <Typography variant="body2" color="text.secondary">
                    {t("experimentalProgress.noCandidates")}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Box>
    </>
  );
}

function renderEditor(
  candidate: ExperimentalProgressCandidate,
  onChange: (candidate: ExperimentalProgressCandidate, value: boolean | number) => void,
  t: TFunction,
) {
  if (candidate.dataType === "bit") {
    return (
      <Tooltip title={candidate.editable ? "" : t("experimentalProgress.lockedUntilVerified")}>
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
            <MenuItem value="1">{t("experimentalProgress.set")}</MenuItem>
            <MenuItem value="0">{t("experimentalProgress.clear")}</MenuItem>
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
