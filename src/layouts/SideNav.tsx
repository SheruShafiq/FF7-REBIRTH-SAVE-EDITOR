/**
 * Persistent section navigation (the game's left-hand menu column). Always
 * visible on wide screens; on narrow screens it is an off-canvas drawer that
 * the top bar's menu button opens.
 */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { MENU_ROUTES, NAV_GROUPS, routesInGroup, type AppRouteDef } from "../app/routes";
import { useModalFocus } from "../components/ui";
import { useSetDescription } from "../input/description";
import { playSfx } from "../sfx";

interface SideNavProps {
  /** Drawer state on narrow screens (ignored when the nav is docked). */
  open: boolean;
  /** Path of the menu entry the current page belongs to. */
  activePath: string | undefined;
  onClose: () => void;
}

function RouteBadge({ route }: { route: AppRouteDef }) {
  const { t } = useTranslation();
  if (route.badge === "experimental") {
    return <span className="rb-nav__flag rb-nav__flag--labs" role="img" aria-label={t("nav.badge.experimental", "Experimental")} title={t("nav.badge.experimental", "Experimental")}>β</span>;
  }
  if (route.badge === "guarded") {
    return <span className="rb-nav__flag rb-nav__flag--warning" role="img" aria-label={t("nav.badge.guarded", "Preview before apply")} title={t("nav.badge.guarded", "Preview before apply")}>!</span>;
  }
  return null;
}

export function SideNav({ open, activePath, onClose }: SideNavProps) {
  const { t } = useTranslation();
  const { set, clear } = useSetDescription();
  const navRef = useRef<HTMLElement>(null);

  useModalFocus(navRef, {
    open,
    onClose,
    initialFocus: (nav) => nav.querySelector<HTMLElement>("[aria-current='page']") ?? nav.querySelector<HTMLElement>("[data-nav]"),
  });

  // The menu is longer than a small window: keep the current page in view.
  useEffect(() => {
    navRef.current?.querySelector("[aria-current='page']")?.scrollIntoView?.({ block: "nearest" });
  }, [activePath]);

  function item(route: AppRouteDef) {
    const isOverview = route.path === "/home";
    const isActive = route.path === activePath;
    const description = t(route.descriptionKey, route.descriptionFallback);
    return (
      <Link
        key={route.path}
        to={route.path}
        data-nav=""
        aria-current={isActive ? "page" : undefined}
        className={`rb-nav__item${isOverview ? " rb-nav__item--overview" : ""}${isActive ? " rb-nav__item--active" : ""}`}
        onClick={() => { playSfx("select"); onClose(); }}
        onMouseEnter={() => set(description)}
        onMouseLeave={() => clear(description)}
        onFocus={() => set(description)}
        onBlur={() => clear(description)}
      >
        <span className="rb-nav__diamond" aria-hidden />
        <span className="rb-nav__label">{isOverview ? t("nav.overview") : t(route.labelKey, route.fallback)}</span>
        <RouteBadge route={route} />
      </Link>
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
          {MENU_ROUTES.filter((route) => route.path === "/home").map(item)}
          {NAV_GROUPS.map((group) => {
            const routes = routesInGroup(group.id);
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
