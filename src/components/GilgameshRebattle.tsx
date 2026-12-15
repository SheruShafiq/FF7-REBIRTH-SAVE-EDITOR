/**
 * Gilgamesh rebattle — the verified phase-revert flow, extracted so it can be
 * the centerpiece of its own page (a headline feature) while Experimental
 * keeps the diagnostics and candidate scanner.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import { Badge, DialogShell, GameButton, Icons, Panel, SectionTitle } from "./ui";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { GILGAMESH_PHASES, GILGAMESH_VERIFIED_TARGETS } from "../domain/rebirth/gilgameshPhases";
import { localizeDomainError } from "../domainErrors";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";
import "../pages/pages-c.css";

const gilgameshActions = [
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[0], key: "redoGauntlet" },
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[1], key: "refightGilgamesh" },
] as const;

type PhaseRevertResult = ReturnType<RebirthSaveEditor["applyGilgameshPhaseRevert"]>;

export function GilgameshRebattle() {
  const { t } = useTranslation();
  const toast = useToast();
  const { editor, notifyChange, revision } = useSave();
  const [targetPhase, setTargetPhase] = useState(1);
  const [confirming, setConfirming] = useState(false);
  const [phaseResult, setPhaseResult] = useState<PhaseRevertResult | null>(null);

  const phasePreview = useMemo(() => {
    void revision;
    try {
      return editor.previewGilgameshPhaseRevert(targetPhase);
    } catch {
      return null;
    }
  }, [editor, targetPhase, revision]);

  const detectedIndex = phasePreview?.detection.detectedIndex;
  const phaseUnknown = detectedIndex === null || detectedIndex === undefined;
  const targetKey = gilgameshActions.find((action) => action.targetIndex === targetPhase)?.key ?? "redoGauntlet";

  function handlePhaseRevert(): void {
    setConfirming(false);
    playSfx("confirm");
    try {
      setPhaseResult(editor.applyGilgameshPhaseRevert(targetPhase, { allowUnknownPhase: phaseUnknown }));
      track("feature_used", { feature: "gilgamesh_revert" });
    } catch (error) {
      setPhaseResult(null);
      toast.error(t("experimentalProgress.gilgameshPhases.applyFailed", {
        defaultValue: "Gilgamesh revert failed: {{message}}",
        message: localizeDomainError(error, t),
      }));
    } finally {
      notifyChange();
    }
  }

  const detectedLabel = !phaseUnknown
    ? t("experimentalProgress.gilgameshPhases.detected", {
      label: t(`experimentalProgress.gilgameshPhases.items.${GILGAMESH_PHASES[detectedIndex].id}.label`, {
        defaultValue: GILGAMESH_PHASES[detectedIndex].label,
      }),
    })
    : t("experimentalProgress.gilgameshPhases.detectedUnknown");

  return (
    <Panel
      tone="featured"
      title={t("experimentalProgress.gilgameshPhases.title")}
      aside={(
        <Badge tone={phaseUnknown ? "warning" : "info"} icon={phaseUnknown ? Icons.AlertTriangle : Icons.CircleCheck}>
          {detectedLabel}
        </Badge>
      )}
    >
      <div className="pc-phase">
        <p className="rb-note">{t("experimentalProgress.gilgameshPhases.description")}</p>

        <SectionTitle>{t("gilgamesh.revertTo", { defaultValue: "Revert to" })}</SectionTitle>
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
        <p className="rb-note pc-phase__opt">
          {t(`experimentalProgress.gilgameshPhases.options.${targetKey}.description`)}
        </p>

        {phasePreview && (
          <div className="rb-callout-box rb-callout-box--info">
            <Icons.Info size={16} aria-hidden />
            <span>
              {phasePreview.alreadyAtTarget
                ? t("experimentalProgress.gilgameshPhases.alreadyAtTarget")
                : t("experimentalProgress.gilgameshPhases.previewLine", {
                  bytes: phasePreview.byteChanges,
                  counters: phasePreview.counterAdjustments.length,
                })}
            </span>
          </div>
        )}
        {phaseUnknown && (
          <div className="rb-callout-box rb-callout-box--warning" role="alert">
            <Icons.AlertTriangle size={16} aria-hidden />
            <div className="pc-callout-body">
              <span>{t("experimentalProgress.gilgameshPhases.unknownPhase")}</span>
              {phasePreview?.countersSkipped && <span>{t("experimentalProgress.gilgameshPhases.countersSkipped")}</span>}
            </div>
          </div>
        )}
        {!phaseUnknown && phasePreview?.countersSkipped && (
          <div className="rb-callout-box rb-callout-box--warning">
            <Icons.AlertTriangle size={16} aria-hidden />
            <span>{t("experimentalProgress.gilgameshPhases.countersSkipped")}</span>
          </div>
        )}

        <div className="rb-cluster">
          <GameButton
            variant="primary"
            icon={Icons.RotateCcw}
            sfx={null}
            disabled={!phasePreview || phasePreview.alreadyAtTarget}
            description={t("experimentalProgress.gilgameshPhases.untouchedNote")}
            onClick={() => { playSfx("modal_open"); setConfirming(true); }}
          >
            {t("experimentalProgress.gilgameshPhases.apply")}
          </GameButton>
        </div>
        <p className="rb-note">{t("experimentalProgress.gilgameshPhases.untouchedNote")}</p>

        {phaseResult && (
          <p className="pc-inline-ok" role="status">
            <Icons.Check size={16} aria-hidden />
            {t("experimentalProgress.gilgameshPhases.applied", { bytes: phaseResult.bytesChanged, counters: phaseResult.countersAdjusted })}
          </p>
        )}
      </div>

      <DialogShell
        open={confirming}
        width={520}
        title={t("experimentalProgress.gilgameshPhases.confirmTitle", { defaultValue: "Revert Gilgamesh progress?" })}
        onClose={() => setConfirming(false)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => setConfirming(false)}>{t("common.cancel")}</GameButton>
            <GameButton variant={phaseUnknown ? "danger" : "warn"} sfx={null} onClick={handlePhaseRevert}>
              {phaseUnknown
                ? t("experimentalProgress.gilgameshPhases.confirmUnknownApply", { defaultValue: "Revert anyway" })
                : t("experimentalProgress.gilgameshPhases.confirmApply", { defaultValue: "Revert progress" })}
            </GameButton>
          </>
        )}
      >
        <div className="rb-stack">
          <p className="pc-callout-title">
            {t(`experimentalProgress.gilgameshPhases.options.${targetKey}.label`)}
          </p>
          {phasePreview && (
            <p className="rb-note">
              {t("experimentalProgress.gilgameshPhases.previewLine", {
                bytes: phasePreview.byteChanges,
                counters: phasePreview.counterAdjustments.length,
              })}
            </p>
          )}
          {phaseUnknown && (
            <div className="rb-callout-box rb-callout-box--danger" role="alert">
              <Icons.AlertTriangle size={16} aria-hidden />
              <span>
                {t("experimentalProgress.gilgameshPhases.confirmUnknownWarning", {
                  defaultValue: "The current Gilgamesh phase could not be detected. Reverting an unrecognised save state is unverified and may corrupt your progress. Only continue if you have a backup and accept the risk.",
                })}
              </span>
            </div>
          )}
          <p className="rb-note rb-note--warning">
            {t("experimentalProgress.gilgameshPhases.confirmBody", {
              defaultValue: "This rewrites Gilgamesh progress in your open save. Create a backup first.",
            })}
          </p>
        </div>
      </DialogShell>
    </Panel>
  );
}
