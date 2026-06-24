/**
 * Completion dashboard: progress for World Intel, chocobo stops, Queen's
 * Blood, piano, challenges, and Enemy Intel — every row deep-links into the
 * editor for that area.
 */
import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { routeForSection } from "../app/routes";
import { Chip, PillHeader, ProgressBar, SubHeader } from "../components/ui";
import type { CompletionGroup, DashboardSummary } from "../core/model";
import { useHints } from "../input/hints";
import { localizeDashboardLabel } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";

// Dashboard summary uses legacy/region section ids; map them to real routes.
const SECTION_ALIASES: Record<string, string> = {
  "queen-s-blood": "/mini-games",
  "queens-blood": "/mini-games",
  minigames: "/mini-games",
  "world-intel": "/events",
  "world-explorer": "/events",
};

export default function CompletionPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { editor } = useSave();
  const summary: DashboardSummary = useMemo(() => editor.getDashboardSummary(), [editor]);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.openEditor", "Open editor") },
  ]);

  function goToSection(sectionId: string): void {
    playSfx("select");
    const alias = SECTION_ALIASES[sectionId];
    if (alias) {
      navigate(alias);
      return;
    }
    navigate(routeForSection(sectionId)?.path ?? "/completion");
  }

  const totalWorldIntel = summary.worldIntel.reduce((a, g) => a + g.total, 0);
  const completedWorldIntel = summary.worldIntel.reduce((a, g) => a + g.completed, 0);
  const totalChallenges = summary.challenges.reduce((a, g) => a + g.total, 0);
  const completedChallenges = summary.challenges.reduce((a, g) => a + g.completed, 0);

  return (
    <div className="rb-page">
      <div className="rb-page__head">
        <PillHeader>{t("sections.completionDashboard", "Completion")}</PillHeader>
        <Chip tone="green">✓ {t("dashboard.readSummary", "Read summary — nothing changes until you open an editor")}</Chip>
      </div>
      <p className="rb-muted" style={{ margin: "0 0 14px", fontSize: 12.5, maxWidth: 760 }}>
        {t("dashboard.mappingNote", "This dashboard reads the editor's mapped flags and records. The in-game Play Log can report 100% while Enemy Intel, challenges, quests, or Chadley prerequisites use additional state that is not mapped here yet.")}
      </p>

      <div className="rb-grid">
        <DashGroup
          title={t("dashboard.worldIntel")}
          chip={`${completedWorldIntel} / ${totalWorldIntel}`}
          done={completedWorldIntel === totalWorldIntel}
        >
          {summary.worldIntel.map((group) => (
            <ProgressRow key={group.label} group={{ ...group, label: localizeDashboardLabel(t, group.label) }} onNavigate={goToSection} />
          ))}
        </DashGroup>

        <DashGroup title={t("dashboard.chocoboStops")}>
          <ProgressRow group={{ ...summary.chocoboStops.discovered, label: localizeDashboardLabel(t, summary.chocoboStops.discovered.label) }} onNavigate={goToSection} />
          <ProgressRow group={{ ...summary.chocoboStops.repaired, label: localizeDashboardLabel(t, summary.chocoboStops.repaired.label) }} onNavigate={goToSection} />
        </DashGroup>

        <DashGroup
          title={t("dashboard.queenBlood")}
          chip={t("dashboard.playersFlagged", { flagged: summary.queensBlood.flagged, total: summary.queensBlood.total })}
        >
          <ProgressRow
            group={{
              label: t("dashboard.playersDefeatedFlags"),
              completed: summary.queensBlood.flagged,
              total: summary.queensBlood.total,
              sectionId: "queen-s-blood",
            }}
            onNavigate={goToSection}
          />
          <span className="rb-faint" style={{ fontSize: 11.5 }}>
            {t("dashboard.gameCounter", { count: summary.queensBlood.defeatedPlayers })}
          </span>
        </DashGroup>

        <DashGroup title={t("dashboard.piano")} chip={t("dashboard.played", { played: summary.piano.played, total: summary.piano.total })}>
          <ProgressRow
            group={{ label: t("dashboard.piecesPlayed"), completed: summary.piano.played, total: summary.piano.total, sectionId: "minigames" }}
            onNavigate={goToSection}
          />
          <ProgressRow
            group={{ label: t("dashboard.rewardsClaimed"), completed: summary.piano.rewardsClaimed, total: summary.piano.rewardsTotal, sectionId: "minigames" }}
            onNavigate={goToSection}
          />
        </DashGroup>

        <DashGroup
          title={t("sections.challenges")}
          chip={`${completedChallenges} / ${totalChallenges}`}
          done={completedChallenges === totalChallenges}
        >
          {summary.challenges.map((group) => (
            <ProgressRow key={group.label} group={group} onNavigate={goToSection} />
          ))}
        </DashGroup>

        <DashGroup
          title={t("dashboard.enemyIntel")}
          chip={t("dashboard.totalEntries", { entries: summary.enemyIntel.entries, total: summary.enemyIntel.total })}
        >
          <ProgressRow
            group={{ label: t("dashboard.entriesUnlocked"), completed: summary.enemyIntel.entries, total: summary.enemyIntel.total, sectionId: "enemy-intel" }}
            onNavigate={goToSection}
          />
          <ProgressRow
            group={{ label: t("dashboard.enemiesAssessed"), completed: summary.enemyIntel.assessed, total: summary.enemyIntel.total, sectionId: "enemy-intel" }}
            onNavigate={goToSection}
          />
        </DashGroup>
      </div>
    </div>
  );
}

function DashGroup({ title, chip, done, children }: { title: string; chip?: string; done?: boolean; children: ReactNode }) {
  return (
    <div className="rb-panel rb-panel--pad">
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <SubHeader>{title}</SubHeader>
        {chip && <Chip tone={done ? "green" : undefined}>{chip}</Chip>}
      </div>
      <div style={{ display: "grid", gap: 10 }}>{children}</div>
    </div>
  );
}

function ProgressRow({ group, onNavigate }: { group: CompletionGroup; onNavigate: (sectionId: string) => void }) {
  const done = group.completed === group.total;
  return (
    <button
      type="button"
      data-nav=""
      onClick={() => onNavigate(group.sectionId)}
      style={{
        display: "grid",
        gap: 5,
        background: "transparent",
        border: "none",
        padding: "2px 4px",
        cursor: "pointer",
        textAlign: "left",
        color: "inherit",
        font: "inherit",
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {done && <span style={{ color: "var(--rb-green)", fontSize: 12 }}>✦</span>}
        <span style={{ flex: 1, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: done ? 700 : 400 }}>
          {group.label}
        </span>
        <span className="rb-faint" style={{ fontSize: 11.5, flexShrink: 0 }}>{group.completed} / {group.total}</span>
      </span>
      <ProgressBar value={group.completed} max={group.total} gold={done} />
    </button>
  );
}
