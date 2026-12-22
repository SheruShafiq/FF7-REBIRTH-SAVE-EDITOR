/**
 * Entry screen: drop or pick a ff7rebirth*.sav file. Shows the developer
 * promo and language switcher; redirects into the editor once a valid save
 * is loaded.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";

import { hasDesktopBridge } from "../adapters/fileAdapter";
import { requestedPath } from "../app/requestedPath";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { PrivacyButton } from "../components/privacy/PrivacyButton";
import { SceneBackdrop } from "../components/SceneBackdrop";
import { PromoCard } from "../components/PromoCard";
import { SaveFolder } from "../components/SaveFolder";
import { GameButton, Icons } from "../components/ui";
import { assetPath } from "../core/assets";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";

export default function LoadPage() {
  const { t } = useTranslation();
  const { isValidSave, isLoading, openFile, loadFile } = useSave();
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    document.title = t("shell.appName");
  }, [t]);

  useHints([
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "custom", keys: "Drag & Drop", label: t("file.dropHint", "Drop a .sav file anywhere") },
  ]);

  if (isValidSave) {
    return <Navigate to={requestedPath()} replace />;
  }

  return (
    <div
      className="rb-app rb-load-screen"
      onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        void loadFile(event.dataTransfer.files[0], "drop");
      }}
    >
      <SceneBackdrop mode="vivid" />
      <header className="rb-load-screen__top">
        <PrivacyButton />
        <LanguageSwitcher />
      </header>

      <main className="rb-load">
        <div className="rb-load__stack">
          <img className="rb-load__logo" src={assetPath("game-assets/rebirth-logo.png")} alt="Final Fantasy VII Rebirth" />

          <div className={`rb-load__dropzone${dragOver ? " rb-load__dropzone--over" : ""}`}>
            <Icons.Upload className="rb-load__drop-icon" size={30} strokeWidth={1.8} aria-hidden />
            <span className="rb-load__title">{t("file.dropTitle", "Drop your save here")}</span>
            <span className="rb-load__hint">{t("app.saveNameHint")}</span>
            <GameButton
              variant="primary"
              icon={Icons.FolderOpen}
              disabled={isLoading}
              description={t("file.selectFileDesc", "Pick a ff7rebirth save file from disk")}
              onClick={() => void openFile()}
            >
              {isLoading ? t("file.loading", "Loading…") : t("file.selectFile")}
            </GameButton>
          </div>

          <ul className="rb-load__facts">
            {!hasDesktopBridge() && (
              <li>
                <Icons.FolderOpen size={16} aria-hidden />
                <span>{t("file.where")}<SaveFolder /></span>
              </li>
            )}
            <li><Icons.ShieldCheck size={16} aria-hidden /><span>{t("file.staysHere")}</span></li>
            <li><Icons.Archive size={16} aria-hidden /><span>{t("file.copyFirst")}</span></li>
            {!hasDesktopBridge() && <li><Icons.Download size={16} aria-hidden /><span>{t("file.afterSaving")}</span></li>}
          </ul>

          <PromoCard compact />
        </div>
      </main>
    </div>
  );
}
