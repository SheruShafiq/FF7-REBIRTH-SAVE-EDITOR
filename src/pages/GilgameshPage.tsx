/**
 * Gilgamesh Rebattle — a headline, fully-verified feature, given its own
 * page so it's easy to find (linked from the Featured group on the menu).
 */
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { GilgameshRebattle } from "../components/GilgameshRebattle";
import { Chip, GameButton, PillHeader } from "../components/ui";
import { assetPath } from "../core/assets";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";

export default function GilgameshPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { createBackup } = useSave();

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.menu", "Main Menu") },
  ]);

  return (
    <div
      className="rb-page"
      data-section="gilgamesh"
      style={{ "--rb-hero-accent": "rgba(255, 180, 84, 0.12)" } as React.CSSProperties}
    >
      <div className="rb-page__head">
        <PillHeader>{t("gilgamesh.title", "Gilgamesh Rebattle")}</PillHeader>
        <Chip tone="green">✓ {t("gilgamesh.verified", "Verified in game")}</Chip>
        <div className="rb-page__head-actions">
          <GameButton size="sm" description={t("shell.backupOriginalDesc", "Write a timestamped backup copy of the original, unedited save file")} onClick={() => void createBackup()}>
            {t("shell.backup", "Backup")}
          </GameButton>
        </div>
      </div>

      <p className="rb-muted" style={{ margin: "0 0 16px", fontSize: 13, maxWidth: 720 }}>
        {t("gilgamesh.intro", "Replay the Gilgamesh summon gauntlet. Revert to the verified phase that lets you redo the gauntlet or refight Gilgamesh himself. Always keep a backup before applying.")}
      </p>

      <div className="rb-equip-stage" style={{ minHeight: "min(620px, calc(100vh - 240px))" }}>
        <div className="rb-equip-stage__rail">
          <GilgameshRebattle />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <GameButton size="sm" variant="ghost" description={t("gilgamesh.labsDesc", "Diagnostics and hidden-progress candidates")} onClick={() => navigate("/experimental")}>
              {t("gilgamesh.openLabs", "Diagnostics & Labs")}
            </GameButton>
          </div>
        </div>
        <div className="rb-equip-stage__render">
          <img src={assetPath("game-assets/characters/renders/gilgamesh.webp")} alt="" loading="lazy" />
        </div>
      </div>
    </div>
  );
}
