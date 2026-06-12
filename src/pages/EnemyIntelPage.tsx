/**
 * Enemy Intel registry — same flows as the proven panel (filters, batch
 * unlock/assess/clear with confirm, per-enemy state + combat notes), reskinned
 * to the in-game pattern: hero summary, virtualized record list, sticky
 * detail panel with toggle rows.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Chip, DialogShell, GameButton, NumberRow, PillHeader, ProgressBar, SearchField, SubHeader, ToggleRow, VirtualList } from "../components/ui";
import { assetPath } from "../core/assets";
import type {
  EnemyIntelFlagKey,
  EnemyIntelRecord,
  EnemyIntelState,
} from "../domain/rebirth/RebirthSaveEditor";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";

type EnemyIntelFilter = "all" | "assessed" | "combat" | "missing" | "needsAssess";
type BulkAction = "assessed" | "clear" | "entry";

const FILTERS: EnemyIntelFilter[] = ["all", "needsAssess", "assessed", "missing", "combat"];

const combatFlags: Array<{ key: EnemyIntelFlagKey; labelKey: string }> = [
  { key: "staggered", labelKey: "enemyIntel.fields.staggered" },
  { key: "limitBreakLanded", labelKey: "enemyIntel.fields.limitBreakLanded" },
  { key: "partCrippled", labelKey: "enemyIntel.fields.partCrippled" },
  { key: "skillLearned", labelKey: "enemyIntel.fields.skillLearned" },
];

export default function EnemyIntelPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { editor, notifyChange } = useSave();
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<EnemyIntelFilter>("all");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [pendingBulk, setPendingBulk] = useState<{ action: BulkAction; count: number } | null>(null);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.selectEnemy", "Select enemy") },
    { action: "adjust", label: t("hints.adjust", "Change value") },
  ]);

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

  const selected = visibleRecords.find((record) => record.index === selectedIndex)
    ?? visibleRecords[0]
    ?? records.find((record) => record.index === selectedIndex)
    ?? records[0]
    ?? null;

  function commitChange(): void {
    setRevision((value) => value + 1);
    notifyChange();
  }

  function handleStateChange(record: EnemyIntelRecord, state: EnemyIntelState): void {
    playSfx(state === "missing" ? "clear" : "confirm");
    editor.setEnemyIntelState(record.index, state);
    commitChange();
  }

  function handleFlagChange(record: EnemyIntelRecord, flagKey: EnemyIntelFlagKey, checked: boolean): void {
    editor.setEnemyIntelFlag(record.index, flagKey, checked);
    commitChange();
  }

  function requestBulk(action: BulkAction): void {
    if (visibleRecords.length === 0) {
      toast.info(t("enemyIntel.noVisibleRecords"));
      return;
    }
    setPendingBulk({ action, count: visibleRecords.length });
  }

  function applyPendingBulk(): void {
    if (!pendingBulk) return;
    const changed = editor.applyEnemyIntelBulk(visibleRecords.map((record) => record.index), pendingBulk.action);
    playSfx(pendingBulk.action === "clear" ? "clear" : "confirm");
    toast.success(t("enemyIntel.bulkApplied", { count: changed }));
    setPendingBulk(null);
    commitChange();
  }

  return (
    <div className="rb-page">
      {/* Hero summary with the enemy-intel section art */}
      <div
        className="rb-panel"
        style={{
          position: "relative",
          overflow: "hidden",
          padding: "16px 20px",
          marginBottom: 16,
          background: [
            "linear-gradient(90deg, rgba(0, 8, 24, 0.95), rgba(0, 8, 24, 0.74) 48%, rgba(0, 8, 24, 0.25))",
            `url(${assetPath("game-assets/sections/enemy-intel.png")}) right center / auto 130% no-repeat`,
            "rgba(0, 8, 24, 0.9)",
          ].join(", "),
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
          <PillHeader>{t("sections.enemyIntel", "Enemy Intel")}</PillHeader>
          <Chip tone="cyan">{t("enemyIntel.visibleCount", { visible: visibleRecords.length, total: records.length })}</Chip>
        </div>
        <p className="rb-muted" style={{ margin: "0 0 14px", maxWidth: 680, fontSize: 13 }}>{t("enemyIntel.headline")}</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10, maxWidth: 720 }}>
          <SummaryTile label={t("enemyIntel.entries")} value={summary.entries} total={summary.total} />
          <SummaryTile label={t("enemyIntel.assessed")} value={summary.assessed} total={summary.total} gold />
          <SummaryTile label={t("enemyIntel.needsAssess")} value={summary.needsAssess} total={summary.total} />
          <SummaryTile label={t("enemyIntel.missing")} value={summary.missing} total={summary.total} />
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <SearchField
          value={query}
          onValueChange={setQuery}
          placeholder={t("editor.searchPlaceholder")}
          style={{ flex: "1 1 220px", maxWidth: 340 }}
        />
        <div className="rb-tabs" style={{ margin: 0 }} role="tablist">
          {FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              className="rb-tab"
              data-nav=""
              aria-selected={filter === value}
              onClick={() => { playSfx("tab"); setFilter(value); }}
            >
              {t(`enemyIntel.filters.${value}`)}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginLeft: "auto" }}>
          <GameButton size="sm" description={t("enemyIntel.bulk.entry.body", { count: visibleRecords.length })} onClick={() => requestBulk("entry")}>
            {t("enemyIntel.unlockFiltered")}
          </GameButton>
          <GameButton size="sm" variant="primary" description={t("enemyIntel.bulk.assessed.body", { count: visibleRecords.length })} onClick={() => requestBulk("assessed")}>
            {t("enemyIntel.assessFiltered")}
          </GameButton>
          <GameButton size="sm" variant="danger" description={t("enemyIntel.bulk.clear.body", { count: visibleRecords.length })} onClick={() => requestBulk("clear")}>
            {t("enemyIntel.clearFiltered")}
          </GameButton>
        </div>
      </div>

      <div className="rb-split" style={{ gridTemplateColumns: "minmax(280px, 1fr) minmax(320px, 420px)" }}>
        <div>
          {visibleRecords.length === 0 ? (
            <p className="rb-muted" style={{ textAlign: "center", padding: 28 }}>{t("enemyIntel.noMatches")}</p>
          ) : (
            <VirtualList
              items={visibleRecords}
              itemHeight={46}
              height="calc(100vh - 470px)"
              renderItem={(record) => (
                <div style={{ padding: "0 2px 3px 0" }} data-testid={`enemy-intel-row-${record.number}`}>
                  <button
                    type="button"
                    className="rb-list-row"
                    data-nav=""
                    aria-selected={selected?.index === record.index}
                    style={{ gridTemplateColumns: "44px minmax(0,1fr) auto auto" }}
                    onClick={() => { playSfx("nav"); setSelectedIndex(record.index); }}
                  >
                    <span className="rb-faint" style={{ fontSize: 10.5, textAlign: "right" }}>#{record.number}</span>
                    <span className="rb-list-row__name">{record.name}</span>
                    {record.defeated > 0 && <span className="rb-list-row__meta">×{record.defeated}</span>}
                    <span
                      title={stateLabel(record.state, t)}
                      style={{
                        color: record.state === "assessed" ? "var(--rb-green)" : record.state === "entry" ? "var(--rb-cyan)" : "var(--rb-text-faint)",
                        fontSize: 13,
                      }}
                    >
                      {record.state === "assessed" ? "✦" : record.state === "entry" ? "◈" : "◇"}
                    </span>
                  </button>
                </div>
              )}
            />
          )}
        </div>

        <div className="rb-split__list" style={{ maxHeight: "none" }}>
          {selected && (
            <div className="rb-panel rb-panel--pad">
              <div className="rb-faint" style={{ fontSize: 11 }}>{t("enemyIntel.enemyNumber", { number: selected.number })}</div>
              <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>{selected.name}</div>

              <SubHeader>{t("enemyIntel.currentState")}</SubHeader>
              <div className="rb-tabs" role="tablist">
                {(["missing", "entry", "assessed"] as EnemyIntelState[]).map((state) => (
                  <button
                    key={state}
                    type="button"
                    role="tab"
                    className="rb-tab"
                    data-nav=""
                    aria-selected={selected.state === state}
                    onClick={() => handleStateChange(selected, state)}
                  >
                    {t(`enemyIntel.states.${state}`)}
                  </button>
                ))}
              </div>
              <p className="rb-muted" style={{ fontSize: 12, margin: "2px 0 10px" }}>
                {stateMeaning(selected.state, t)}
              </p>

              <div className="rb-rows">
                <NumberRow
                  label={t("enemyIntel.fields.defeated")}
                  value={selected.defeated}
                  min={0}
                  max={9999}
                  description={t("enemyIntel.defeatedDesc", "Number of times this enemy was defeated.")}
                  onCommit={(next) => {
                    editor.setEnemyDefeatedCount(selected.index, next);
                    commitChange();
                  }}
                />
              </div>

              <SubHeader>{t("enemyIntel.combatNotes")}</SubHeader>
              <div className="rb-rows">
                {combatFlags.map((flag) => (
                  <ToggleRow
                    key={flag.key}
                    label={t(flag.labelKey)}
                    checked={Boolean(selected[flag.key])}
                    onChange={(checked) => handleFlagChange(selected, flag.key, checked)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <DialogShell
        open={!!pendingBulk}
        title={t(`enemyIntel.bulk.${pendingBulk?.action ?? "entry"}.title`)}
        onClose={() => setPendingBulk(null)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => setPendingBulk(null)}>{t("common.cancel")}</GameButton>
            <GameButton variant={pendingBulk?.action === "clear" ? "danger" : "primary"} onClick={applyPendingBulk}>
              {t("common.apply")}
            </GameButton>
          </>
        )}
      >
        <p className="rb-muted" style={{ margin: 0 }}>
          {t(`enemyIntel.bulk.${pendingBulk?.action ?? "entry"}.body`, { count: pendingBulk?.count ?? 0 })}
        </p>
      </DialogShell>
    </div>
  );
}

function SummaryTile({ label, value, total, gold }: { label: string; value: number; total: number; gold?: boolean }) {
  return (
    <div className="rb-stats" style={{ padding: "8px 12px" }}>
      <div className="rb-faint" style={{ fontSize: 11 }}>{label}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 5, margin: "3px 0 7px" }}>
        <span style={{ fontSize: 20, fontWeight: 700, lineHeight: 1 }}>{value}</span>
        <span className="rb-faint" style={{ fontSize: 11 }}>/ {total}</span>
      </div>
      <ProgressBar value={value} max={total} gold={gold} />
    </div>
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
    case "assessed": return record.assessed;
    case "combat": return record.hasCombatNotes;
    case "missing": return !record.entry && !record.assessed;
    case "needsAssess": return record.entry && !record.assessed;
    default: return true;
  }
}

type TFn = ReturnType<typeof useTranslation>["t"];

function stateLabel(state: EnemyIntelState, t: TFn): string {
  return t(`enemyIntel.states.${state}`);
}

function stateMeaning(state: EnemyIntelState, t: TFn): string {
  return t(`enemyIntel.stateMeaning.${state}`);
}
