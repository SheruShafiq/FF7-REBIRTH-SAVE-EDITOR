/** Desktop: lists the backups next to a save and puts one back. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { DesktopBackup } from "../desktop/desktopBridge";
import { useSave, type BackupSlot } from "../providers/SaveProvider";
import "./desktop.css";
import { formatPlaytime, formatSavedAt } from "./saveSummary";
import { DialogShell, GameButton, Icons } from "./ui";

export function RestoreBackupDialog({ slot }: { slot: BackupSlot }) {
  const { t, i18n } = useTranslation();
  const { restoreBackup, showBackups } = useSave();
  const [backups, setBackups] = useState<DesktopBackup[] | undefined>();
  const [chosen, setChosen] = useState<DesktopBackup | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    window.ff7Desktop!.listBackups(slot.target).then(
      (list) => { if (current) setBackups(list); },
      () => { if (current) setBackups([]); },
    );
    return () => { current = false; };
  }, [slot.target]);

  const describe = (backup: DesktopBackup): string => [
    formatSavedAt(backup.savedAt, i18n.language),
    formatPlaytime(backup.playtimeSeconds),
    `${backup.gil.toLocaleString()} ${t("shell.gil")}`,
  ].join(" · ");

  async function restore(backup: DesktopBackup): Promise<void> {
    setBusy(true);
    // A restored backup is opened, which closes this dialog.
    await restoreBackup(slot, backup.filename);
    setBusy(false);
  }

  return (
    <DialogShell
      open
      width={640}
      title={t("backups.title", { filename: slot.filename })}
      description={t("backups.description")}
      onClose={() => showBackups(null)}
      actions={chosen ? (
        <>
          <GameButton sfx="cancel" disabled={busy} onClick={() => setChosen(undefined)}>{t("common.cancel")}</GameButton>
          <GameButton variant="primary" icon={Icons.RotateCcw} disabled={busy} onClick={() => void restore(chosen)}>
            {t("backups.restore")}
          </GameButton>
        </>
      ) : <GameButton sfx="cancel" onClick={() => showBackups(null)}>{t("common.close", "Close")}</GameButton>}
    >
      {chosen ? (
        <p className="rb-note">{t("backups.confirm", { backup: describe(chosen), filename: slot.filename })}</p>
      ) : (
        <>
          {backups?.length === 0 && <p className="rb-note">{t("backups.none")}</p>}
          <ul className="rb-slots__list">
            {(backups ?? []).map((backup) => (
              <li key={backup.filename} className="rb-slot">
                <span className="rb-slot__info" title={backup.filename}>
                  <span className="rb-slot__name">{describe(backup)}</span>
                  <span className="rb-slot__meta">{backup.edited ? t("backups.fromEditor") : t("backups.fromGame")}</span>
                </span>
                <GameButton size="sm" onClick={() => setChosen(backup)}>{t("backups.restore")}</GameButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </DialogShell>
  );
}
