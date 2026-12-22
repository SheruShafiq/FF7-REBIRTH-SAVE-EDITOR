/** Conflict review dialog shown before a loadout is written to the save. */
import type { TFunction } from "i18next";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { DialogShell, GameButton, Icons, SectionTitle, SelectRow } from "../../components/ui";
import type { LoadoutApplyConflict, LoadoutCharacterChange, LoadoutConflictResolution, LoadoutGearConflict } from "../../core/model";
import { characterName } from "../../domain/rebirth/materiaLoadouts";
import { localizeCharacterName, localizeContainer } from "../../i18nUtils";
import { playSfx } from "../../sfx";
import { formatGearConflict } from "./gearConflicts";
import "../pages-c.css";

export function ApplyReviewDialog({ changes, conflicts, gearConflicts = [], onApply, onClose, open, resolutions, setResolutions, warnings }: {
  /** Every change applying makes with the current choices. */
  changes: LoadoutCharacterChange[];
  /** Materia that needs a choice. */
  conflicts: LoadoutApplyConflict[];
  /** Gear (weapon/armor/accessory/summon) that is skipped unless a swap is chosen. */
  gearConflicts?: LoadoutGearConflict[];
  onApply: () => void;
  onClose: () => void;
  open: boolean;
  resolutions: Record<string, LoadoutConflictResolution>;
  setResolutions: (value: Record<string, LoadoutConflictResolution>) => void;
  warnings: LoadoutApplyConflict[];
}) {
  const { i18n, t } = useTranslation();
  const blocking = conflicts;
  const swappable = gearConflicts.filter((conflict) => conflict.canSwap);
  const skipped = gearConflicts.filter((conflict) => !conflict.canSwap);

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

  const strategyOptions: Array<{ value: LoadoutConflictResolution; label: string }> = [
    { value: "best-match", label: t("materiaLoadouts.conflict.bestMatch") },
    { value: "replace", label: t("materiaLoadouts.conflict.replace") },
    { value: "skip", label: t("materiaLoadouts.conflict.skip") },
    { value: "auto-create", label: t("materiaLoadouts.conflict.autoCreate") },
  ];

  return (
    <DialogShell
      open={open}
      width={680}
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
        <div className="rb-stack rb-stack--sm">
          <SectionTitle>{t("materiaLoadouts.changes.title")}</SectionTitle>
          {changes.length === 0 && <p className="rb-note">{t("materiaLoadouts.changes.none")}</p>}
          <ChangeList changes={changes.filter((change) => change.isTarget)} />
          {changes.some((change) => !change.isTarget) && (
            <>
              <SectionTitle>{t("materiaLoadouts.changes.others")}</SectionTitle>
              <ChangeList changes={changes.filter((change) => !change.isTarget)} />
            </>
          )}
        </div>

        {warnings.length > 0 && (
          <div className="rb-callout-box rb-callout-box--warning">
            <Icons.AlertTriangle size={16} aria-hidden />
            <ul className="pc-bullets">
              {warnings.map((warning) => (
                <li key={`${warning.id}-${warning.type}`}>{formatConflictMessage(t, i18n.language, warning)}</li>
              ))}
            </ul>
          </div>
        )}

        {skipped.length > 0 && (
          <div className="rb-callout-box rb-callout-box--warning">
            <Icons.AlertTriangle size={16} aria-hidden />
            <div className="pc-callout-body">
              <span className="pc-callout-title">{t("materiaLoadouts.gearConflict.title")}</span>
              <span>{t("materiaLoadouts.gearConflict.intro")}</span>
              <ul className="pc-bullets">
                {skipped.map((conflict) => (
                  <li key={conflict.id}>{formatGearConflict(t, conflict)}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {swappable.length > 0 && (
          <div className="rb-stack rb-stack--sm">
            <SectionTitle>{t("materiaLoadouts.swap.title")}</SectionTitle>
            {swappable.map((conflict) => (
              <div key={conflict.id} className="rb-stack rb-stack--sm">
                <p className="rb-note">
                  {t("materiaLoadouts.swap.line", {
                    character: localizeCharacterName(t, conflict.characterId, characterName(conflict.characterId)),
                    item: conflict.itemName ?? t(`materiaLoadouts.${conflict.field}`),
                    owner: localizeCharacterName(t, conflict.currentOwner!, characterName(conflict.currentOwner!)),
                  })}
                </p>
                <SelectRow
                  label={t(`materiaLoadouts.${conflict.field}`)}
                  value={resolutions[conflict.id] === "swap" ? "swap" : "skip"}
                  options={[
                    { value: "skip", label: t("materiaLoadouts.swap.skip") },
                    { value: "swap", label: t("materiaLoadouts.swap.swap") },
                  ]}
                  onChange={(value) => setResolutions({ ...resolutions, [conflict.id]: value as LoadoutConflictResolution })}
                />
              </div>
            ))}
          </div>
        )}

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
                    label={formatConflictMessage(t, i18n.language, conflict)}
                    value={resolution}
                    options={strategyOptions}
                    onChange={(value) => setResolutions({ ...resolutions, [conflict.id]: value })}
                  />
                );
              })}
            </div>
          </div>
        )}

        {!conflicts.length && !gearConflicts.length && !warnings.length && changes.length > 0 && (
          <p className="pc-inline-ok">
            <Icons.CircleCheck size={16} aria-hidden />
            {t("materiaLoadouts.conflict.noConflicts")}
          </p>
        )}
      </div>
    </DialogShell>
  );
}

function ChangeList({ changes }: { changes: LoadoutCharacterChange[] }) {
  const { i18n, t } = useTranslation();
  const list = new Intl.ListFormat(i18n.language, { style: "long", type: "conjunction" });
  const names = (entries: LoadoutCharacterChange["gained"]) => list.format(entries.map((entry) => (entry.level === undefined ? entry.name : t("materiaLoadouts.changes.materia", { level: entry.level, name: entry.name }))));

  return (
    <div className="pc-changes">
      {changes.map((change) => (
        <div key={change.characterId} className="pc-change">
          <span className="pc-change__name">{localizeCharacterName(t, change.characterId, characterName(change.characterId))}</span>
          {change.gear.map((gear) => (
            <span key={gear.field} className="pc-change__line">
              {t("materiaLoadouts.changes.gear", {
                field: t(`materiaLoadouts.${gear.field}`),
                from: gear.from ?? t("common.empty"),
                to: gear.to ?? t("common.empty"),
              })}
            </span>
          ))}
          {change.gained.length > 0 && (
            <span className="pc-change__line">{t("materiaLoadouts.changes.gained", { materia: names(change.gained) })}</span>
          )}
          {change.lost.length > 0 && (
            <span className="pc-change__line">{t("materiaLoadouts.changes.lost", { materia: names(change.lost) })}</span>
          )}
        </div>
      ))}
    </div>
  );
}

function formatConflictMessage(t: TFunction, language: string, conflict: LoadoutApplyConflict): string {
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
    return t("materiaLoadouts.conflict.unverifiedCapacity", { character, container, limit: conflict.limit });
  }

  if (conflict.type === "overflow-capacity") {
    return t("materiaLoadouts.conflict.overflow", {
      character,
      gear: conflict.gearName,
      materia: new Intl.ListFormat(language, { style: "long", type: "conjunction" }).format(conflict.leftOut ?? []),
      totalSlots: conflict.limit,
    });
  }

  if (conflict.type === "summon-materia") {
    return t("materiaLoadouts.conflict.summonMateria", { materia, slotLabel });
  }

  return conflict.message;
}
