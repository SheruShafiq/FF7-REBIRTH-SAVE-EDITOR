/**
 * Completion dashboard: progress for World Intel, chocobo stops, Queen's
 * Blood, piano, challenges, and Enemy Intel — every row deep-links into the
 * editor for that area.
 */
import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { routeForSection } from "../app/routes";
import { Badge, Icons, PageHeader, Panel, ProgressBar, Stat } from "../components/ui";
import type { CompletionGroup, DashboardSummary } from "../core/model";
import { useHints } from "../input/hints";
import { localizeDashboardLabel } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";
import "./pages-b.css";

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

  const sum = (groups: CompletionGroup[], key: "completed" | "total") => groups.reduce((a, g) => a + g[key], 0);
  const totalWorldIntel = sum(summary.worldIntel, "total");
  const completedWorldIntel = sum(summary.worldIntel, "completed");
  const totalChallenges = sum(summary.challenges, "total");
  const completedChallenges = sum(summary.challenges, "completed");
  const chocoboGroups = [summary.chocoboStops.discovered, summary.chocoboStops.repaired];
  const totalChocobo = sum(chocoboGroups, "total");
  const completedChocobo = sum(chocoboGroups, "completed");
  const qb = summary.queensBlood;
  const piano = summary.piano;
  const enemy = summary.enemyIntel;

  const localized = (group: CompletionGroup): CompletionGroup => ({ ...group, label: localizeDashboardLabel(t, group.label) });

  return (
    <div className="rb-page">
      <PageHeader
        title={t("sections.completionDashboard", "Completion")}
        badges={<Badge tone="success" icon={Icons.CircleCheck}>{t("dashboard.readOnly", "Read-only")}</Badge>}
        meta={t("dashboard.readSummary", "Read summary — nothing changes until you open an editor")}
        description={t("dashboard.mappingNote", "This dashboard reads the editor's mapped flags and records. The in-game Play Log can report 100% while Enemy Intel, challenges, quests, or Chadley prerequisites use additional state that is not mapped here yet.")}
      />

      <div className="rb-grid rb-grid--stats">
        <Stat label={t("dashboard.worldIntel")} value={completedWorldIntel} total={totalWorldIntel} tone={statTone(completedWorldIntel, totalWorldIntel)} />
        <Stat label={t("dashboard.chocoboStops")} value={completedChocobo} total={totalChocobo} tone={statTone(completedChocobo, totalChocobo)} />
        <Stat label={t("dashboard.queenBlood")} value={qb.flagged} total={qb.total} tone={statTone(qb.flagged, qb.total)} />
        <Stat label={t("dashboard.piano")} value={piano.played} total={piano.total} tone={statTone(piano.played, piano.total)} />
        <Stat label={t("sections.challenges")} value={completedChallenges} total={totalChallenges} tone={statTone(completedChallenges, totalChallenges)} />
        <Stat label={t("dashboard.enemyIntel")} value={enemy.entries} total={enemy.total} tone={statTone(enemy.entries, enemy.total)} />
      </div>

      <div className="pb-cards">
        <DashGroup title={t("dashboard.worldIntel")} completed={completedWorldIntel} total={totalWorldIntel}>
          {summary.worldIntel.map((group) => (
            <ProgressRow key={group.label} group={localized(group)} onNavigate={goToSection} />
          ))}
        </DashGroup>

        <DashGroup title={t("dashboard.chocoboStops")} completed={completedChocobo} total={totalChocobo}>
          {chocoboGroups.map((group) => (
            <ProgressRow key={group.label} group={localized(group)} onNavigate={goToSection} />
          ))}
        </DashGroup>

        <DashGroup title={t("dashboard.queenBlood")} completed={qb.flagged} total={qb.total}>
          <ProgressRow
            group={{ label: t("dashboard.playersDefeatedFlags"), completed: qb.flagged, total: qb.total, sectionId: "queen-s-blood" }}
            onNavigate={goToSection}
          />
          <p className="rb-note rb-faint">{t("dashboard.gameCounter", { count: qb.defeatedPlayers })}</p>
        </DashGroup>

        <DashGroup title={t("dashboard.piano")} completed={piano.played} total={piano.total}>
          <ProgressRow
            group={{ label: t("dashboard.piecesPlayed"), completed: piano.played, total: piano.total, sectionId: "minigames" }}
            onNavigate={goToSection}
          />
          <ProgressRow
            group={{ label: t("dashboard.rewardsClaimed"), completed: piano.rewardsClaimed, total: piano.rewardsTotal, sectionId: "minigames" }}
            onNavigate={goToSection}
          />
        </DashGroup>

        <DashGroup title={t("sections.challenges")} completed={completedChallenges} total={totalChallenges}>
          {summary.challenges.map((group) => (
            <ProgressRow key={group.label} group={group} onNavigate={goToSection} />
          ))}
        </DashGroup>

        <DashGroup title={t("dashboard.enemyIntel")} completed={enemy.entries} total={enemy.total}>
          <ProgressRow
            group={{ label: t("dashboard.entriesUnlocked"), completed: enemy.entries, total: enemy.total, sectionId: "enemy-intel" }}
            onNavigate={goToSection}
          />
          <ProgressRow
            group={{ label: t("dashboard.enemiesAssessed"), completed: enemy.assessed, total: enemy.total, sectionId: "enemy-intel" }}
            onNavigate={goToSection}
          />
        </DashGroup>
      </div>
    </div>
  );
}

function statTone(completed: number, total: number): "accent" | "success" {
  return total > 0 && completed >= total ? "success" : "accent";
}

function DashGroup({ title, completed, total, children }: { title: string; completed: number; total: number; children: ReactNode }) {
  const done = total > 0 && completed >= total;
  return (
    <Panel
      title={title}
      aside={
        <Badge tone={done ? "success" : "neutral"} icon={done ? Icons.Check : undefined}>
          {completed.toLocaleString()} / {total.toLocaleString()}
        </Badge>
      }
    >
      <ProgressBar value={completed} max={total} gold={done} />
      {children}
    </Panel>
  );
}

function ProgressRow({ group, onNavigate }: { group: CompletionGroup; onNavigate: (sectionId: string) => void }) {
  const done = group.total > 0 && group.completed >= group.total;
  return (
    <button
      type="button"
      data-nav=""
      className={`rb-meter pb-meter-link${done ? " pb-meter-link--done" : ""}`}
      onClick={() => onNavigate(group.sectionId)}
    >
      <span className="rb-meter__head">
        {done && <Icons.Check className="pb-meter-link__done" size={14} strokeWidth={2.6} aria-hidden />}
        <span className="rb-meter__label">{group.label}</span>
        <span className="rb-meter__value">{group.completed.toLocaleString()} / {group.total.toLocaleString()}</span>
      </span>
      <ProgressBar value={group.completed} max={group.total} gold={done} />
    </button>
  );
}
