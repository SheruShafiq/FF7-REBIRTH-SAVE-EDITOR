/**
 * Main Menu — the in-game style hub. Left: diamond menu of every feature.
 * Right: live save card, the active party read from the save bytes, and the
 * developer promo.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { APP_ROUTES, NAV_GROUPS } from "../app/routes";
import { PromoCard } from "../components/PromoCard";
import { Chip, GameButton, PillHeader } from "../components/ui";
import { assetPath } from "../core/assets";
import { readPartyFormation, PARTY_FORMATION_EMPTY_ID } from "../domain/rebirth/partyFormation";
import { useDescription } from "../input/description";
import { useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";
import { BULK_PARAM, DIFF_PARAM, IMPORT_PARAM } from "../layouts/EditorLayout";

const CHARACTER_VISUAL_IDS: Record<number, { id: string; label: string }> = {
  0: { id: "cloud", label: "Cloud" },
  1: { id: "barret", label: "Barret" },
  2: { id: "tifa", label: "Tifa" },
  3: { id: "aerith", label: "Aerith" },
  4: { id: "red-xiii", label: "Red XIII" },
  5: { id: "yuffie", label: "Yuffie" },
  6: { id: "cait-sith", label: "Cait Sith" },
  7: { id: "zack", label: "Zack" },
  8: { id: "sephiroth", label: "Sephiroth" },
};

export default function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { saveFile, playtime, gil } = useSave();
  const { set, clear } = useDescription();

  const party = useMemo(() => {
    try {
      const snapshot = readPartyFormation(saveFile!.dataView);
      return {
        members: snapshot.active.filter((id) => id !== PARTY_FORMATION_EMPTY_ID),
        leader: snapshot.leader,
      };
    } catch {
      return { members: [] as number[], leader: -1 };
    }
  }, [saveFile]);

  return (
    <div className="rb-page">
      <div className="rb-page__head">
        <PillHeader>{t("nav.home", "Main Menu")}</PillHeader>
      </div>

      <div className="rb-home">
        <div className="rb-home__menu">
          {NAV_GROUPS.map((group) => {
            const routes = APP_ROUTES.filter((route) => route.group === group.id && route.path !== "/home");
            if (!routes.length) return null;
            return (
              <div key={group.id}>
                <div className="rb-sidenav__group">{t(group.labelKey, group.fallback)}</div>
                <div className="rb-menu-list">
                  {routes.map((route) => {
                    const description = t(route.descriptionKey, route.descriptionFallback);
                    return (
                      <button
                        key={route.path}
                        type="button"
                        className="rb-menu-item"
                        data-nav=""
                        onClick={() => { playSfx("select"); navigate(route.path); }}
                        onMouseEnter={() => set(description)}
                        onMouseLeave={() => clear(description)}
                        onFocus={() => set(description)}
                        onBlur={() => clear(description)}
                      >
                        {route.icon && <img className="rb-menu-item__icon" src={route.icon} alt="" loading="lazy" />}
                        <span>{t(route.labelKey, route.fallback)}</span>
                        {route.badge === "verified" && <span className="rb-menu-item__badge">✓</span>}
                        {route.badge === "guarded" && <span className="rb-menu-item__badge rb-menu-item__badge--warn">!</span>}
                        {route.badge === "experimental" && <span className="rb-menu-item__badge rb-menu-item__badge--exp">β</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="rb-home__hero">
          <div className="rb-panel rb-savecard">
            <div className="rb-savecard__row">
              <span className="rb-savecard__name">{saveFile!.filename}</span>
              {saveFile!.dirty
                ? <Chip tone="warn">{t("shell.unsaved", "Unsaved changes")}</Chip>
                : <Chip tone="green">{t("shell.clean", "Clean")}</Chip>}
            </div>
            <div className="rb-savecard__row rb-muted" style={{ fontSize: 13 }}>
              <span><span className="rb-meta-ico">⏱</span> {playtime}</span>
              <span><span className="rb-meta-ico">◎</span> {gil.toLocaleString()} {t("home.gil", "Gil")}</span>
            </div>
          </div>

          {party.members.length > 0 && (
            <div>
              <div className="rb-subhead">{t("home.activeParty", "Active Party")}</div>
              <div className="rb-home__party">
                {party.members.map((memberId) => {
                  const visual = CHARACTER_VISUAL_IDS[memberId];
                  if (!visual) return null;
                  return (
                    <button
                      key={memberId}
                      type="button"
                      className="rb-party-card"
                      data-nav=""
                      style={{ background: "var(--rb-stat-panel)", border: "1px solid var(--rb-border-soft)", cursor: "pointer" }}
                      onClick={() => { playSfx("select"); navigate("/party"); }}
                    >
                      {party.leader === memberId && <span className="rb-party-card__leader">{t("home.leader", "Leader")}</span>}
                      <img src={assetPath(`game-assets/characters/portraits/${visual.id}.png`)} alt={visual.label} />
                      <span className="rb-party-card__name">{t(`characters.${visual.id}`, visual.label)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className="rb-subhead">{t("home.quickActions", "Quick Actions")}</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <GameButton size="sm" description={t("home.bulkMateriaDesc", "Add many materia at once")} onClick={() => navigate(`/materia?${BULK_PARAM}=materia`)}>
                {t("home.bulkMateria", "Bulk Add Materia")}
              </GameButton>
              <GameButton size="sm" description={t("home.bulkItemsDesc", "Add many items at once")} onClick={() => navigate(`/inventory?${BULK_PARAM}=items`)}>
                {t("home.bulkItems", "Bulk Add Items")}
              </GameButton>
              <GameButton size="sm" description={t("home.importDesc", "Copy selected sections from another save")} onClick={() => navigate(`/operations?${IMPORT_PARAM}=1`)}>
                {t("home.import", "Import from Save")}
              </GameButton>
              <GameButton size="sm" description={t("home.diffDesc", "Compare the current edits against a snapshot")} onClick={() => navigate(`/operations?${DIFF_PARAM}=1`)}>
                {t("home.diff", "Save Diff")}
              </GameButton>
              <GameButton size="sm" variant="warn" description={t("home.resetsDesc", "Queen's Blood and World Intel reset operations")} onClick={() => navigate("/operations")}>
                {t("home.resets", "Reset Operations")}
              </GameButton>
            </div>
          </div>

          <PromoCard />
        </div>
      </div>
    </div>
  );
}
