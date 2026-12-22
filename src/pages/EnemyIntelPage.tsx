/**
 * Enemy Intel registry — same flows as the proven panel (filters, batch
 * unlock/assess/clear with confirm, per-enemy state + combat notes), reskinned
 * to the in-game pattern: hero summary, virtualized record list, sticky
 * detail panel with toggle rows.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import { DialogShell, EmptyState, GameButton, Icons, NumberRow, PageHeader, Panel, SearchField, SectionTitle, Stat, ToggleRow, Toolbar, VirtualList } from "../components/ui";
import type {
  EnemyIntelFlagKey,
  EnemyIntelRecord,
  EnemyIntelState,
} from "../domain/rebirth/RebirthSaveEditor";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";
import "./pages-b.css";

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
  const { editor, notifyChange, revision } = useSave();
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
    track("feature_used", { feature: "enemy_intel" });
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
      <PageHeader
        title={t("sections.enemyIntel", "Enemy Intel")}
        description={t("enemyIntel.headline")}
        meta={t("enemyIntel.visibleCount", { visible: visibleRecords.length, total: records.length })}
      />

      <div className="rb-grid rb-grid--stats">
        <Stat label={t("enemyIntel.entries")} value={summary.entries} total={summary.total} />
        <Stat label={t("enemyIntel.assessed")} value={summary.assessed} total={summary.total} tone="gold" />
        <Stat label={t("enemyIntel.needsAssess")} value={summary.needsAssess} total={summary.total} tone="warning" />
        <Stat label={t("enemyIntel.missing")} value={summary.missing} total={summary.total} />
      </div>

      <Toolbar
        end={(
          <>
            <GameButton size="sm" icon={Icons.Eye} description={t("enemyIntel.bulk.entry.body", { count: visibleRecords.length })} onClick={() => requestBulk("entry")}>
              {t("enemyIntel.unlockFiltered")}
            </GameButton>
            <GameButton size="sm" variant="primary" icon={Icons.CircleCheck} description={t("enemyIntel.bulk.assessed.body", { count: visibleRecords.length })} onClick={() => requestBulk("assessed")}>
              {t("enemyIntel.assessFiltered")}
            </GameButton>
            <GameButton size="sm" variant="danger" icon={Icons.Trash2} description={t("enemyIntel.bulk.clear.body", { count: visibleRecords.length })} onClick={() => requestBulk("clear")}>
              {t("enemyIntel.clearFiltered")}
            </GameButton>
          </>
        )}
      >
        <SearchField value={query} onValueChange={setQuery} placeholder={t("editor.searchPlaceholder")} />
        <div className="rb-tabs" role="tablist">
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
      </Toolbar>

      <div className="rb-split pb-enemy-split">
        <Panel flush>
          {visibleRecords.length === 0 ? (
            <EmptyState icon={Icons.Search} title={t("enemyIntel.noMatches")} />
          ) : (
            <VirtualList
              items={visibleRecords}
              itemHeight={46}
              height="max(360px, calc(100dvh - 500px))"
              className="pb-enemy-list"
              renderItem={(record) => (
                <div className="pb-enemy-row-wrap" data-testid={`enemy-intel-row-${record.number}`}>
                  <button
                    type="button"
                    className="rb-list-row pb-enemy-row"
                    data-nav=""
                    aria-current={selected?.index === record.index || undefined}
                    aria-label={`${record.name}, #${record.number}, ${stateLabel(record.state, t)}`}
                    onClick={() => { playSfx("nav"); setSelectedIndex(record.index); }}
                  >
                    <span className="pb-enemy-row__num">#{record.number}</span>
                    <span className="rb-list-row__name">{record.name}</span>
                    <span className="rb-list-row__meta">{record.defeated > 0 ? `×${record.defeated}` : ""}</span>
                    <span className={`pb-enemy-row__state pb-enemy-row__state--${record.state}`} title={stateLabel(record.state, t)}>
                      <StateIcon state={record.state} />
                    </span>
                  </button>
                </div>
              )}
            />
          )}
        </Panel>

        {selected && (
          <div className="pb-enemy-detail">
            <Panel
              title={selected.name}
              aside={t("enemyIntel.enemyNumber", { number: selected.number })}
            >
              <SectionTitle>{t("enemyIntel.currentState")}</SectionTitle>
              <div className="rb-tabs" role="radiogroup" aria-label={t("enemyIntel.currentState")}>
                {(["missing", "entry", "assessed"] as EnemyIntelState[]).map((state) => (
                  <button
                    key={state}
                    type="button"
                    role="radio"
                    className="rb-tab"
                    data-nav=""
                    aria-checked={selected.state === state}
                    onClick={() => handleStateChange(selected, state)}
                  >
                    {t(`enemyIntel.states.${state}`)}
                  </button>
                ))}
              </div>
              <p className="rb-note">{stateMeaning(selected.state, t)}</p>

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

              <SectionTitle>{t("enemyIntel.combatNotes")}</SectionTitle>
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
            </Panel>
          </div>
        )}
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
        <p className="rb-note">
          {t(`enemyIntel.bulk.${pendingBulk?.action ?? "entry"}.body`, { count: pendingBulk?.count ?? 0 })}
        </p>
      </DialogShell>
    </div>
  );
}

function StateIcon({ state }: { state: EnemyIntelState }) {
  if (state === "assessed") return <Icons.CircleCheck size={16} aria-hidden />;
  if (state === "entry") return <Icons.Eye size={16} aria-hidden />;
  return <Icons.EyeOff size={16} aria-hidden />;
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
