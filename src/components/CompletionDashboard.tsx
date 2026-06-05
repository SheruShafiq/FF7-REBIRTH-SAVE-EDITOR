import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import MusicNoteIcon from "@mui/icons-material/MusicNote";
import PestControlIcon from "@mui/icons-material/PestControl";
import SportsKabaddiIcon from "@mui/icons-material/SportsKabaddi";
import StyleIcon from "@mui/icons-material/Style";
import TravelExploreIcon from "@mui/icons-material/TravelExplore";
import { Box, Card, CardContent, Chip, LinearProgress, Stack, Tooltip, Typography } from "@mui/material";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { CompletionGroup, DashboardSummary } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { localizeDashboardLabel } from "../i18nUtils";

interface CompletionDashboardProps {
  editor: RebirthSaveEditor;
  onNavigate: (sectionId: string) => void;
}

function pct(completed: number, total: number): number {
  return total === 0 ? 0 : Math.round((completed / total) * 100);
}

function ProgressRow({
  label,
  completed,
  total,
  sectionId,
  onNavigate,
}: CompletionGroup & { onNavigate: (id: string) => void }) {
  const percent = pct(completed, total);
  const done = completed === total;

  return (
    <Box
      onClick={() => onNavigate(sectionId)}
      sx={{
        cursor: "pointer",
        px: 1.25,
        py: 0.75,
        mx: -1.25,
        position: "relative",
        transition: "background 150ms",
        "&:hover": {
          background: "linear-gradient(90deg, rgba(77, 232, 255, 0.09), rgba(0, 30, 80, 0.15))",
          "& .nav-chevron": { opacity: 1, transform: "translateX(0px)" },
        },
      }}
    >
      <Stack spacing={0.4}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          {done && <CheckCircleIcon fontSize="small" color="success" sx={{ flexShrink: 0 }} />}
          <Typography
            variant="body2"
            sx={{
              flex: 1,
              fontWeight: done ? 600 : 400,
              color: done ? "primary.main" : "rgba(220, 245, 255, 0.88)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {label}
          </Typography>
          <Chip
            size="small"
            label={`${completed} / ${total}`}
            color={done ? "success" : "default"}
            variant={done ? "filled" : "outlined"}
            sx={{ flexShrink: 0 }}
          />
          <ChevronRightIcon
            className="nav-chevron"
            fontSize="small"
            sx={{
              color: "primary.main",
              opacity: 0,
              transform: "translateX(-6px)",
              transition: "opacity 150ms, transform 150ms",
              flexShrink: 0,
            }}
          />
        </Stack>
        <Tooltip title={`${percent}%`} placement="right">
          <LinearProgress
            variant="determinate"
            value={percent}
            color={done ? "success" : "primary"}
            sx={{
              height: 3,
              borderRadius: 0,
              ...(done && {
                "& .MuiLinearProgress-bar": { boxShadow: "0 0 6px rgba(76, 175, 80, 0.55)" },
              }),
            }}
          />
        </Tooltip>
      </Stack>
    </Box>
  );
}

function DashCard({
  icon,
  title,
  children,
  headerChip,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  headerChip?: React.ReactNode;
}) {
  return (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 2 }}>
          <Box sx={{ color: "primary.main", display: "flex" }}>{icon}</Box>
          <Typography variant="overline" sx={{ fontSize: 11, letterSpacing: "0.1em", color: "primary.main" }}>
            {title}
          </Typography>
          {headerChip}
        </Stack>
        {children}
      </CardContent>
    </Card>
  );
}

export function CompletionDashboard({ editor, onNavigate }: CompletionDashboardProps) {
  const { t } = useTranslation();
  const summary: DashboardSummary = useMemo(() => editor.getDashboardSummary(), [editor]);

  const totalWorldIntel = summary.worldIntel.reduce((a, g) => a + g.total, 0);
  const completedWorldIntel = summary.worldIntel.reduce((a, g) => a + g.completed, 0);
  const worldIntelPct = pct(completedWorldIntel, totalWorldIntel);

  const totalChallenges = summary.challenges.reduce((a, g) => a + g.total, 0);
  const completedChallenges = summary.challenges.reduce((a, g) => a + g.completed, 0);

  return (
    <Box sx={{ maxWidth: 900, mx: "auto", px: 2, py: 3 }}>
      {/* ─── World Intel ─────────────────────────────────────────────────── */}
      <DashCard
        icon={<TravelExploreIcon color="primary" />}
        title={t("dashboard.worldIntel")}
        headerChip={
          <Chip
            size="small"
            label={`${completedWorldIntel} / ${totalWorldIntel} (${worldIntelPct}%)`}
            color={completedWorldIntel === totalWorldIntel ? "success" : "default"}
            variant="outlined"
          />
        }
      >
        <Stack spacing={1.25}>
          {summary.worldIntel.map((group) => (
            <ProgressRow key={group.label} {...group} label={localizeDashboardLabel(t, group.label)} onNavigate={onNavigate} />
          ))}
        </Stack>
      </DashCard>

      {/* ─── Chocobo Stops ───────────────────────────────────────────────── */}
      <DashCard icon={<TravelExploreIcon color="warning" />} title={t("dashboard.chocoboStops")}>
        <Stack spacing={1.25}>
          <ProgressRow {...summary.chocoboStops.discovered} label={localizeDashboardLabel(t, summary.chocoboStops.discovered.label)} onNavigate={onNavigate} />
          <ProgressRow {...summary.chocoboStops.repaired} label={localizeDashboardLabel(t, summary.chocoboStops.repaired.label)} onNavigate={onNavigate} />
        </Stack>
      </DashCard>

      {/* ─── Queen's Blood ───────────────────────────────────────────────── */}
      <DashCard
        icon={<StyleIcon color="secondary" />}
        title={t("dashboard.queenBlood")}
        headerChip={
          <Chip
            size="small"
            label={t("dashboard.playersFlagged", { flagged: summary.queensBlood.flagged, total: summary.queensBlood.total })}
            variant="outlined"
          />
        }
      >
        <Stack spacing={1.25}>
          <ProgressRow
            label={t("dashboard.playersDefeatedFlags")}
            completed={summary.queensBlood.flagged}
            total={summary.queensBlood.total}
            sectionId="queen-s-blood"
            onNavigate={onNavigate}
          />
          <Typography variant="caption" color="text.secondary">
            {t("dashboard.gameCounter", { count: summary.queensBlood.defeatedPlayers })}
          </Typography>
        </Stack>
      </DashCard>

      {/* ─── Piano ───────────────────────────────────────────────────────── */}
      <DashCard
        icon={<MusicNoteIcon color="info" />}
        title={t("dashboard.piano")}
        headerChip={
          <Chip
            size="small"
            label={t("dashboard.played", { played: summary.piano.played, total: summary.piano.total })}
            variant="outlined"
          />
        }
      >
        <Stack spacing={1.25}>
          <ProgressRow
            label={t("dashboard.piecesPlayed")}
            completed={summary.piano.played}
            total={summary.piano.total}
            sectionId="minigames"
            onNavigate={onNavigate}
          />
          <ProgressRow
            label={t("dashboard.rewardsClaimed")}
            completed={summary.piano.rewardsClaimed}
            total={summary.piano.rewardsTotal}
            sectionId="minigames"
            onNavigate={onNavigate}
          />
        </Stack>
      </DashCard>

      {/* ─── Challenges ──────────────────────────────────────────────────── */}
      <DashCard
        icon={<SportsKabaddiIcon color="error" />}
        title={t("sections.challenges")}
        headerChip={
          <Chip
            size="small"
            label={`${completedChallenges} / ${totalChallenges}`}
            color={completedChallenges === totalChallenges ? "success" : "default"}
            variant="outlined"
          />
        }
      >
        <Stack spacing={1.25}>
          {summary.challenges.map((group) => (
            <ProgressRow key={group.label} {...group} onNavigate={onNavigate} />
          ))}
        </Stack>
      </DashCard>

      {/* ─── Enemy Intel ─────────────────────────────────────────────────── */}
      <DashCard
        icon={<PestControlIcon color="warning" />}
        title={t("dashboard.enemyIntel")}
        headerChip={
          <Chip
            size="small"
            label={t("dashboard.totalEntries", { entries: summary.enemyIntel.entries, total: summary.enemyIntel.total })}
            variant="outlined"
          />
        }
      >
        <Stack spacing={1.25}>
          <ProgressRow
            label={t("dashboard.entriesUnlocked")}
            completed={summary.enemyIntel.entries}
            total={summary.enemyIntel.total}
            sectionId="enemy-intel"
            onNavigate={onNavigate}
          />
          <ProgressRow
            label={t("dashboard.enemiesAssessed")}
            completed={summary.enemyIntel.assessed}
            total={summary.enemyIntel.total}
            sectionId="enemy-intel"
            onNavigate={onNavigate}
          />
        </Stack>
      </DashCard>
    </Box>
  );
}
