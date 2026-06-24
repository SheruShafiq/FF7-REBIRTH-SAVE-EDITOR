import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { Chip, GameButton, PillHeader, ProgressBar, SearchField, SubHeader } from "../components/ui";
import type { ChallengeRecord } from "../domain/rebirth/RebirthSaveEditor";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";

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

  return (
    <div className="rb-page">
      <div className="rb-page__head">
        <PillHeader>{t("sections.challenges", "Challenges")}</PillHeader>
        <Chip tone={summary.complete === summary.total ? "green" : "cyan"}>
          {summary.complete} / {summary.total} {t("challenge.playLogComplete", "Play Log Complete")}
        </Chip>
      </div>

      <div className="rb-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", marginBottom: 14 }}>
        <SummaryTile label={t("challenge.playLogComplete", "Play Log Complete")} value={summary.complete} total={summary.total} gold />
        <SummaryTile label={t("challenge.headlineFlags", "Headline Flags")} value={summary.headlineComplete} total={summary.total} />
        <SummaryTile label={t("challenge.recordCompletions", "Record Completions")} value={summary.recordComplete} total={summary.total} />
        <SummaryTile label={t("challenge.staleFlags", "Record Only")} value={summary.recordOnly} total={summary.total} tone={summary.recordOnly > 0 ? "warn" : "green"} />
      </div>
      <p className="rb-muted" style={{ margin: "0 0 12px", fontSize: 12.5, maxWidth: 760 }}>
        {t("challenge.mappingNote", "Challenge completion is shown from mapped headline flags plus mapped record rows. If your in-game Play Log says complete but this page shows gaps, the missing state is likely a separate challenge or reward dependency that still needs capture evidence.")}
      </p>

      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <SearchField
          value={query}
          onValueChange={setQuery}
          placeholder={t("editor.searchPlaceholder")}
          style={{ flex: "1 1 220px", maxWidth: 360 }}
        />
        <div className="rb-tabs" style={{ margin: 0 }} role="tablist">
          {filters.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              className="rb-tab"
              data-nav=""
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
            >
              {t(`challenge.filters.${value}`, filterLabel(value))}
            </button>
          ))}
        </div>
        <GameButton size="sm" variant="ghost" onClick={() => navigate("/section/challenges")}>
          {t("challenge.rawFields", "Raw Fields")}
        </GameButton>
      </div>

      {visibleRecords.length === 0 ? (
        <p className="rb-muted" style={{ textAlign: "center", padding: 28 }}>{t("challenge.noMatches", "No challenge records match the current search and filter.")}</p>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {visibleGroups.map((group) => (
            <section key={group.simulator} className="rb-panel rb-panel--pad">
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
                <SubHeader>{group.simulator}</SubHeader>
                <Chip>{group.completed} / {group.records.length}</Chip>
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                {group.records.map((record) => (
                  <ChallengeRow key={record.id} record={record} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function ChallengeRow({ record }: { record: ChallengeRecord }) {
  const { t } = useTranslation();
  const statusTone = record.complete ? "green" : "red";

  return (
    <div
      className="rb-list-row"
      style={{
        gridTemplateColumns: "minmax(180px, 1.3fr) minmax(110px, 0.7fr) auto",
        cursor: "default",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div className="rb-list-row__name">{record.name}</div>
        <div className="rb-list-row__meta">
          {record.type} · 0x{record.recordIndex.toString(16)}
        </div>
      </div>
      <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
        <ProgressBar value={record.complete ? 1 : 0} max={1} gold={record.complete} />
        <span className="rb-faint" style={{ fontSize: 11 }}>
          {record.bestTimeSeconds === undefined ? t("challenge.noTime", "No time") : formatTime(record.bestTimeSeconds)}
          {record.reachedBattle > 0 ? ` · ${t("challenge.reachedBattle", "Battle")} ${record.reachedBattle}` : ""}
        </span>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
        <Chip tone={statusTone}>{record.complete ? t("challenge.complete", "Complete") : t("challenge.incomplete", "Incomplete")}</Chip>
        <Chip tone={record.headlineComplete ? "green" : undefined}>{t("challenge.flag", "Flag")}</Chip>
        <Chip tone={record.recordComplete ? "cyan" : undefined}>{t("challenge.record", "Record")}</Chip>
      </div>
    </div>
  );
}

function SummaryTile({ label, value, total, gold, tone }: { label: string; value: number; total: number; gold?: boolean; tone?: "cyan" | "green" | "warn" }) {
  return (
    <div className="rb-panel rb-panel--pad">
      <div className="rb-faint" style={{ fontSize: 11, marginBottom: 4 }}>{label}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 8 }}>
        <span style={{ fontSize: 22, fontWeight: 800 }}>{value}</span>
        <span className="rb-faint">/ {total}</span>
        {tone && <Chip tone={tone}>{label}</Chip>}
      </div>
      <ProgressBar value={value} max={total} gold={gold || value === total} />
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
