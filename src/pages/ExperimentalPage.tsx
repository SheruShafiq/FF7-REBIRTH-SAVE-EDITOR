/**
 * Labs / Experimental — Gilgamesh rebattle (fully verified flows get top
 * billing), diagnostics export, and the hidden-progress candidate scanner.
 * Same guarded semantics as the proven panel.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Chip, GameButton, NumberRow, PillHeader, SelectRow, SubHeader, ToggleRow } from "../components/ui";
import type { ExperimentalProgressCandidate, ExperimentalProgressCategory } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { GILGAMESH_PHASES, GILGAMESH_VERIFIED_TARGETS } from "../domain/rebirth/gilgameshPhases";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";

type ExperimentalProgressReport = ReturnType<RebirthSaveEditor["getExperimentalProgressReport"]>;

const gilgameshActions = [
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[0], key: "redoGauntlet" },
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[1], key: "refightGilgamesh" },
] as const;

const categoryOrder: ExperimentalProgressCategory[] = ["questStory", "regionalEvents", "unknownProgressBits", "rawProgressValues"];
const INITIAL_CANDIDATE_ROWS = 24;

export default function ExperimentalPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { editor, notifyChange } = useSave();
  const [targetPhase, setTargetPhase] = useState(1);
  const [phaseRevision, setPhaseRevision] = useState(0);
  const [phaseResult, setPhaseResult] = useState<ReturnType<RebirthSaveEditor["applyGilgameshPhaseRevert"]> | null>(null);
  const [progressReport, setProgressReport] = useState<ExperimentalProgressReport | null>(null);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.back", "Back") },
  ]);

  const phasePreview = useMemo(() => {
    void phaseRevision;
    try {
      return editor.previewGilgameshPhaseRevert(targetPhase);
    } catch {
      return null;
    }
  }, [editor, targetPhase, phaseRevision]);

  function loadProgressReport(): void {
    playSfx("select");
    setProgressReport(editor.getExperimentalProgressReport());
  }

  function handleCandidateChange(candidate: ExperimentalProgressCandidate, value: boolean | number): void {
    editor.writeExperimentalCandidate(candidate.id, value);
    setProgressReport(editor.getExperimentalProgressReport());
    notifyChange();
  }

  function handlePhaseRevert(): void {
    playSfx("confirm");
    setPhaseResult(editor.applyGilgameshPhaseRevert(targetPhase));
    setPhaseRevision((revision) => revision + 1);
    if (progressReport) setProgressReport(editor.getExperimentalProgressReport());
    notifyChange();
  }

  function diagnosticsJson(kind: "gauntlet" | "party"): string {
    const payload = kind === "party"
      ? editor.getPartyFormationDiagnostics()
      : editor.getGilgameshGauntletDiagnostics();
    return JSON.stringify(payload, null, 2);
  }

  async function handleCopyDiagnostics(kind: "gauntlet" | "party"): Promise<void> {
    const label = kind === "party" ? t("experimentalProgress.party") : t("experimentalProgress.gauntlet");
    try {
      await navigator.clipboard.writeText(diagnosticsJson(kind));
      toast.info(t("experimentalProgress.diagnosticsCopied", { label }));
    } catch {
      toast.error(t("experimentalProgress.diagnosticsCopyFailed", { label }));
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
    toast.info(t("experimentalProgress.diagnosticsExported", { label: kind === "party" ? t("experimentalProgress.party") : t("experimentalProgress.gauntlet") }));
  }

  const detectedIndex = phasePreview?.detection.detectedIndex;

  return (
    <div className="rb-page">
      <div className="rb-page__head">
        <PillHeader>{t("experimentalProgress.title")}</PillHeader>
        {progressReport ? (
          <>
            <Chip>{t("experimentalProgress.candidates", { count: progressReport.summary.totalCandidates })}</Chip>
            <Chip tone="cyan">{t("experimentalProgress.highConfidence", { count: progressReport.summary.highConfidence })}</Chip>
            <Chip tone="gold">{t("experimentalProgress.editable", { count: progressReport.summary.editableCandidates })}</Chip>
          </>
        ) : (
          <Chip>{t("experimentalProgress.candidateScanDeferred")}</Chip>
        )}
      </div>

      <p className="rb-muted" style={{ margin: "0 0 14px", fontSize: 12.5 }}>⚠ {t("experimentalProgress.warning")}</p>

      {/* Gilgamesh rebattle — verified, gets its own surface */}
      <div
        className="rb-panel rb-panel--pad"
        style={{ borderColor: "rgba(255, 180, 84, 0.4)", borderLeft: "3px solid var(--rb-warn)", marginBottom: 16 }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <SubHeader>{t("experimentalProgress.gilgameshPhases.title")}</SubHeader>
          <Chip tone={detectedIndex !== null && detectedIndex !== undefined ? "cyan" : undefined}>
            {detectedIndex !== null && detectedIndex !== undefined
              ? t("experimentalProgress.gilgameshPhases.detected", {
                label: t(`experimentalProgress.gilgameshPhases.items.${GILGAMESH_PHASES[detectedIndex].id}.label`, {
                  defaultValue: GILGAMESH_PHASES[detectedIndex].label,
                }),
              })
              : t("experimentalProgress.gilgameshPhases.detectedUnknown")}
          </Chip>
        </div>
        <p className="rb-muted" style={{ margin: "6px 0 10px", fontSize: 12.5 }}>
          {t("experimentalProgress.gilgameshPhases.description")}
        </p>

        <div className="rb-tabs" role="tablist">
          {gilgameshActions.map((action) => (
            <button
              key={action.key}
              type="button"
              role="tab"
              className="rb-tab"
              data-nav=""
              aria-selected={targetPhase === action.targetIndex}
              onClick={() => { playSfx("tab"); setTargetPhase(action.targetIndex); }}
            >
              {t(`experimentalProgress.gilgameshPhases.options.${action.key}.label`)}
            </button>
          ))}
        </div>
        <p className="rb-muted" style={{ margin: "2px 0 6px", fontSize: 12 }}>
          {t(`experimentalProgress.gilgameshPhases.options.${gilgameshActions.find((action) => action.targetIndex === targetPhase)?.key ?? "redoGauntlet"}.description`)}
        </p>

        {phasePreview && (
          <p style={{ margin: "0 0 4px", fontSize: 12, color: "var(--rb-cyan)" }}>
            {phasePreview.alreadyAtTarget
              ? t("experimentalProgress.gilgameshPhases.alreadyAtTarget")
              : t("experimentalProgress.gilgameshPhases.previewLine", {
                bytes: phasePreview.byteChanges,
                counters: phasePreview.counterAdjustments.length,
              })}
          </p>
        )}
        {phasePreview?.countersSkipped && (
          <p style={{ margin: "0 0 6px", fontSize: 12, color: "var(--rb-warn)" }}>
            ⚠ {t("experimentalProgress.gilgameshPhases.countersSkipped")}
          </p>
        )}

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
          <GameButton
            variant="warn"
            size="sm"
            sfx={null}
            disabled={!phasePreview || phasePreview.alreadyAtTarget}
            description={t("experimentalProgress.gilgameshPhases.untouchedNote")}
            onClick={handlePhaseRevert}
          >
            {t("experimentalProgress.gilgameshPhases.apply")}
          </GameButton>
          <span className="rb-faint" style={{ fontSize: 11.5 }}>{t("experimentalProgress.gilgameshPhases.untouchedNote")}</span>
        </div>

        {phaseResult && (
          <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--rb-green)" }}>
            ✓ {t("experimentalProgress.gilgameshPhases.applied", { bytes: phaseResult.bytesChanged, counters: phaseResult.countersAdjusted })}
          </p>
        )}
      </div>

      {/* Diagnostics */}
      <div className="rb-panel rb-panel--pad" style={{ marginBottom: 16 }}>
        <SubHeader>{t("experimentalProgress.diagnostics")}</SubHeader>
        <p className="rb-muted" style={{ margin: "6px 0 10px", fontSize: 12.5 }}>{t("experimentalProgress.diagnosticsDescription")}</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <GameButton size="sm" onClick={() => { void handleCopyDiagnostics("party"); }}>{t("experimentalProgress.copyPartyJson")}</GameButton>
          <GameButton size="sm" onClick={() => handleExportDiagnostics("party")}>{t("experimentalProgress.exportPartyJson")}</GameButton>
          <GameButton size="sm" onClick={() => { void handleCopyDiagnostics("gauntlet"); }}>{t("experimentalProgress.copyGauntletJson")}</GameButton>
          <GameButton size="sm" onClick={() => handleExportDiagnostics("gauntlet")}>{t("experimentalProgress.exportGauntletJson")}</GameButton>
        </div>
      </div>

      {/* Candidate scanner */}
      {!progressReport ? (
        <div className="rb-panel rb-panel--pad">
          <SubHeader>{t("experimentalProgress.hiddenProgressCandidates")}</SubHeader>
          <p className="rb-muted" style={{ margin: "6px 0 10px", fontSize: 12.5 }}>{t("experimentalProgress.scanDeferredDescription")}</p>
          <GameButton size="sm" variant="primary" sfx={null} onClick={loadProgressReport}>
            ⚗ {t("experimentalProgress.scanProgressCandidates")}
          </GameButton>
        </div>
      ) : (
        <CandidateBrowser progressReport={progressReport} onCandidateChange={handleCandidateChange} />
      )}
    </div>
  );
}

function CandidateBrowser({ progressReport, onCandidateChange }: {
  progressReport: ExperimentalProgressReport;
  onCandidateChange: (candidate: ExperimentalProgressCandidate, value: boolean | number) => void;
}) {
  const { t } = useTranslation();
  const [activeCategory, setActiveCategory] = useState<ExperimentalProgressCategory>("questStory");
  const [expandedCategories, setExpandedCategories] = useState<Partial<Record<ExperimentalProgressCategory, boolean>>>({});

  const candidates = useMemo(
    () => progressReport.candidates.filter((candidate) => candidate.category === activeCategory),
    [activeCategory, progressReport],
  );
  const expanded = expandedCategories[activeCategory] === true;
  const visibleCandidates = expanded ? candidates : candidates.slice(0, INITIAL_CANDIDATE_ROWS);
  const hiddenCandidateCount = candidates.length - visibleCandidates.length;
  const activeRange = progressReport.ranges.find((range) => range.id === activeCategory);

  return (
    <div className="rb-panel rb-panel--pad">
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <SubHeader>{t("experimentalProgress.hiddenProgressCandidates")}</SubHeader>
        {activeRange && (
          <>
            <Chip>{activeRange.range}</Chip>
            <Chip>{t("experimentalProgress.nonzero", { count: activeRange.nonZeroBytes })}</Chip>
            <Chip>{t("experimentalProgress.candidates", { count: activeRange.candidateCount })}</Chip>
          </>
        )}
      </div>

      <div style={{ maxWidth: 420, marginBottom: 10 }}>
        <SelectRow
          label={t("experimentalProgress.candidateGroup")}
          value={activeCategory}
          options={categoryOrder.map((category) => ({ value: category, label: t(`experimentalProgress.categories.${category}`) }))}
          onChange={setActiveCategory}
        />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <span className="rb-faint" style={{ fontSize: 11.5 }}>
          {t("experimentalProgress.showingCandidates", { visible: visibleCandidates.length, total: candidates.length })}
        </span>
        {candidates.length > INITIAL_CANDIDATE_ROWS && (
          <GameButton size="sm" variant="ghost" onClick={() => setExpandedCategories((current) => ({ ...current, [activeCategory]: !expanded }))}>
            {expanded ? t("experimentalProgress.showFewer") : t("experimentalProgress.showAll", { count: candidates.length })}
          </GameButton>
        )}
      </div>

      <div className="rb-rows">
        {visibleCandidates.map((candidate) => {
          const tag = `${candidate.hexOffset}${candidate.bit !== undefined ? `.${candidate.bit}` : ""} · ${t(`experimentalProgress.confidenceLevel.${candidate.confidence}`)}`;
          const description = candidate.nearbyLabels.length
            ? `${t("experimentalProgress.nearbyKnownFields")}: ${candidate.nearbyLabels.join(" · ")}`
            : t("experimentalProgress.noNearbySchemaLabel");

          if (candidate.dataType === "bit") {
            return (
              <ToggleRow
                key={candidate.id}
                label={candidate.label}
                checked={Boolean(candidate.currentValue)}
                disabled={!candidate.editable}
                tag={tag}
                description={candidate.editable ? description : t("experimentalProgress.lockedUntilVerified")}
                onLabel={t("experimentalProgress.set")}
                offLabel={t("experimentalProgress.clear")}
                onChange={(checked) => onCandidateChange(candidate, checked)}
              />
            );
          }

          return (
            <NumberRow
              key={candidate.id}
              label={candidate.label}
              value={Number(candidate.currentValue)}
              min={0}
              max={255}
              disabled={!candidate.editable}
              tag={tag}
              description={candidate.editable ? description : t("experimentalProgress.lockedUntilVerified")}
              onCommit={(value) => onCandidateChange(candidate, value)}
            />
          );
        })}
        {hiddenCandidateCount > 0 && (
          <GameButton size="sm" variant="ghost" onClick={() => setExpandedCategories((current) => ({ ...current, [activeCategory]: true }))}>
            {t("experimentalProgress.showMore", { count: hiddenCandidateCount })}
          </GameButton>
        )}
        {!candidates.length && <p className="rb-muted">{t("experimentalProgress.noCandidates")}</p>}
      </div>
    </div>
  );
}
