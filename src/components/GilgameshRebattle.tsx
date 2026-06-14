/**
 * Gilgamesh rebattle — the verified phase-revert flow, extracted so it can be
 * the centerpiece of its own page (a headline feature) while Experimental
 * keeps the diagnostics and candidate scanner.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Chip, GameButton, SubHeader } from "./ui";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { GILGAMESH_PHASES, GILGAMESH_VERIFIED_TARGETS } from "../domain/rebirth/gilgameshPhases";
import { useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";

const gilgameshActions = [
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[0], key: "redoGauntlet" },
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[1], key: "refightGilgamesh" },
] as const;

export function GilgameshRebattle() {
  const { t } = useTranslation();
  const { editor, notifyChange } = useSave();
  const [targetPhase, setTargetPhase] = useState(1);
  const [phaseRevision, setPhaseRevision] = useState(0);
  const [phaseResult, setPhaseResult] = useState<ReturnType<RebirthSaveEditor["applyGilgameshPhaseRevert"]> | null>(null);

  const phasePreview = useMemo(() => {
    void phaseRevision;
    try {
      return editor.previewGilgameshPhaseRevert(targetPhase);
    } catch {
      return null;
    }
  }, [editor, targetPhase, phaseRevision]);

  function handlePhaseRevert(): void {
    playSfx("confirm");
    setPhaseResult(editor.applyGilgameshPhaseRevert(targetPhase));
    setPhaseRevision((revision) => revision + 1);
    notifyChange();
  }

  const detectedIndex = phasePreview?.detection.detectedIndex;

  return (
    <div className="rb-panel rb-panel--pad" style={{ borderColor: "rgba(255, 180, 84, 0.4)", borderLeft: "3px solid var(--rb-warn)" }}>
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
  );
}
