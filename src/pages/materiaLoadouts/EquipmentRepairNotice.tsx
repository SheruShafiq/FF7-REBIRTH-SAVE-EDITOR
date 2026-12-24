/**
 * Offers to put right what version 1.3.0 left behind: summons and materia marked as
 * worn by nobody, and materia in slots the armor does not have. Nothing is changed
 * until the user asks for it.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { GameButton, Icons } from "../../components/ui";
import { characterName } from "../../domain/rebirth/materiaLoadouts";
import { localizeCharacterName } from "../../i18nUtils";
import { useSave } from "../../providers/SaveProvider";
import { useToast } from "../../providers/toastContext";
import { playSfx } from "../../sfx";
import "../pages-c.css";

const KINDS = ["ownerMark", "strandedMateria"] as const;

export function EquipmentRepairNotice() {
  const { i18n, t } = useTranslation();
  const toast = useToast();
  const { editor, notifyChange, revision } = useSave();
  const problems = useMemo(() => {
    void revision;
    return editor.getRepairableEquipment();
  }, [editor, revision]);

  return KINDS.map((kind) => {
    const found = problems.filter((problem) => problem.kind === kind);

    if (!found.length) return null;

    const list = new Intl.ListFormat(i18n.language, { style: "long", type: "conjunction" }).format(
      found.slice(0, 8).map((problem) => t("equipmentRepair.entry", {
        character: localizeCharacterName(t, problem.characterId, characterName(problem.characterId)),
        item: problem.item,
      })),
    );

    return (
      <div key={kind} className="rb-callout-box rb-callout-box--warning" role="status">
        <Icons.AlertTriangle size={16} aria-hidden />
        <div className="pc-callout-body">
          <span className="pc-callout-title">{t(`equipmentRepair.${kind}.title`)}</span>
          <span>{t(`equipmentRepair.${kind}.body`)}</span>
          <span>{list}{found.length > 8 ? ` ${t("equipmentRepair.more", { count: found.length - 8 })}` : ""}</span>
          <div className="rb-cluster">
            <GameButton
              size="sm"
              icon={Icons.Check}
              sfx={null}
              onClick={() => {
                const count = editor.repairEquipment(kind);
                playSfx("confirm");
                toast.success(t("equipmentRepair.done", { count }));
                notifyChange();
              }}
            >
              {t("equipmentRepair.action")}
            </GameButton>
          </div>
        </div>
      </div>
    );
  });
}
