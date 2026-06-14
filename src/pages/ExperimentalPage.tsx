/**
 * Labs / Experimental — Gilgamesh rebattle (fully verified flows get top
 * billing), diagnostics export, and the hidden-progress candidate scanner.
 * Same guarded semantics as the proven panel.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { Chip, GameButton, NumberRow, PillHeader, SelectRow, SubHeader, ToggleRow } from "../components/ui";
import type { ExperimentalProgressCandidate, ExperimentalProgressCategory } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";

type ExperimentalProgressReport = ReturnType<RebirthSaveEditor["getExperimentalProgressReport"]>;

const categoryOrder: ExperimentalProgressCategory[] = ["questStory", "regionalEvents", "unknownProgressBits", "rawProgressValues"];
const INITIAL_CANDIDATE_ROWS = 24;

export default function ExperimentalPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { editor, notifyChange } = useSave();
  const [progressReport, setProgressReport] = useState<ExperimentalProgressReport | null>(null);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.back", "Back") },
  ]);

  function loadProgressReport(): void {
    playSfx("select");
    setProgressReport(editor.getExperimentalProgressReport());
  }

  function handleCandidateChange(candidate: ExperimentalProgressCandidate, value: boolean | number): void {
    editor.writeExperimentalCandidate(candidate.id, value);
    setProgressReport(editor.getExperimentalProgressReport());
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

      {/* Gilgamesh rebattle now lives on its own headline page */}
      <div className="rb-panel rb-panel--pad" style={{ borderLeft: "3px solid var(--rb-warn)", marginBottom: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <SubHeader>{t("experimentalProgress.gilgameshPhases.title")}</SubHeader>
          <p className="rb-muted" style={{ margin: "4px 0 0", fontSize: 12.5 }}>{t("experimentalProgress.gilgameshPhases.description")}</p>
        </div>
        <GameButton size="sm" variant="warn" onClick={() => { playSfx("nav"); navigate("/gilgamesh"); }}>
          {t("gilgamesh.open", "Open Gilgamesh Rebattle")}
        </GameButton>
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
