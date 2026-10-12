/** Conflict review dialog shown before a loadout is written to the save. */
import type { TFunction } from "i18next";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { DialogShell, GameButton, Icons, SectionTitle, SelectRow } from "../../components/ui";
import type { LoadoutApplyConflict, LoadoutConflictResolution, LoadoutGearConflict, LoadoutMateriaContainer } from "../../core/model";
import { characterName } from "../../domain/rebirth/materiaLoadouts";
import { localizeCharacterName, localizeContainer } from "../../i18nUtils";
import { playSfx } from "../../sfx";
import { formatGearConflict } from "./gearConflicts";
import "../pages-c.css";

export function ApplyReviewDialog({ conflicts, gearConflicts = [], onApply, onClose, open, resolutions, setResolutions }: {
  conflicts: LoadoutApplyConflict[];
  /** Gear (weapon/armor/accessory/summon) assignments the apply will skip. */
  gearConflicts?: LoadoutGearConflict[];
  onApply: () => void;
  onClose: () => void;
  open: boolean;
  resolutions: Record<string, LoadoutConflictResolution>;
  setResolutions: (value: Record<string, LoadoutConflictResolution>) => void;
}) {
  const { t } = useTranslation();
  const blocking = conflicts.filter((conflict) => conflict.severity === "blocking");
  const warnings = conflicts.filter((conflict) => conflict.severity === "warning");
  const passiveWarnings = warnings.filter((conflict) => conflict.type !== "overflow-capacity");
  const overflowWarnings = warnings.filter((conflict) => conflict.type === "overflow-capacity");

  const globalStrategy = useMemo((): LoadoutConflictResolution | "mixed" => {
    if (!blocking.length) return "best-match";
    const values = new Set(blocking.map((c) => resolutions[c.id] || "best-match"));
    return values.size === 1 ? ([...values][0] as LoadoutConflictResolution) : "mixed";
  }, [blocking, resolutions]);

  function applyGlobalStrategy(strategy: LoadoutConflictResolution): void {
    const next = { ...resolutions };
    for (const conflict of blocking) next[conflict.id] = strategy;
    playSfx(strategy === "auto-create" || strategy === "skip" ? "toggle_on" : "select");
    setResolutions(next);
  }

  function setOverflowResolution(conflictId: string, value: "continue" | "skip"): void {
    const next = { ...resolutions };
    if (value === "skip") next[conflictId] = "skip";
    else delete next[conflictId];
    setResolutions(next);
  }

  const strategyOptions: Array<{ value: LoadoutConflictResolution; label: string }> = [
    { value: "best-match", label: t("materiaLoadouts.conflict.bestMatch") },
    { value: "replace", label: t("materiaLoadouts.conflict.replace") },
    { value: "skip", label: t("materiaLoadouts.conflict.skip") },
    { value: "auto-create", label: t("materiaLoadouts.conflict.autoCreate") },
  ];

  return (
    <DialogShell
      open={open}
      width={620}
      title={t("materiaLoadouts.applyReview")}
      sfx={false}
      onClose={onClose}
      actions={(
        <>
          <GameButton sfx="cancel" onClick={onClose}>{t("common.cancel")}</GameButton>
          <GameButton variant="primary" icon={Icons.Check} sfx={null} onClick={onApply}>{t("materiaLoadouts.applyProfile")}</GameButton>
        </>
      )}
    >
      <div className="rb-stack">
        {passiveWarnings.length > 0 && (
          <div className="rb-callout-box rb-callout-box--warning">
            <Icons.AlertTriangle size={16} aria-hidden />
            <span>{passiveWarnings.map((warning) => formatConflictMessage(t, warning)).join(" ")}</span>
          </div>
        )}

        {gearConflicts.length > 0 && (
          <div className="rb-callout-box rb-callout-box--warning">
            <Icons.AlertTriangle size={16} aria-hidden />
            <div className="pc-callout-body">
              <span className="pc-callout-title">{t("materiaLoadouts.gearConflict.title")}</span>
              <span>{t("materiaLoadouts.gearConflict.intro")}</span>
              <ul className="pc-bullets">
                {gearConflicts.map((conflict) => (
                  <li key={`${conflict.characterId}-${conflict.field}-${conflict.instanceId}`}>{formatGearConflict(t, conflict)}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {overflowWarnings.map((conflict) => (
          <div key={conflict.id} className="rb-stack rb-stack--sm">
            <div className="rb-callout-box rb-callout-box--warning">
              <Icons.AlertTriangle size={16} aria-hidden />
              <span>{formatConflictMessage(t, conflict)}</span>
            </div>
            <SelectRow
              label={t("materiaLoadouts.overflowHandling")}
              value={resolutions[conflict.id] === "skip" ? "skip" : "continue"}
              options={[
                { value: "continue", label: t("materiaLoadouts.conflict.continue") },
                { value: "skip", label: t("materiaLoadouts.conflict.skipOverflow") },
              ]}
              onChange={(value) => setOverflowResolution(conflict.id, value as "continue" | "skip")}
            />
          </div>
        ))}

        {blocking.length > 0 && (
          <div className="rb-stack rb-stack--sm">
            <SectionTitle aside={globalStrategy === "mixed" ? t("materiaLoadouts.mixed") : undefined}>
              {t("materiaLoadouts.applyToAll", { count: blocking.length, plural: blocking.length === 1 ? "" : "s" })}
            </SectionTitle>
            <div className="rb-tabs" role="tablist">
              {strategyOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  className="rb-tab"
                  data-nav=""
                  aria-selected={globalStrategy === option.value}
                  onClick={() => applyGlobalStrategy(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <SectionTitle>{t("materiaLoadouts.perSlotOverrides")}</SectionTitle>
            <div className="rb-rows">
              {blocking.map((conflict) => {
                const resolution = resolutions[conflict.id] || "best-match";
                return (
                  <SelectRow
                    key={conflict.id}
                    label={formatConflictMessage(t, conflict)}
                    value={resolution}
                    options={strategyOptions}
                    onChange={(value) => setResolutions({ ...resolutions, [conflict.id]: value })}
                  />
                );
              })}
            </div>
          </div>
        )}

        {!conflicts.length && !gearConflicts.length && (
          <p className="pc-inline-ok">
            <Icons.CircleCheck size={16} aria-hidden />
            {t("materiaLoadouts.conflict.noConflicts")}
          </p>
        )}
      </div>
    </DialogShell>
  );
}

function formatConflictMessage(t: TFunction, conflict: LoadoutApplyConflict): string {
  const container = conflict.container ? localizeContainer(t, conflict.container) : "";
  const character = localizeCharacterName(t, conflict.characterId, characterName(conflict.characterId));
  const materia = conflict.materia?.name || t("materia.title");
  const slotLabel = conflict.materia
    ? t("materiaLoadouts.slotLabel", { container: localizeContainer(t, conflict.materia.container), slot: conflict.materia.slot + 1 })
    : "";

  if (conflict.type === "missing-materia") {
    return t("materiaLoadouts.conflict.missing", { materia, slotLabel });
  }

  if (conflict.type === "materia-in-use" && conflict.currentOwner !== undefined) {
    const owner = localizeCharacterName(t, conflict.currentOwner, characterName(conflict.currentOwner));
    const planned = /already planned/u.test(conflict.message);
    return planned
      ? t("materiaLoadouts.conflict.inUsePlanned", {
        container,
        materia,
        owner,
        slot: (conflict.slot ?? 0) + 1,
        slotLabel,
      })
      : t("materiaLoadouts.conflict.equippedBy", { materia, owner, slotLabel });
  }

  if (conflict.type === "unverified-capacity") {
    return t("materiaLoadouts.conflict.unverifiedCapacity", { character, container });
  }

  if (conflict.type === "overflow-capacity") {
    const match = conflict.message.match(/^(.+) (weapon|armor) gear \((.+)\) has (\d+) materia slots? \((.+)\)\. Recipe slots? ([\d, ]+) would overflow\.$/u);
    if (match) {
      return t("materiaLoadouts.conflict.overflow", {
        character: localizeCharacterName(t, conflict.characterId, match[1]),
        container: localizeContainer(t, match[2] as LoadoutMateriaContainer),
        gear: match[3],
        pattern: match[5],
        plural: Number(match[4]) === 1 ? "" : "s",
        slotPlural: match[6].includes(",") ? "s" : "",
        slots: match[6],
        totalSlots: match[4],
      });
    }
  }

  return conflict.message;
}
