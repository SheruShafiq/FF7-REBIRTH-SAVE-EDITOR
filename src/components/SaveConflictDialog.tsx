/** Desktop: the game (or cloud sync) wrote to the open save after it was opened or last saved. */
import { useTranslation } from "react-i18next";

import { useSave } from "../providers/SaveProvider";
import { formatSavedAt } from "./saveSummary";
import { DialogShell, GameButton, Icons } from "./ui";

export function SaveConflictDialog() {
  const { t, i18n } = useTranslation();
  const { pendingConflict, resolveConflict } = useSave();

  if (!pendingConflict) return null;

  const { changedAt, filename } = pendingConflict;

  return (
    <DialogShell
      open
      sfx={false}
      width={640}
      title={t("saveConflict.title")}
      onClose={() => resolveConflict("cancel")}
      actions={(
        <>
          <GameButton variant="primary" icon={Icons.SaveAll} onClick={() => resolveConflict("save-as")}>{t("saveConflict.saveAs")}</GameButton>
          <GameButton icon={Icons.FolderOpen} onClick={() => resolveConflict("reload")}>{t("saveConflict.reload")}</GameButton>
          <GameButton variant="warn" icon={Icons.Save} onClick={() => resolveConflict("overwrite")}>{t("saveConflict.overwrite")}</GameButton>
        </>
      )}
    >
      <p className="rb-note">
        {changedAt
          ? t("saveConflict.bodyWithTime", { filename, time: formatSavedAt(changedAt, i18n.language) })
          : t("saveConflict.body", { filename })}
      </p>
      <p className="rb-note">{t("saveConflict.choices")}</p>
    </DialogShell>
  );
}
