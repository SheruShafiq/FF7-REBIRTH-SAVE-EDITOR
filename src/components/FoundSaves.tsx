/** Desktop start screen: the saves in the game's own folder, ready to open or restore. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { DesktopFoundSave } from "../desktop/desktopBridge";
import { useSave } from "../providers/SaveProvider";
import "./desktop.css";
import { formatPlaytime, formatSavedAt } from "./saveSummary";
import { IconButton, Icons } from "./ui";

export function FoundSaves() {
  const { t, i18n } = useTranslation();
  const { desktopRuntime, isLoading, openTarget, showBackups } = useSave();
  const [found, setFound] = useState<DesktopFoundSave[]>([]);

  useEffect(() => {
    if (!desktopRuntime) return undefined;
    let current = true;
    const refresh = (): void => {
      window.ff7Desktop!.findSaves().then(
        (saves) => { if (current) setFound(saves); },
        () => undefined,
      );
    };
    refresh();
    // The game may have saved while the editor was in the background.
    window.addEventListener("focus", refresh);
    return () => {
      current = false;
      window.removeEventListener("focus", refresh);
    };
  }, [desktopRuntime]);

  if (!found.length) return null;

  const severalFolders = new Set(found.map((save) => save.folder)).size > 1;

  return (
    <section className="rb-slots" aria-labelledby="found-saves-title">
      <h2 id="found-saves-title" className="rb-slots__title">{t("foundSaves.title")}</h2>
      <ul className="rb-slots__list rb-slots__list--scroll">
        {found.map((save) => (
          <li key={save.target} className="rb-slot">
            <button type="button" className="rb-slot__open" data-nav="" disabled={isLoading} onClick={() => void openTarget(save.target)}>
              <span className="rb-slot__name">{severalFolders ? `${save.folder} / ${save.filename}` : save.filename}</span>
              <span className="rb-slot__meta">
                {formatSavedAt(save.savedAt, i18n.language)} · {formatPlaytime(save.playtimeSeconds)} · {save.gil.toLocaleString()} {t("shell.gil")}
              </span>
            </button>
            <IconButton
              icon={Icons.History}
              label={t("backups.openFor", { filename: save.filename })}
              onClick={() => showBackups({ filename: save.filename, target: save.target })}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
