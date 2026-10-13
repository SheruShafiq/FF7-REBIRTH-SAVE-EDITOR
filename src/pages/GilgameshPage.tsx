/**
 * Gilgamesh Rebattle — a headline, fully-verified feature, given its own
 * page so it's easy to find (linked from the Featured group on the menu).
 */
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { GilgameshRebattle } from "../components/GilgameshRebattle";
import { Badge, GameButton, Icons, PageHeader } from "../components/ui";
import { assetPath } from "../core/assets";
import { useHints } from "../input/hints";
import { useSave } from "../providers/SaveProvider";
import "./pages-c.css";

export default function GilgameshPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { createBackup } = useSave();

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.overview", "Overview") },
  ]);

  return (
    <div className="rb-page" data-section="gilgamesh">
      <PageHeader
        title={t("gilgamesh.title", "Gilgamesh Rebattle")}
        badges={<Badge tone="success" icon={Icons.CircleCheck}>{t("gilgamesh.verified", "Verified in game")}</Badge>}
        description={t("gilgamesh.intro", "Replay the Gilgamesh summon gauntlet. Revert to the verified phase that lets you redo the gauntlet or refight Gilgamesh himself. Always keep a backup before applying.")}
        actions={(
          <>
            <GameButton
              variant="ghost"
              icon={Icons.FlaskConical}
              description={t("gilgamesh.labsDesc", "Diagnostics and hidden-progress candidates")}
              onClick={() => navigate("/experimental")}
            >
              {t("gilgamesh.openLabs", "Diagnostics & Labs")}
            </GameButton>
            <GameButton
              icon={Icons.Archive}
              description={t("shell.backupOriginalDesc", "Write a timestamped backup copy of the original, unedited save file")}
              onClick={() => void createBackup()}
            >
              {t("shell.backup", "Backup")}
            </GameButton>
          </>
        )}
      />

      <div className="pc-gil">
        <GilgameshRebattle />
        <div className="pc-gil__art" aria-hidden>
          <img src={assetPath("game-assets/characters/renders/gilgamesh.webp")} alt="" loading="lazy" />
        </div>
      </div>
    </div>
  );
}
