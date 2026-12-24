/**
 * Labs / Experimental — Gilgamesh rebattle (fully verified flows get top
 * billing), diagnostics export, and the hidden-progress candidate scanner.
 * Same guarded semantics as the proven panel.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { track } from "../analytics";
import { Badge, EmptyState, GameButton, Icons, NumberRow, PageHeader, Panel, SectionTitle, SelectRow, ToggleRow } from "../components/ui";
import type { ExperimentalProgressCandidate, ExperimentalProgressCategory } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";
import "./pages-c.css";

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
    { action: "back", label: t("hints.overview", "Overview") },
  ]);

  function loadProgressReport(): void {
    playSfx("select");
    setProgressReport(editor.getExperimentalProgressReport());
  }

  function handleCandidateChange(candidate: ExperimentalProgressCandidate, value: boolean | number): void {
    editor.writeExperimentalCandidate(candidate.id, value);
    track("feature_used", { feature: "experimental" });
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
      <PageHeader
        title={t("sections.experimentalProgress")}
        badges={(
          <>
            <Badge tone="labs" icon={Icons.FlaskConical}>{t("nav.badge.experimental", "Experimental")}</Badge>
            {progressReport ? (
              <>
                <Badge>{t("experimentalProgress.candidates", { count: progressReport.summary.totalCandidates })}</Badge>
                <Badge tone="info">{t("experimentalProgress.highConfidence", { count: progressReport.summary.highConfidence })}</Badge>
                <Badge tone="gold">{t("experimentalProgress.editable", { count: progressReport.summary.editableCandidates })}</Badge>
              </>
            ) : (
              <Badge>{t("experimentalProgress.candidateScanDeferred")}</Badge>
            )}
          </>
        )}
        description={(
          <span className="pc-warn-line">
            <Icons.AlertTriangle size={15} aria-hidden />
            {t("experimentalProgress.warning")}
          </span>
        )}
      />

      {/* Gilgamesh rebattle now lives on its own headline page */}
      <Panel
        tone="featured"
        title={t("experimentalProgress.gilgameshPhases.title")}
        aside={<Badge tone="success" icon={Icons.CircleCheck}>{t("gilgamesh.verified")}</Badge>}
        actions={(
          <GameButton variant="primary" size="sm" onClick={() => { playSfx("nav"); navigate("/gilgamesh"); }}>
            {t("gilgamesh.open", "Open Gilgamesh Rebattle")}
            <Icons.ChevronRight size={14} strokeWidth={2.2} aria-hidden />
          </GameButton>
        )}
      >
        <p className="rb-note">{t("experimentalProgress.gilgameshPhases.description")}</p>
      </Panel>

      <Panel title={t("experimentalProgress.diagnostics")}>
        <p className="rb-note">{t("experimentalProgress.diagnosticsDescription")}</p>
        <SectionTitle>{t("experimentalProgress.party")}</SectionTitle>
        <div className="rb-cluster">
          <GameButton size="sm" icon={Icons.Copy} onClick={() => { void handleCopyDiagnostics("party"); }}>{t("experimentalProgress.copyPartyJson")}</GameButton>
          <GameButton size="sm" icon={Icons.Download} onClick={() => handleExportDiagnostics("party")}>{t("experimentalProgress.exportPartyJson")}</GameButton>
        </div>
        <SectionTitle>{t("experimentalProgress.gauntlet")}</SectionTitle>
        <div className="rb-cluster">
          <GameButton size="sm" icon={Icons.Copy} onClick={() => { void handleCopyDiagnostics("gauntlet"); }}>{t("experimentalProgress.copyGauntletJson")}</GameButton>
          <GameButton size="sm" icon={Icons.Download} onClick={() => handleExportDiagnostics("gauntlet")}>{t("experimentalProgress.exportGauntletJson")}</GameButton>
        </div>
      </Panel>

      {/* Candidate scanner */}
      {!progressReport ? (
        <Panel tone="labs" title={t("experimentalProgress.hiddenProgressCandidates")}>
          <p className="rb-note">{t("experimentalProgress.scanDeferredDescription")}</p>
          <div className="rb-cluster">
            <GameButton variant="primary" icon={Icons.FlaskConical} sfx={null} onClick={loadProgressReport}>
              {t("experimentalProgress.scanProgressCandidates")}
            </GameButton>
          </div>
        </Panel>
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
  const changed = progressReport.candidates.filter((candidate) => candidate.currentValue !== candidate.originalValue);
  const expanded = expandedCategories[activeCategory] === true;
  const visibleCandidates = expanded ? candidates : candidates.slice(0, INITIAL_CANDIDATE_ROWS);
  const hiddenCandidateCount = candidates.length - visibleCandidates.length;
  const activeRange = progressReport.ranges.find((range) => range.id === activeCategory);

  return (
    <Panel
      tone="labs"
      title={t("experimentalProgress.hiddenProgressCandidates")}
      aside={activeRange && (
        <div className="rb-cluster">
          <Badge>{activeRange.range}</Badge>
          <Badge>{t("experimentalProgress.nonzero", { count: activeRange.nonZeroBytes })}</Badge>
          <Badge>{t("experimentalProgress.candidates", { count: activeRange.candidateCount })}</Badge>
        </div>
      )}
    >
      <div className="pc-select">
        <SelectRow
          label={t("experimentalProgress.candidateGroup")}
          value={activeCategory}
          options={categoryOrder.map((category) => ({ value: category, label: t(`experimentalProgress.categories.${category}`) }))}
          onChange={setActiveCategory}
        />
      </div>

      <div className="pc-scan-meta">
        <span className="rb-note">
          {t("experimentalProgress.showingCandidates", { visible: visibleCandidates.length, total: candidates.length })}
        </span>
        {candidates.length > INITIAL_CANDIDATE_ROWS && (
          <GameButton size="sm" variant="ghost" onClick={() => setExpandedCategories((current) => ({ ...current, [activeCategory]: !expanded }))}>
            {expanded ? t("experimentalProgress.showFewer") : t("experimentalProgress.showAll", { count: candidates.length })}
          </GameButton>
        )}
      </div>

      {activeRange?.isCutOff && <p className="rb-note">{t("experimentalProgress.cutOff", { count: candidates.length })}</p>}

      {changed.length > 0 && (
        <>
          <SectionTitle>{t("experimentalProgress.changedTitle")}</SectionTitle>
          <div className="rb-cluster">
            {changed.map((candidate) => (
              <GameButton key={candidate.id} size="sm" icon={Icons.RotateCcw} onClick={() => onCandidateChange(candidate, candidate.originalValue)}>
                {t("experimentalProgress.restore", { label: candidate.label })}
              </GameButton>
            ))}
          </div>
        </>
      )}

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
        {!candidates.length && <EmptyState icon={Icons.Search} title={t("experimentalProgress.noCandidates")} />}
      </div>
    </Panel>
  );
}
