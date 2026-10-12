import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { Badge, EmptyState, GameButton, Icons, PageHeader, Panel, ProgressBar, SearchField, Stat, Toolbar } from "../components/ui";
import type { ChallengeRecord } from "../domain/rebirth/RebirthSaveEditor";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";
import "./pages-b.css";

type ChallengeFilter = "all" | "complete" | "incomplete" | "recordOnly" | "flagOnly";

const filters: ChallengeFilter[] = ["all", "complete", "incomplete", "recordOnly", "flagOnly"];

export default function ChallengesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { editor } = useSave();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ChallengeFilter>("all");

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.openEditor", "Open editor") },
  ]);

  const records = useMemo(() => editor.getChallengeRecords(), [editor]);
  const summary = useMemo(() => summarizeChallenges(records), [records]);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleRecords = useMemo(
    () =>
      records.filter((record) => {
        const matchesQuery =
          !normalizedQuery ||
          record.name.toLowerCase().includes(normalizedQuery) ||
          record.type.toLowerCase().includes(normalizedQuery) ||
          record.simulator.toLowerCase().includes(normalizedQuery) ||
          `0x${record.recordIndex.toString(16)}`.includes(normalizedQuery);

        return matchesQuery && matchesFilter(record, filter);
      }),
    [filter, normalizedQuery, records],
  );
  const visibleGroups = useMemo(() => groupBySimulator(visibleRecords), [visibleRecords]);
  const allComplete = summary.total > 0 && summary.complete === summary.total;

  return (
    <div className="rb-page">
      <PageHeader
        title={t("sections.challenges", "Challenges")}
        badges={
          <Badge tone={allComplete ? "success" : "info"} icon={allComplete ? Icons.Check : undefined}>
            {summary.complete} / {summary.total} {t("challenge.playLogComplete", "Play Log Complete")}
          </Badge>
        }
        description={t("challenge.mappingNote", "Challenge completion is shown from mapped headline flags plus mapped record rows. If your in-game Play Log says complete but this page shows gaps, the missing state is likely a separate challenge or reward dependency that still needs capture evidence.")}
        meta={t("enemyIntel.visibleCount", { visible: visibleRecords.length, total: records.length })}
        actions={
          <GameButton size="sm" variant="ghost" icon={Icons.Wrench} onClick={() => navigate("/section/challenges")}>
            {t("challenge.rawFields", "Raw Fields")}
          </GameButton>
        }
      />

      <div className="rb-grid rb-grid--stats">
        <Stat label={t("challenge.playLogComplete", "Play Log Complete")} value={summary.complete} total={summary.total} tone="gold" />
        <Stat label={t("challenge.headlineFlags", "Headline Flags")} value={summary.headlineComplete} total={summary.total} />
        <Stat label={t("challenge.recordCompletions", "Record Completions")} value={summary.recordComplete} total={summary.total} />
        <Stat label={t("challenge.staleFlags", "Record Only")} value={summary.recordOnly} total={summary.total} tone={summary.recordOnly > 0 ? "warning" : "success"} />
      </div>

      <Toolbar>
        <SearchField value={query} onValueChange={setQuery} placeholder={t("editor.searchPlaceholder")} />
        <div className="rb-tabs" role="tablist">
          {filters.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              className="rb-tab"
              data-nav=""
              aria-selected={filter === value}
              onClick={() => { playSfx("tab"); setFilter(value); }}
            >
              {t(`challenge.filters.${value}`, filterLabel(value))}
            </button>
          ))}
        </div>
      </Toolbar>

      {visibleRecords.length === 0 ? (
        <Panel>
          <EmptyState icon={Icons.Search} title={t("challenge.noMatches", "No challenge records match the current search and filter.")} />
        </Panel>
      ) : (
        <div className="rb-stack">
          {visibleGroups.map((group) => (
            <Panel
              key={group.simulator}
              flush
              className="pb-flush"
              title={group.simulator}
              aside={
                <Badge tone={group.completed === group.records.length ? "success" : "neutral"} icon={group.completed === group.records.length ? Icons.Check : undefined}>
                  {group.completed} / {group.records.length}
                </Badge>
              }
            >
              {group.records.map((record) => (
                <ChallengeRow key={record.id} record={record} />
              ))}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}

function ChallengeRow({ record }: { record: ChallengeRecord }) {
  const { t } = useTranslation();

  return (
    <div className="pb-challenge-row">
      <div>
        <div className="pb-challenge-row__name">{record.name}</div>
        <div className="pb-challenge-row__meta">
          {record.type} · 0x{record.recordIndex.toString(16)}
        </div>
      </div>
      <div className="pb-challenge-row__progress">
        <ProgressBar value={record.complete ? 1 : 0} max={1} gold={record.complete} />
        <span className="pb-challenge-row__meta">
          {record.bestTimeSeconds === undefined ? t("challenge.noTime", "No time") : formatTime(record.bestTimeSeconds)}
          {record.reachedBattle > 0 ? ` · ${t("challenge.reachedBattle", "Battle")} ${record.reachedBattle}` : ""}
        </span>
      </div>
      <div className="pb-challenge-row__badges">
        <Badge tone={record.complete ? "success" : "danger"}>{record.complete ? t("challenge.complete", "Complete") : t("challenge.incomplete", "Incomplete")}</Badge>
        <Badge tone={record.headlineComplete ? "success" : "neutral"}>{t("challenge.flag", "Flag")}</Badge>
        <Badge tone={record.recordComplete ? "info" : "neutral"}>{t("challenge.record", "Record")}</Badge>
      </div>
    </div>
  );
}

function summarizeChallenges(records: ChallengeRecord[]) {
  return {
    complete: records.filter((record) => record.complete).length,
    flagOnly: records.filter((record) => record.headlineComplete && !record.recordComplete).length,
    headlineComplete: records.filter((record) => record.headlineComplete).length,
    incomplete: records.filter((record) => !record.complete).length,
    recordComplete: records.filter((record) => record.recordComplete).length,
    recordOnly: records.filter((record) => record.recordComplete && !record.headlineComplete).length,
    total: records.length,
  };
}

function groupBySimulator(records: ChallengeRecord[]) {
  const groups = new Map<string, ChallengeRecord[]>();

  for (const record of records) {
    groups.set(record.simulator, [...(groups.get(record.simulator) || []), record]);
  }

  return [...groups.entries()].map(([simulator, groupRecords]) => ({
    completed: groupRecords.filter((record) => record.complete).length,
    records: groupRecords,
    simulator,
  }));
}

function matchesFilter(record: ChallengeRecord, filter: ChallengeFilter): boolean {
  switch (filter) {
    case "complete":
      return record.complete;
    case "incomplete":
      return !record.complete;
    case "recordOnly":
      return record.recordComplete && !record.headlineComplete;
    case "flagOnly":
      return record.headlineComplete && !record.recordComplete;
    default:
      return true;
  }
}

function filterLabel(filter: ChallengeFilter): string {
  switch (filter) {
    case "complete":
      return "Complete";
    case "incomplete":
      return "Incomplete";
    case "recordOnly":
      return "Record Only";
    case "flagOnly":
      return "Flag Only";
    default:
      return "All";
  }
}

function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  return `${minutes}:${String(secs).padStart(2, "0")}`;
}
