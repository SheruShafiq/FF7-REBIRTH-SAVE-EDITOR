/**
 * Main Menu — the navigation hub, styled like the in-game main menu: large
 * diamond-bulleted entries on the left over a readability scrim, the active
 * party standing in the scene on the right with member cards beneath,
 * save status and the developer promo tucked at the bottom.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { APP_ROUTES, NAV_GROUPS } from "../app/routes";
import { PromoCard } from "../components/PromoCard";
import { Chip } from "../components/ui";
import { assetPath } from "../core/assets";
import { readPartyFormation, PARTY_FORMATION_EMPTY_ID } from "../domain/rebirth/partyFormation";
import { useDescription } from "../input/description";
import { useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";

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
  const { saveFile } = useSave();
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
    <div className="rb-home">
      <div className="rb-home__scroll">
        {/* Left: the menu */}
        <nav className="rb-home__menu" aria-label={t("shell.navigation", "Navigation")}>
          {NAV_GROUPS.map((group) => {
            const routes = APP_ROUTES.filter((route) => route.group === group.id && route.path !== "/home");
            if (!routes.length) return null;
            return (
              <div key={group.id}>
                <div className="rb-menu-group">{t(group.labelKey, group.fallback)}</div>
                <div className={`rb-menu-list${group.id === "featured" ? " rb-menu-list--featured" : ""}`}>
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
        </nav>

        {/* Right: the scene — party renders, member cards, save status, promo */}
        <div className="rb-home__hero">
          <div className="rb-home__renders" aria-hidden>
            {party.members.slice(0, 3).map((memberId) => {
              const visual = CHARACTER_VISUAL_IDS[memberId];
              if (!visual) return null;
              return (
                <img
                  key={memberId}
                  className="rb-home__render"
                  src={assetPath(`game-assets/characters/renders/${visual.id}.png`)}
                  alt=""
                  loading="lazy"
                />
              );
            })}
          </div>

          {party.members.length > 0 && (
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
                    onClick={() => { playSfx("select"); navigate("/party"); }}
                    onMouseEnter={() => set(t("tools.activeParty.description", "Change who loads into the party — leaders, guests, Zack and Sephiroth included."))}
                    onMouseLeave={() => clear(t("tools.activeParty.description", "Change who loads into the party — leaders, guests, Zack and Sephiroth included."))}
                  >
                    {party.leader === memberId && <span className="rb-party-card__leader">{t("home.leader", "Leader")}</span>}
                    <img src={assetPath(`game-assets/characters/portraits/${visual.id}.png`)} alt={visual.label} />
                    <span className="rb-party-card__name">{t(`characters.${visual.id}`, visual.label)}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="rb-panel rb-savecard">
            <span className="rb-savecard__name">{saveFile!.filename}</span>
            {saveFile!.dirty
              ? <Chip tone="warn">{t("shell.unsaved", "Unsaved changes")}</Chip>
              : <Chip tone="green">{t("shell.clean", "Clean")}</Chip>}
          </div>

          <PromoCard />
        </div>
      </div>
    </div>
  );
}
