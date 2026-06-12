/**
 * Persistent editor shell: top bar (file + save actions), main-menu style
 * side navigation, routed content, and the in-game bottom bar (description,
 * button hints, playtime/gil). Guards all editor routes behind a loaded save.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, NavLink, Outlet, useSearchParams } from "react-router-dom";

import { APP_ROUTES, NAV_GROUPS } from "../app/routes";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { Chip, DialogShell, GameButton } from "../components/ui";
import { assetCssUrl, assetPath } from "../core/assets";
import type { BulkAddCategory } from "../core/model";
import { useDescription } from "../input/description";
import { HintBar, useHints } from "../input/hints";
import { formatInventorySafetyIssue, useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";

const CommandPalette = lazy(async () => import("../components/CommandPalette").then((m) => ({ default: m.CommandPalette })));
const BulkInventoryDialog = lazy(async () => import("../components/BulkInventoryDialog").then((m) => ({ default: m.BulkInventoryDialog })));
const SectionImportDialog = lazy(async () => import("../components/SectionImportDialog").then((m) => ({ default: m.SectionImportDialog })));
const SaveDiffDialog = lazy(async () => import("../components/SaveDiffDialog").then((m) => ({ default: m.SaveDiffDialog })));
const DesktopUpdatePrompt = lazy(async () => import("../components/DesktopUpdatePrompt").then((m) => ({ default: m.DesktopUpdatePrompt })));

export const BULK_PARAM = "bulk";
export const IMPORT_PARAM = "import";
export const DIFF_PARAM = "diff";

export function EditorLayout() {
  const { t } = useTranslation();
  const { isValidSave, saveFile, playtime, gil, exportSave, createBackup, ejectSave, pendingSafetyExport, resolveSafetyExport } = useSave();
  const { text: description } = useDescription();
  const [navOpen, setNavOpen] = useState(() => window.innerWidth > 860);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const bulkCategory = searchParams.get(BULK_PARAM) as BulkAddCategory | null;
  const importOpen = searchParams.get(IMPORT_PARAM) === "1";
  const diffOpen = searchParams.get(DIFF_PARAM) === "1";

  const closeParam = useCallback((key: string) => {
    setSearchParams((params) => {
      params.delete(key);
      return params;
    }, { replace: true });
  }, [setSearchParams]);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.back", "Back") },
    { action: "search", label: t("hints.search", "Search") },
    { action: "save", label: t("hints.save", "Save") },
  ]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        playSfx("sidebar_open");
        setPaletteOpen(true);
      } else if (key === "s") {
        event.preventDefault();
        void exportSave(event.shiftKey);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exportSave]);

  // Pad "menu/start" opens the palette too.
  useEffect(() => {
    const onMenu = () => setPaletteOpen(true);
    window.addEventListener("game-menu", onMenu);
    return () => window.removeEventListener("game-menu", onMenu);
  }, []);

  if (!isValidSave) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="rb-app" style={{ "--rb-bg-image": assetCssUrl("game-assets/backgrounds/menu-bg.png") } as React.CSSProperties}>
      <div className="rb-backdrop-lines" />

      <header className="rb-topbar">
        <GameButton
          size="sm"
          variant="ghost"
          aria-label={t("shell.toggleNav", "Toggle navigation")}
          sfx={null}
          onClick={() => {
            playSfx(navOpen ? "sidebar_close" : "sidebar_open");
            setNavOpen((open) => !open);
          }}
        >
          ☰
        </GameButton>
        <div className="rb-topbar__brand">
          <img src={assetPath("game-assets/rebirth-logo.png")} alt="FF7 Rebirth" />
        </div>
        <div className="rb-topbar__file">
          <Chip tone="cyan">{saveFile!.filename}</Chip>
          {saveFile!.dirty && (
            <>
              <span className="rb-dirty-dot" aria-hidden />
              <span className="rb-muted" style={{ fontSize: 12 }}>{t("shell.unsaved", "Unsaved changes")}</span>
            </>
          )}
        </div>
        <div className="rb-topbar__actions">
          <GameButton size="sm" variant="ghost" description={t("shell.searchDesc", "Search every tool and field (Ctrl+K)")} onClick={() => { playSfx("sidebar_open"); setPaletteOpen(true); }}>
            ◇ {t("shell.search", "Search")}
          </GameButton>
          <GameButton size="sm" variant="ghost" description={t("shell.backupDesc", "Write a timestamped backup copy of the save")} onClick={() => void createBackup()}>
            {t("shell.backup", "Backup")}
          </GameButton>
          <GameButton size="sm" variant="primary" description={t("shell.saveDesc", "Write changes to the save file (Ctrl+S)")} onClick={() => void exportSave(false)}>
            {t("shell.save", "Save")}
          </GameButton>
          <GameButton size="sm" description={t("shell.saveAsDesc", "Write the edited save to a new file")} onClick={() => void exportSave(true)}>
            {t("shell.saveAs", "Save As")}
          </GameButton>
          <GameButton size="sm" variant="ghost" description={t("shell.ejectDesc", "Close this save and return to the load screen")} sfx={null} onClick={ejectSave}>
            {t("shell.eject", "Eject")}
          </GameButton>
          <LanguageSwitcher />
        </div>
      </header>

      <div className="rb-main">
        <nav className={`rb-sidenav${navOpen ? "" : " rb-sidenav--collapsed"}`} aria-label={t("shell.navigation", "Navigation")}>
          {NAV_GROUPS.map((group) => {
            const routes = APP_ROUTES.filter((route) => route.group === group.id);
            if (!routes.length) return null;
            return (
              <div key={group.id}>
                <div className="rb-sidenav__group">{t(group.labelKey, group.fallback)}</div>
                <div className="rb-menu-list">
                  {routes.map((route) => (
                    <NavItem key={route.path} route={route} onNavigate={() => { if (window.innerWidth <= 860) setNavOpen(false); }} />
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        <main className="rb-content">
          <Outlet />
        </main>
      </div>

      <footer className="rb-statusbar">
        <span className="rb-statusbar__desc">{description}</span>
        <HintBar />
        <span className="rb-statusbar__meta">
          <span><span className="rb-meta-ico">⏱</span>{playtime}</span>
          <span><span className="rb-meta-ico">◎</span>{gil.toLocaleString()}</span>
        </span>
      </footer>

      {/* Global dialogs */}
      <Suspense fallback={null}>
        {paletteOpen && <CommandPalette open onClose={() => setPaletteOpen(false)} />}
        {bulkCategory && <BulkInventoryDialog open category={bulkCategory} onClose={() => closeParam(BULK_PARAM)} />}
        {importOpen && <SectionImportDialog open onClose={() => closeParam(IMPORT_PARAM)} />}
        {diffOpen && <SaveDiffDialog open onClose={() => closeParam(DIFF_PARAM)} />}
        <DesktopUpdatePrompt />
      </Suspense>

      <DialogShell
        open={!!pendingSafetyExport}
        title={t("app.inventoryRiskDialog.title")}
        onClose={() => resolveSafetyExport(false)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => resolveSafetyExport(false)}>{t("common.cancel")}</GameButton>
            <GameButton variant="warn" onClick={() => resolveSafetyExport(true)}>
              {t("app.inventoryRiskDialog.saveAnyway")}
            </GameButton>
          </>
        )}
      >
        <p className="rb-muted" style={{ marginTop: 0 }}>{t("app.inventoryRiskDialog.body")}</p>
        <div className="rb-rows">
          {(pendingSafetyExport?.warnings ?? []).map((warning, index) => (
            <div className="rb-subhead" key={`${warning.type}-${warning.slot ?? "global"}-${index}`}>
              {formatInventorySafetyIssue(warning, t)}
            </div>
          ))}
        </div>
      </DialogShell>
    </div>
  );
}

function NavItem({ route, onNavigate }: { route: (typeof APP_ROUTES)[number]; onNavigate: () => void }) {
  const { t } = useTranslation();
  const { set, clear } = useDescription();
  const description = t(route.descriptionKey, route.descriptionFallback);

  return (
    <NavLink
      to={route.path}
      end={route.path === "/materia"}
      className="rb-menu-item"
      data-nav=""
      onClick={() => { playSfx("nav"); onNavigate(); }}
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
    </NavLink>
  );
}
