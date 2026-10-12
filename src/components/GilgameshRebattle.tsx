/**
 * Gilgamesh rebattle — the verified phase-revert flow, extracted so it can be
 * the centerpiece of its own page (a headline feature) while Experimental
 * keeps the diagnostics and candidate scanner.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Chip, DialogShell, GameButton, SubHeader } from "./ui";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { GILGAMESH_PHASES, GILGAMESH_VERIFIED_TARGETS } from "../domain/rebirth/gilgameshPhases";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";

const gilgameshActions = [
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[0], key: "redoGauntlet" },
  { targetIndex: GILGAMESH_VERIFIED_TARGETS[1], key: "refightGilgamesh" },
] as const;

type PhaseRevertResult = ReturnType<RebirthSaveEditor["applyGilgameshPhaseRevert"]>;
/** The domain call gains an options argument; typed here so this compiles either way. */
type PhaseRevertWithOptions = (targetIndex: number, options?: { allowUnknownPhase?: boolean }) => PhaseRevertResult;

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
      const apply = editor.applyGilgameshPhaseRevert as PhaseRevertWithOptions;
      setPhaseResult(apply.call(editor, targetPhase, phaseUnknown ? { allowUnknownPhase: true } : undefined));
    } catch (error) {
      setPhaseResult(null);
      toast.error(t("experimentalProgress.gilgameshPhases.applyFailed", {
        defaultValue: "Gilgamesh revert failed: {{message}}",
        message: error instanceof Error ? error.message : String(error),
      }));
    } finally {
      notifyChange();
    }
  }

  return (
    <div className="rb-panel rb-panel--pad" style={{ borderColor: "rgba(255, 180, 84, 0.4)", borderLeft: "3px solid var(--rb-warn)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <SubHeader>{t("experimentalProgress.gilgameshPhases.title")}</SubHeader>
        <Chip tone={!phaseUnknown ? "cyan" : undefined}>
          {!phaseUnknown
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
        {t(`experimentalProgress.gilgameshPhases.options.${targetKey}.description`)}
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
          onClick={() => { playSfx("modal_open"); setConfirming(true); }}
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
        <p style={{ margin: "0 0 6px", fontWeight: 700 }}>
          {t(`experimentalProgress.gilgameshPhases.options.${targetKey}.label`)}
        </p>
        {phasePreview && (
          <p className="rb-muted" style={{ margin: "0 0 10px", fontSize: 12.5 }}>
            {t("experimentalProgress.gilgameshPhases.previewLine", {
              bytes: phasePreview.byteChanges,
              counters: phasePreview.counterAdjustments.length,
            })}
          </p>
        )}
        {phaseUnknown && (
          <p style={{ margin: "0 0 10px", fontSize: 12.5, fontWeight: 700, color: "var(--rb-red)" }}>
            ⚠ {t("experimentalProgress.gilgameshPhases.confirmUnknownWarning", {
              defaultValue: "The current Gilgamesh phase could not be detected. Reverting an unrecognised save state is unverified and may corrupt your progress. Only continue if you have a backup and accept the risk.",
            })}
          </p>
        )}
        <p style={{ margin: 0, fontSize: 12.5, color: "var(--rb-warn)" }}>
          {t("experimentalProgress.gilgameshPhases.confirmBody", {
            defaultValue: "This rewrites Gilgamesh progress in your open save. Create a backup first.",
          })}
        </p>
      </DialogShell>
    </div>
  );
}
