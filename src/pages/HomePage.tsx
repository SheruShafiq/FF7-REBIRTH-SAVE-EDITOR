/**
 * Overview — the landing page once a save is loaded: a summary of the save
 * (file, status, playtime, gil, party) next to the party renders, then every
 * tool as a card grouped like the side menu. Navigation itself lives in the
 * persistent side menu.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { APP_ROUTES, NAV_GROUPS, type AppRouteDef } from "../app/routes";
import { RouteGlyph } from "../app/routeIcons";
import { PromoCard } from "../components/PromoCard";
import { Badge, GameButton, Icons, SectionTitle, Stat } from "../components/ui";
import { assetPath } from "../core/assets";
import { readPartyFormation, PARTY_FORMATION_EMPTY_ID } from "../domain/rebirth/partyFormation";
import { useDescriptionHandlers } from "../input/description";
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

function ToolCard({ route, featured }: { route: AppRouteDef; featured?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const description = t(route.descriptionKey, route.descriptionFallback);
  const descHandlers = useDescriptionHandlers(description);
  return (
    <button
      type="button"
      className={`rb-tool-card${featured ? " rb-tool-card--featured" : ""}`}
      data-nav=""
      onClick={() => { playSfx("select"); navigate(route.path); }}
      {...descHandlers}
    >
      <span className="rb-tool-card__icon" aria-hidden><RouteGlyph path={route.path} size={20} strokeWidth={1.9} /></span>
      <span className="rb-tool-card__title">
        <span>{t(route.labelKey, route.fallback)}</span>
        {route.badge === "experimental" && <Badge tone="labs">{t("nav.badge.experimental", "Experimental")}</Badge>}
        {route.badge === "guarded" && <Badge tone="warning">{t("nav.badge.guarded", "Preview before apply")}</Badge>}
      </span>
      <span className="rb-tool-card__desc">{description}</span>
    </button>
  );
}

export default function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { saveFile, playtime, gil, createBackup } = useSave();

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

  const featured = APP_ROUTES.filter((route) => route.group === "featured");

  return (
    <div className="rb-page rb-page--wide">
      <section className="rb-overview-hero">
        <div className="rb-overview-hero__info">
          <span className="rb-overview-hero__eyebrow">{t("home.loadedSave", "Loaded save")}</span>
          <div className="rb-overview-hero__file">
            <h1 className="rb-overview-hero__filename">{saveFile!.filename}</h1>
            {saveFile!.dirty
              ? <Badge tone="warning">{t("shell.unsaved", "Unsaved changes")}</Badge>
              : <Badge tone="success">{t("shell.clean", "Clean")}</Badge>}
          </div>
          <div className="rb-overview-hero__stats">
            <Stat label={t("shell.playtime", "Playtime")} value={playtime} />
            <Stat label={t("home.gil", "Gil")} value={gil.toLocaleString()} tone="gold" />
            <Stat label={t("home.activeParty", "Active Party")} value={party.members.length} total={3} />
          </div>
          {party.members.length > 0 && (
            <div className="rb-overview-hero__party">
              {party.members.map((memberId) => {
                const visual = CHARACTER_VISUAL_IDS[memberId];
                if (!visual) return null;
                return (
                  <button
                    key={memberId}
                    type="button"
                    className="rb-member"
                    data-nav=""
                    onClick={() => { playSfx("select"); navigate("/party"); }}
                  >
                    <img src={assetPath(`game-assets/characters/portraits/${visual.id}.png`)} alt="" />
                    <span>{t(`characters.${visual.id}`, visual.label)}</span>
                    {party.leader === memberId && (
                      <span className="rb-member__leader" title={t("home.leader", "Leader")}>
                        <Icons.Crown size={13} aria-label={t("home.leader", "Leader")} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          <div className="rb-overview-hero__actions">
            <GameButton icon={Icons.Users} onClick={() => navigate("/party")}>{t("home.editParty", "Edit party")}</GameButton>
            <GameButton icon={Icons.Archive} variant="ghost" onClick={() => void createBackup()}>{t("shell.backup", "Backup")}</GameButton>
          </div>
        </div>
        <div className="rb-overview-hero__renders" aria-hidden>
          {party.members.slice(0, 3).map((memberId) => {
            const visual = CHARACTER_VISUAL_IDS[memberId];
            if (!visual) return null;
            return (
              <img
                key={memberId}
                className="rb-overview-hero__render"
                src={assetPath(`game-assets/characters/renders/${visual.id}.png`)}
                alt=""
                loading="lazy"
              />
            );
          })}
        </div>
      </section>

      <div>
        <SectionTitle>{t("nav.groups.featured", "Featured")}</SectionTitle>
        <div className="rb-grid">
          {featured.map((route) => <ToolCard key={route.path} route={route} featured />)}
        </div>
      </div>

      {NAV_GROUPS.filter((group) => group.id !== "featured").map((group) => {
        const routes = APP_ROUTES.filter((route) => route.group === group.id && route.path !== "/home");
        if (!routes.length) return null;
        return (
          <div key={group.id}>
            <SectionTitle>{t(group.labelKey, group.fallback)}</SectionTitle>
            <div className="rb-grid">
              {routes.map((route) => <ToolCard key={route.path} route={route} />)}
            </div>
          </div>
        );
      })}

      <PromoCard />
    </div>
  );
}
