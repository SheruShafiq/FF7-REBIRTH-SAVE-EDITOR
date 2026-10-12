/**
 * Persistent section navigation (the game's left-hand menu column). Always
 * visible on wide screens; on narrow screens it is an off-canvas drawer that
 * the top bar's menu button opens.
 */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router-dom";

import { APP_ROUTES, NAV_GROUPS, type AppRouteDef } from "../app/routes";
import { Icons } from "../components/ui";
import { useSetDescription } from "../input/description";
import { playSfx } from "../sfx";

interface SideNavProps {
  /** Drawer state on narrow screens (ignored when the nav is docked). */
  open: boolean;
  onClose: () => void;
}

function RouteBadge({ route }: { route: AppRouteDef }) {
  const { t } = useTranslation();
  if (route.badge === "experimental") {
    return <span className="rb-nav__flag rb-nav__flag--labs" title={t("nav.badge.experimental", "Experimental")}>β</span>;
  }
  if (route.badge === "guarded") {
    return <span className="rb-nav__flag rb-nav__flag--warning" title={t("nav.badge.guarded", "Preview before apply")}>!</span>;
  }
  return null;
}

export function SideNav({ open, onClose }: SideNavProps) {
  const { t } = useTranslation();
  const { set, clear } = useSetDescription();
  const navRef = useRef<HTMLElement>(null);
  const overview = APP_ROUTES.find((route) => route.path === "/home");

  // Drawer: Esc / pad-B closes it, and it traps the gamepad cursor while open.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav || !open) return;
    const onBack = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    nav.addEventListener("game-back", onBack);
    (nav.querySelector<HTMLElement>("[aria-current='page']") ?? nav.querySelector<HTMLElement>("[data-nav]"))?.focus();
    return () => nav.removeEventListener("game-back", onBack);
  }, [open, onClose]);

  function item(route: AppRouteDef) {
    const description = t(route.descriptionKey, route.descriptionFallback);
    return (
      <NavLink
        key={route.path}
        to={route.path}
        end
        data-nav=""
        className={({ isActive }) => `rb-nav__item${isActive ? " rb-nav__item--active" : ""}`}
        onClick={() => { playSfx("select"); onClose(); }}
        onMouseEnter={() => set(description)}
        onMouseLeave={() => clear(description)}
        onFocus={() => set(description)}
        onBlur={() => clear(description)}
      >
        {route.icon
          ? <img className="rb-nav__icon" src={route.icon} alt="" aria-hidden />
          : <Icons.LayoutDashboard className="rb-nav__icon" size={18} aria-hidden />}
        <span className="rb-nav__label">{t(route.labelKey, route.fallback)}</span>
        <RouteBadge route={route} />
      </NavLink>
    );
  }

  return (
    <>
      {open && <div className="rb-nav-scrim" onClick={onClose} aria-hidden />}
      <nav
        ref={navRef}
        className={`rb-nav${open ? " rb-nav--open" : ""}`}
        aria-label={t("shell.navigation", "Navigation")}
        {...(open ? { "data-nav-scope": "" } : {})}
      >
        <div className="rb-nav__scroll">
          {overview && (
            <NavLink
              to="/home"
              end
              data-nav=""
              className={({ isActive }) => `rb-nav__item rb-nav__item--overview${isActive ? " rb-nav__item--active" : ""}`}
              onClick={() => { playSfx("select"); onClose(); }}
            >
              <Icons.LayoutDashboard className="rb-nav__icon rb-nav__icon--svg" size={18} aria-hidden />
              <span className="rb-nav__label">{t("nav.overview", "Overview")}</span>
            </NavLink>
          )}
          {NAV_GROUPS.map((group) => {
            const routes = APP_ROUTES.filter((route) => route.group === group.id && route.path !== "/home");
            if (!routes.length) return null;
            return (
              <div key={group.id} className={`rb-nav__group${group.id === "featured" ? " rb-nav__group--featured" : ""}`}>
                <div className="rb-nav__heading">{t(group.labelKey, group.fallback)}</div>
                {routes.map(item)}
              </div>
            );
          })}
        </div>
      </nav>
    </>
  );
}
