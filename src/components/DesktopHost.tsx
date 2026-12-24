/** Mounted once above the routes in the desktop app, so its dialogs also work on the start screen. */
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { DEFAULT_NATIVE_TEXTS, type DesktopNativeTexts } from "../desktop/desktopBridge";
import { useSave } from "../providers/SaveProvider";
import { DesktopUpdatePrompt } from "./DesktopUpdatePrompt";
import { RestoreBackupDialog } from "./RestoreBackupDialog";
import { SaveConflictDialog } from "./SaveConflictDialog";

export function DesktopHost() {
  const { t, i18n } = useTranslation();
  const { backupSlot } = useSave();

  useEffect(() => {
    const keys = Object.keys(DEFAULT_NATIVE_TEXTS) as (keyof DesktopNativeTexts)[];
    const texts = Object.fromEntries(keys.map((key) => [key, t(`desktopNative.${key}`)])) as DesktopNativeTexts;

    void window.ff7Desktop!.setNativeTexts(texts);
  }, [i18n.language, t]);

  return (
    <>
      <DesktopUpdatePrompt />
      <SaveConflictDialog />
      {backupSlot && <RestoreBackupDialog key={backupSlot.target} slot={backupSlot} />}
    </>
  );
}
