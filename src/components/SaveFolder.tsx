import { useState } from "react";
import { useTranslation } from "react-i18next";

import { announce } from "../input/announce";
import { GameButton, Icons } from "./ui";

/** Can be pasted into the address bar of the Windows file explorer. */
const SAVE_FOLDER = "%USERPROFILE%\\Documents\\My Games\\FINAL FANTASY VII REBIRTH\\Steam";

/** The folder with the Steam saves and a button that copies it. */
export function SaveFolder() {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(SAVE_FOLDER);
      setCopied(true);
      announce(t("file.folderCopied"));
    } catch {
      setCopied(false); // The path can still be selected and copied by hand.
    }
  }

  return (
    <span className="rb-folder">
      <code>{SAVE_FOLDER}</code>
      <GameButton size="sm" icon={copied ? Icons.Check : Icons.Copy} aria-label={t("file.copyFolderNamed")} onClick={() => void copy()}>
        {copied ? t("file.copied") : t("file.copyFolder")}
      </GameButton>
    </span>
  );
}
