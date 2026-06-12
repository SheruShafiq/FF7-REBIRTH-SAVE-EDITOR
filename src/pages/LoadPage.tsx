/**
 * Entry screen: drop or pick a ff7rebirth*.sav file. Shows the developer
 * promo and language switcher; redirects into the editor once a valid save
 * is loaded.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";

import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { PromoCard } from "../components/PromoCard";
import { GameButton } from "../components/ui";
import { assetCssUrl, assetPath } from "../core/assets";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";

export default function LoadPage() {
  const { t } = useTranslation();
  const { isValidSave, isLoading, openFile, loadFile } = useSave();
  const [dragOver, setDragOver] = useState(false);

  useHints([
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "custom", keys: "Drag & Drop", label: t("file.dropHint", "Drop a .sav file anywhere") },
  ]);

  if (isValidSave) {
    return <Navigate to="/home" replace />;
  }

  return (
    <div
      className="rb-app"
      style={{ "--rb-bg-image": assetCssUrl("game-assets/rebirth-background.png") } as React.CSSProperties}
      onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        void loadFile(event.dataTransfer.files[0]);
      }}
    >
      <div className="rb-backdrop-lines" />
      <header className="rb-topbar" style={{ borderBottom: "none", background: "transparent", justifyContent: "flex-end" }}>
        <LanguageSwitcher />
      </header>

      <div className="rb-load">
        <div className="rb-load__stack">
          <img className="rb-load__logo" src={assetPath("game-assets/rebirth-logo.png")} alt="Final Fantasy VII Rebirth" />

          <div className={`rb-load__dropzone${dragOver ? " rb-load__dropzone--over" : ""}`}>
            <GameButton
              variant="primary"
              disabled={isLoading}
              description={t("file.selectFileDesc", "Pick a ff7rebirth save file from disk")}
              onClick={() => void openFile()}
            >
              ◇ {isLoading ? t("file.loading", "Loading…") : t("file.selectFile")}
            </GameButton>
            <span className="rb-muted" style={{ fontSize: 12.5, textAlign: "center" }}>
              {t("app.saveNameHint")}
            </span>
          </div>

          <PromoCard />
        </div>
      </div>
    </div>
  );
}
