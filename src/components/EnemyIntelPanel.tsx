import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import PestControlIcon from "@mui/icons-material/PestControl";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import VisibilityIcon from "@mui/icons-material/Visibility";
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  LinearProgress,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { memo, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { assetPath } from "../core/assets";
import type {
  EnemyIntelFlagKey,
  EnemyIntelRecord,
  EnemyIntelState,
  RebirthSaveEditor,
} from "../domain/rebirth/RebirthSaveEditor";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";

type EnemyIntelFilter = "all" | "assessed" | "combat" | "missing" | "needsAssess";
type BulkAction = "assessed" | "clear" | "entry";

interface EnemyIntelPanelProps {
  editor: RebirthSaveEditor;
  onChange: () => void;
  query: string;
}

const combatFlags: Array<{ key: EnemyIntelFlagKey; labelKey: string }> = [
  { key: "staggered", labelKey: "enemyIntel.fields.staggered" },
  { key: "limitBreakLanded", labelKey: "enemyIntel.fields.limitBreakLanded" },
  { key: "partCrippled", labelKey: "enemyIntel.fields.partCrippled" },
  { key: "skillLearned", labelKey: "enemyIntel.fields.skillLearned" },
];

export function EnemyIntelPanel({ editor, onChange, query }: EnemyIntelPanelProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [revision, setRevision] = useState(0);
  const [filter, setFilter] = useState<EnemyIntelFilter>("all");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [pendingBulk, setPendingBulk] = useState<{ action: BulkAction; count: number } | null>(null);

  const records = useMemo(() => {
    void revision;
    return editor.getEnemyIntelRecords();
  }, [editor, revision]);
  const summary = useMemo(() => summarizeEnemyIntel(records), [records]);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleRecords = useMemo(
    () =>
      records.filter((record) => {
        const matchesQuery =
          !normalizedQuery ||
          record.label.toLowerCase().includes(normalizedQuery) ||
          record.name.toLowerCase().includes(normalizedQuery) ||
          record.number.includes(normalizedQuery) ||
          String(record.index).includes(normalizedQuery);

        return matchesQuery && matchesEnemyIntelFilter(record, filter);
      }),
    [filter, normalizedQuery, records],
  );

  // Derive the effective selection instead of syncing state in an effect:
  // fall back to the first visible record when the explicit selection is
  // filtered out, without triggering a cascading re-render.
  const selected = visibleRecords.find((record) => record.index === selectedIndex)
    ?? visibleRecords[0]
    ?? records.find((record) => record.index === selectedIndex)
    ?? records[0]
    ?? null;

  function commitChange(): void {
    setRevision((value) => value + 1);
    onChange();
  }

  const handleSelectRecord = useCallback((index: number) => {
    playSfx("nav");
    setSelectedIndex(index);
  }, []);

  function handleStateChange(record: EnemyIntelRecord, state: EnemyIntelState): void {
    playSfx(state === "missing" ? "clear" : "confirm");
    editor.setEnemyIntelState(record.index, state);
    commitChange();
  }

  function handleFlagChange(record: EnemyIntelRecord, flagKey: EnemyIntelFlagKey, checked: boolean): void {
    playSfx(checked ? "toggle_on" : "toggle_off");
    editor.setEnemyIntelFlag(record.index, flagKey, checked);
    commitChange();
  }

  function handleDefeatedChange(record: EnemyIntelRecord, value: string): void {
    const next = Number(value);
    playSfx(next >= record.defeated ? "value_up" : "value_down");
    editor.setEnemyDefeatedCount(record.index, next);
    commitChange();
  }

  function requestBulk(action: BulkAction): void {
    if (visibleRecords.length === 0) {
      toast.info(t("enemyIntel.noVisibleRecords"));
      return;
    }

    playSfx("modal_open");
    setPendingBulk({ action, count: visibleRecords.length });
  }

  function applyPendingBulk(): void {
    if (!pendingBulk) {
      return;
    }

    const changed = editor.applyEnemyIntelBulk(visibleRecords.map((record) => record.index), pendingBulk.action);
    playSfx(pendingBulk.action === "clear" ? "clear" : "confirm");
    toast.success(t("enemyIntel.bulkApplied", { count: changed }));
    setPendingBulk(null);
    commitChange();
  }

  return (
    <Stack spacing={2.25}>
      <Box
        sx={{
          position: "relative",
          overflow: "hidden",
          border: "1px solid rgba(165, 231, 255, 0.2)",
          background: [
            "linear-gradient(100deg, rgba(0, 16, 45, 0.94), rgba(0, 7, 22, 0.92) 58%, rgba(0, 0, 0, 0.74))",
            `url(${assetPath("game-assets/sections/enemy-intel.png")}) right center / auto 118% no-repeat`,
          ].join(", "),
          px: { xs: 2, md: 2.5 },
          py: { xs: 2, md: 2.25 },
          minHeight: 170,
        }}
      >
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(90deg, rgba(0, 8, 24, 0.96), rgba(0, 8, 24, 0.76) 48%, rgba(0, 8, 24, 0.18))",
          }}
        />
        <Stack spacing={2} sx={{ position: "relative", maxWidth: 760 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
            <PestControlIcon color="warning" fontSize="small" />
            <Typography variant="overline" sx={{ color: "primary.main" }}>
              {t("enemyIntel.registry")}
            </Typography>
            <Chip
              size="small"
              label={t("enemyIntel.visibleCount", { visible: visibleRecords.length, total: records.length })}
              variant="outlined"
            />
          </Stack>
          <Typography variant="h5" sx={{ lineHeight: 1.08 }}>
            {t("enemyIntel.headline")}
          </Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, minmax(0, 1fr))" }, gap: 1 }}>
            <SummaryTile label={t("enemyIntel.entries")} value={summary.entries} total={summary.total} />
            <SummaryTile label={t("enemyIntel.assessed")} value={summary.assessed} total={summary.total} tone="success" />
            <SummaryTile label={t("enemyIntel.needsAssess")} value={summary.needsAssess} total={summary.total} tone="warning" />
            <SummaryTile label={t("enemyIntel.missing")} value={summary.missing} total={summary.total} tone="muted" />
          </Box>
        </Stack>
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", xl: "minmax(420px, 1fr) minmax(360px, 440px)" },
          gap: 2,
          alignItems: "start",
        }}
      >
        <Stack spacing={1.5} sx={{ minWidth: 0 }}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "auto auto" },
              gap: 1.25,
              alignItems: "center",
            }}
          >
            <ToggleButtonGroup
              exclusive
              size="small"
              value={filter}
              onChange={(_event, value) => {
                if (!value) return;
                playSfx("tab");
                setFilter(value as EnemyIntelFilter);
              }}
              sx={{ minWidth: 0, overflowX: "auto" }}
            >
              <ToggleButton value="all">{t("enemyIntel.filters.all")}</ToggleButton>
              <ToggleButton value="needsAssess">{t("enemyIntel.filters.needsAssess")}</ToggleButton>
              <ToggleButton value="assessed">{t("enemyIntel.filters.assessed")}</ToggleButton>
              <ToggleButton value="missing">{t("enemyIntel.filters.missing")}</ToggleButton>
              <ToggleButton value="combat">{t("enemyIntel.filters.combat")}</ToggleButton>
            </ToggleButtonGroup>

            <Stack direction="row" spacing={1} sx={{ justifyContent: { xs: "stretch", lg: "flex-end" }, flexWrap: "wrap" }}>
              <Button
                size="small"
                variant="outlined"
                startIcon={<FormatListBulletedIcon />}
                onClick={() => requestBulk("entry")}
              >
                {t("enemyIntel.unlockFiltered")}
              </Button>
              <Button
                size="small"
                variant="contained"
                startIcon={<DoneAllIcon />}
                onClick={() => requestBulk("assessed")}
              >
                {t("enemyIntel.assessFiltered")}
              </Button>
              <Button
                size="small"
                color="error"
                variant="outlined"
                startIcon={<RestartAltIcon />}
                onClick={() => requestBulk("clear")}
              >
                {t("enemyIntel.clearFiltered")}
              </Button>
            </Stack>
          </Box>

          <Box
            sx={{
              display: "grid",
              gap: 0.75,
              maxHeight: { xs: "none", xl: "calc(100vh - 386px)" },
              minHeight: 320,
              overflowY: "auto",
              pr: { xl: 0.5 },
              "&::-webkit-scrollbar": { width: 6 },
              "&::-webkit-scrollbar-track": { background: "transparent" },
              "&::-webkit-scrollbar-thumb": { background: "rgba(130, 244, 255, 0.18)", borderRadius: 3 },
            }}
          >
            {visibleRecords.map((record) => (
              <EnemyIntelRow
                key={record.index}
                record={record}
                selected={selected?.index === record.index}
                onSelect={handleSelectRecord}
              />
            ))}
            {visibleRecords.length === 0 && (
              <Box
                sx={{
                  border: "1px solid rgba(165, 231, 255, 0.12)",
                  background: "rgba(0, 0, 0, 0.26)",
                  minHeight: 180,
                  display: "grid",
                  placeItems: "center",
                  textAlign: "center",
                  px: 2,
                }}
              >
                <Stack spacing={1} sx={{ alignItems: "center" }}>
                  <InfoOutlinedIcon color="primary" />
                  <Typography variant="body2" color="text.secondary">
                    {t("enemyIntel.noMatches")}
                  </Typography>
                </Stack>
              </Box>
            )}
          </Box>
        </Stack>

        <Box sx={{ position: { xl: "sticky" }, top: { xl: 18 }, minWidth: 0 }}>
          {selected ? (
            <EnemyIntelDetails
              record={selected}
              onDefeatedChange={handleDefeatedChange}
              onFlagChange={handleFlagChange}
              onStateChange={handleStateChange}
            />
          ) : (
            <Typography variant="body2" color="text.secondary">
              {t("enemyIntel.noSelection")}
            </Typography>
          )}
        </Box>
      </Box>

      <Dialog open={!!pendingBulk} onClose={() => setPendingBulk(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{t(`enemyIntel.bulk.${pendingBulk?.action ?? "entry"}.title`)}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {t(`enemyIntel.bulk.${pendingBulk?.action ?? "entry"}.body`, { count: pendingBulk?.count ?? 0 })}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { playSfx("cancel"); setPendingBulk(null); }}>{t("common.cancel")}</Button>
          <Button color={pendingBulk?.action === "clear" ? "error" : "primary"} variant="contained" onClick={applyPendingBulk}>
            {t("common.apply")}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function SummaryTile({
  label,
  total,
  value,
  tone = "primary",
}: {
  label: string;
  tone?: "muted" | "primary" | "success" | "warning";
  total: number;
  value: number;
}) {
  const percent = total === 0 ? 0 : Math.round((value / total) * 100);
  const color = tone === "success" ? "success.main" : tone === "warning" ? "warning.main" : tone === "muted" ? "text.secondary" : "primary.main";

  return (
    <Box
      sx={{
        border: "1px solid rgba(165, 231, 255, 0.14)",
        background: "rgba(0, 0, 0, 0.3)",
        px: 1.25,
        py: 1,
        minHeight: 76,
      }}
    >
      <Typography variant="caption" sx={{ color: "rgba(220, 245, 255, 0.6)", display: "block" }}>
        {label}
      </Typography>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: "baseline", mt: 0.4 }}>
        <Typography variant="h5" sx={{ color, lineHeight: 1 }}>
          {value}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          / {total}
        </Typography>
      </Stack>
      <LinearProgress variant="determinate" value={percent} color={tone === "success" ? "success" : "primary"} sx={{ mt: 0.9 }} />
    </Box>
  );
}

const EnemyIntelRow = memo(function EnemyIntelRow({
  onSelect,
  record,
  selected,
}: {
  onSelect: (index: number) => void;
  record: EnemyIntelRecord;
  selected: boolean;
}) {
  const { t } = useTranslation();

  return (
    <Box
      component="button"
      type="button"
      onClick={() => onSelect(record.index)}
      data-testid={`enemy-intel-row-${record.number}`}
      sx={{
        width: "100%",
        minHeight: 66,
        display: "grid",
        gridTemplateColumns: "56px minmax(0, 1fr) auto",
        gap: 1.25,
        alignItems: "center",
        textAlign: "left",
        color: "inherit",
        border: "1px solid",
        borderColor: selected ? "rgba(130, 244, 255, 0.72)" : "rgba(165, 231, 255, 0.12)",
        background: selected
          ? "linear-gradient(90deg, rgba(77, 232, 255, 0.22), rgba(0, 92, 210, 0.28), rgba(0, 0, 0, 0.22))"
          : "rgba(0, 8, 24, 0.44)",
        boxShadow: selected ? "0 0 18px rgba(77, 232, 255, 0.16)" : "none",
        px: 1.25,
        py: 0.9,
        cursor: "pointer",
        font: "inherit",
        "&:hover": {
          borderColor: "rgba(130, 244, 255, 0.45)",
          background: "linear-gradient(90deg, rgba(0, 20, 54, 0.76), rgba(0, 58, 132, 0.24), rgba(0, 0, 0, 0.16))",
        },
      }}
    >
      <Typography
        variant="caption"
        sx={{
          color: selected ? "primary.main" : "rgba(220, 245, 255, 0.46)",
          fontFamily: '"Cascadia Mono", "Consolas", monospace',
          textAlign: "right",
        }}
      >
        #{record.number}
      </Typography>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.2 }}>
          {record.name}
        </Typography>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", flexWrap: "wrap", mt: 0.5 }}>
          <StateChip record={record} />
          {record.defeated > 0 && <Chip size="small" variant="outlined" label={t("enemyIntel.defeatedShort", { count: record.defeated })} />}
          {record.hasCombatNotes && <Chip size="small" color="secondary" variant="outlined" label={t("enemyIntel.combatNotes")} />}
        </Stack>
      </Box>
      <Tooltip title={stateTooltip(record, t)}>
        <Box sx={{ display: "flex", color: record.state === "assessed" ? "success.main" : record.state === "entry" ? "primary.main" : "text.secondary" }}>
          {record.state === "assessed" ? <CheckCircleIcon fontSize="small" /> : record.state === "entry" ? <VisibilityIcon fontSize="small" /> : <RadioButtonUncheckedIcon fontSize="small" />}
        </Box>
      </Tooltip>
    </Box>
  );
});

function EnemyIntelDetails({
  onDefeatedChange,
  onFlagChange,
  onStateChange,
  record,
}: {
  onDefeatedChange: (record: EnemyIntelRecord, value: string) => void;
  onFlagChange: (record: EnemyIntelRecord, flagKey: EnemyIntelFlagKey, checked: boolean) => void;
  onStateChange: (record: EnemyIntelRecord, state: EnemyIntelState) => void;
  record: EnemyIntelRecord;
}) {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        border: "1px solid rgba(165, 231, 255, 0.18)",
        background: "linear-gradient(160deg, rgba(0, 18, 50, 0.86), rgba(0, 5, 18, 0.94))",
        p: 2,
        minWidth: 0,
      }}
    >
      <Stack spacing={1.75}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
          <Box
            sx={{
              width: 48,
              height: 48,
              display: "grid",
              placeItems: "center",
              border: "1px solid rgba(165, 231, 255, 0.22)",
              background: "rgba(0, 0, 0, 0.32)",
              color: "primary.main",
              flexShrink: 0,
            }}
          >
            <PestControlIcon />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary">
              {t("enemyIntel.enemyNumber", { number: record.number })}
            </Typography>
            <Typography variant="h6" sx={{ lineHeight: 1.12, overflowWrap: "anywhere" }}>
              {record.name}
            </Typography>
          </Box>
        </Stack>

        <Divider />

        <Box>
          <Typography variant="overline" sx={{ color: "primary.main", display: "block", mb: 1 }}>
            {t("enemyIntel.currentState")}
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={record.state}
            onChange={(_event, value) => {
              if (value) {
                onStateChange(record, value as EnemyIntelState);
              }
            }}
            sx={{ width: "100%", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}
          >
            <ToggleButton value="missing">{t("enemyIntel.states.missing")}</ToggleButton>
            <ToggleButton value="entry">{t("enemyIntel.states.entry")}</ToggleButton>
            <ToggleButton value="assessed">{t("enemyIntel.states.assessed")}</ToggleButton>
          </ToggleButtonGroup>
        </Box>

        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} sx={{ alignItems: { sm: "center" } }}>
          <TextField
            size="small"
            type="number"
            label={t("enemyIntel.fields.defeated")}
            value={record.defeated}
            sx={{ width: { xs: "100%", sm: 160 } }}
            slotProps={{
              htmlInput: {
                min: 0,
                max: 9999,
                step: 1,
              },
            }}
            onChange={(event) => onDefeatedChange(record, event.target.value)}
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <StateMeaning record={record} />
          </Box>
        </Stack>

        <Box>
          <Typography variant="overline" sx={{ color: "primary.main", display: "block", mb: 0.5 }}>
            {t("enemyIntel.combatNotes")}
          </Typography>
          <Box sx={{ display: "grid", gap: 0.5 }}>
            {combatFlags.map((flag) => (
              <FormControlLabel
                key={flag.key}
                control={
                  <Checkbox
                    size="small"
                    checked={Boolean(record[flag.key])}
                    onChange={(event) => onFlagChange(record, flag.key, event.target.checked)}
                  />
                }
                label={t(flag.labelKey)}
              />
            ))}
          </Box>
        </Box>
      </Stack>
    </Box>
  );
}

function StateChip({ record }: { record: EnemyIntelRecord }) {
  const { t } = useTranslation();

  if (record.state === "assessed") {
    return <Chip size="small" color="success" label={t("enemyIntel.states.assessed")} />;
  }

  if (record.state === "entry") {
    return <Chip size="small" color="primary" variant="outlined" label={t("enemyIntel.states.entry")} />;
  }

  return <Chip size="small" variant="outlined" label={t("enemyIntel.states.missing")} />;
}

function StateMeaning({ record }: { record: EnemyIntelRecord }) {
  const { t } = useTranslation();

  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", color: "rgba(220, 245, 255, 0.7)" }}>
      <InfoOutlinedIcon sx={{ fontSize: 17, color: "primary.main", flexShrink: 0 }} />
      <Typography variant="caption">{stateTooltip(record, t)}</Typography>
    </Stack>
  );
}

function summarizeEnemyIntel(records: EnemyIntelRecord[]) {
  return records.reduce(
    (summary, record) => {
      summary.total += 1;
      if (record.entry) summary.entries += 1;
      if (record.assessed) summary.assessed += 1;
      if (record.entry && !record.assessed) summary.needsAssess += 1;
      if (!record.entry && !record.assessed) summary.missing += 1;
      return summary;
    },
    { assessed: 0, entries: 0, missing: 0, needsAssess: 0, total: 0 },
  );
}

function matchesEnemyIntelFilter(record: EnemyIntelRecord, filter: EnemyIntelFilter): boolean {
  switch (filter) {
    case "assessed":
      return record.assessed;
    case "combat":
      return record.hasCombatNotes;
    case "missing":
      return !record.entry && !record.assessed;
    case "needsAssess":
      return record.entry && !record.assessed;
    default:
      return true;
  }
}

function stateTooltip(record: EnemyIntelRecord, t: ReturnType<typeof useTranslation>["t"]): string {
  if (record.state === "assessed") {
    return t("enemyIntel.stateMeaning.assessed");
  }

  if (record.state === "entry") {
    return t("enemyIntel.stateMeaning.entry");
  }

  return t("enemyIntel.stateMeaning.missing");
}
