/**
 * Persistent editor shell, modeled on the in-game menus: a docked section
 * menu on the left (a drawer on narrow screens), a slim top bar with the save
 * actions, and a bottom bar with the focused control's description, button
 * hints, and playtime/gil. Esc / pad-B returns to the Overview, and
 * PgUp/PgDn (bumpers) cycle between sections.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { track } from "../analytics";
import { assetPath } from "../core/assets";
import { APP_ROUTES } from "../app/routes";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { PrivacyButton } from "../components/privacy/PrivacyButton";
import { usePrivacyDialogOpen } from "../components/privacy/privacyDialogStore";
import { SceneBackdrop } from "../components/SceneBackdrop";
import { DialogShell, GameButton, IconButton, Icons, Kbd } from "../components/ui";
import type { BulkAddCategory } from "../core/model";
import { useDescriptionText } from "../input/description";
import { HintBar, useHints } from "../input/hints";
import { formatInventorySafetyIssue, useSave } from "../providers/SaveProvider";
import { isSfxEnabled, playSfx, setSfxEnabled, subscribeSfxPreference } from "../sfx";
import { NAV_GROUPS } from "../app/routes";
import { SideNav } from "./SideNav";

const CommandPalette = lazy(async () => import("../components/CommandPalette").then((m) => ({ default: m.CommandPalette })));
const BulkInventoryDialog = lazy(async () => import("../components/BulkInventoryDialog").then((m) => ({ default: m.BulkInventoryDialog })));
const SectionImportDialog = lazy(async () => import("../components/SectionImportDialog").then((m) => ({ default: m.SectionImportDialog })));
const SaveDiffDialog = lazy(async () => import("../components/SaveDiffDialog").then((m) => ({ default: m.SaveDiffDialog })));
const RestartToUpdateButton = lazy(async () => import("../components/DesktopUpdatePrompt").then((m) => ({ default: m.RestartToUpdateButton })));

export const BULK_PARAM = "bulk";
export const IMPORT_PARAM = "import";
export const DIFF_PARAM = "diff";

export function EditorLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { isValidSave, saveFile, playtime, gil, exportSave, createBackup, currentSlot, desktopRuntime, showBackups, ejectSave, getRecoverySave, pendingSafetyExport, resolveSafetyExport } = useSave();
  const description = useDescriptionText();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => isSfxEnabled());
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const [searchParams, setSearchParams] = useSearchParams();
  const privacyOpen = usePrivacyDialogOpen();

  const bulkCategory = searchParams.get(BULK_PARAM) as BulkAddCategory | null;
  const importOpen = searchParams.get(IMPORT_PARAM) === "1";
  const diffOpen = searchParams.get(DIFF_PARAM) === "1";
  const isHome = location.pathname === "/home";
  const activeRoute = APP_ROUTES.find((route) => route.path === location.pathname);
  const routeGroup = activeRoute && !isHome ? NAV_GROUPS.find((group) => group.id === activeRoute.group) : undefined;
  // Skip the group crumb when it would just repeat the page name ("Operations › Operations").
  const activeGroup = routeGroup && activeRoute && t(routeGroup.labelKey, routeGroup.fallback) !== t(activeRoute.labelKey, activeRoute.fallback)
    ? routeGroup
    : undefined;
  const bulkOpen = !!bulkCategory;
  const anyDialogOpen = paletteOpen || navOpen || bulkOpen || importOpen || diffOpen || !!pendingSafetyExport || privacyOpen;

  const closeParam = useCallback((key: string) => {
    setSearchParams((params) => {
      params.delete(key);
      return params;
    }, { replace: true });
  }, [setSearchParams]);

  useEffect(() => subscribeSfxPreference(setSoundEnabled), []);

  // The deep-link dialogs are reported as events; their query parameters never are.
  useEffect(() => {
    if (isValidSave && bulkOpen) track("dialog_open", { dialog: "bulk" });
  }, [bulkOpen, isValidSave]);
  useEffect(() => {
    if (isValidSave && importOpen) track("dialog_open", { dialog: "import" });
  }, [importOpen, isValidSave]);
  useEffect(() => {
    if (isValidSave && diffOpen) track("dialog_open", { dialog: "diff" });
  }, [diffOpen, isValidSave]);

  useHints(isHome ? [
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "search", label: t("hints.search", "Search") },
    { action: "save", label: t("hints.save", "Save") },
  ] : [
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.overview", "Overview") },
    { action: "tabs", label: t("hints.sections", "Sections") },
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

  // Esc / pad-B returns to the Main Menu when no dialog is consuming it.
  useEffect(() => {
    function onBack(event: Event): void {
      if (event.defaultPrevented || anyDialogOpen || isHome) return;
      playSfx("cancel");
      navigate("/home");
    }
    window.addEventListener("game-back", onBack);
    return () => window.removeEventListener("game-back", onBack);
  }, [anyDialogOpen, isHome, navigate]);

  // Bumpers / PgUp / PgDn cycle through sections like character tabs.
  useEffect(() => {
    function cycle(delta: number): void {
      if (anyDialogOpen) return;
      const index = APP_ROUTES.findIndex((route) => route.path === location.pathname);
      const next = APP_ROUTES[(Math.max(index, 0) + delta + APP_ROUTES.length) % APP_ROUTES.length];
      playSfx("tab");
      navigate(next.path);
    }
    const onPrev = () => cycle(-1);
    const onNext = () => cycle(1);
    window.addEventListener("game-tab-prev", onPrev);
    window.addEventListener("game-tab-next", onNext);
    return () => {
      window.removeEventListener("game-tab-prev", onPrev);
      window.removeEventListener("game-tab-next", onNext);
    };
  }, [anyDialogOpen, location.pathname, navigate]);

  // Pad "menu/start" opens the palette.
  useEffect(() => {
    const onMenu = () => setPaletteOpen(true);
    window.addEventListener("game-menu", onMenu);
    return () => window.removeEventListener("game-menu", onMenu);
  }, []);

  if (!isValidSave) {
    return <Navigate to="/" replace />;
  }

  function toggleSound(): void {
    if (soundEnabled) {
      playSfx("toggle_off");
      setSfxEnabled(false);
    } else {
      setSfxEnabled(true);
      playSfx("toggle_on");
    }
    track("sfx_toggle", { state: soundEnabled ? "off" : "on" });
  }

  return (
    <div className={`rb-app rb-shell${isHome ? " rb-shell--home" : ""}`}>
      <SceneBackdrop mode={isHome ? "vivid" : "dim"} />

      <header className="rb-topbar">
        <IconButton
          className="rb-topbar__menu"
          icon={Icons.Menu}
          label={t("shell.openMenu", "Open menu")}
          sfx="sidebar_open"
          onClick={() => setNavOpen(true)}
        />
        <button type="button" className="rb-topbar__brand" data-nav="" onClick={() => { playSfx("select"); navigate("/home"); }} aria-label={t("nav.overview", "Overview")}>
          <img src={assetPath("icons/app-icon.png")} alt="" />
          <span className="rb-topbar__brandtext">
            <span>{t("shell.brand", "Rebirth")}</span>
            <small>{t("shell.brandSub", "Save Editor")}</small>
          </span>
        </button>
        <div className="rb-topbar__crumbs" aria-live="polite">
          {activeGroup && <span className="rb-topbar__group">{t(activeGroup.labelKey, activeGroup.fallback)}</span>}
          {activeGroup && <Icons.ChevronRight size={14} className="rb-topbar__sep" aria-hidden />}
          <span className="rb-topbar__page">{isHome ? t("nav.overview", "Overview") : activeRoute ? t(activeRoute.labelKey, activeRoute.fallback) : ""}</span>
        </div>

        <button
          type="button"
          className="rb-topbar__search"
          data-nav=""
          onClick={() => { playSfx("sidebar_open"); setPaletteOpen(true); }}
          aria-label={t("shell.search", "Search")}
        >
          <Icons.Search size={15} aria-hidden />
          <span className="rb-topbar__search-text">{t("shell.searchPlaceholder", "Search tools and fields")}</span>
          <Kbd>Ctrl K</Kbd>
        </button>

        <div className="rb-topbar__file" title={saveFile!.filename}>
          <span className="rb-topbar__filename">{saveFile!.filename}</span>
          {saveFile!.dirty
            ? <span className="rb-badge rb-badge--warning">{t("shell.unsaved", "Unsaved changes")}</span>
            : <span className="rb-badge rb-badge--success">{t("shell.saved", "Saved")}</span>}
        </div>

        <div className="rb-topbar__actions">
          {desktopRuntime && <Suspense fallback={null}><RestartToUpdateButton /></Suspense>}
          <IconButton icon={Icons.Archive} label={t("shell.backup", "Backup")} description={t("shell.backupOriginalDesc", "Write a timestamped backup copy of the original, unedited save file")} onClick={() => void createBackup()} />
          {currentSlot && <IconButton icon={Icons.History} label={t("backups.open")} description={t("backups.description")} onClick={() => showBackups(currentSlot)} />}
          <IconButton icon={Icons.SaveAll} label={t("shell.saveAs", "Save As")} description={t("shell.saveAsDesc", "Write the edited save to a new file")} onClick={() => void exportSave(true)} />
          <GameButton size="sm" variant="primary" icon={Icons.Save} className="rb-topbar__save" description={t("shell.saveDesc", "Write changes to the save file (Ctrl+S)")} onClick={() => void exportSave(false)}>
            {t("shell.save", "Save")}
          </GameButton>
          <span className="rb-topbar__divider" aria-hidden />
          <IconButton
            icon={soundEnabled ? Icons.Volume2 : Icons.VolumeX}
            label={soundEnabled ? t("shell.soundOffDesc", "Mute UI sound effects") : t("shell.soundOnDesc", "Enable UI sound effects")}
            sfx={null}
            onClick={toggleSound}
          />
          <LanguageSwitcher compact />
          <PrivacyButton compact />
          <IconButton icon={Icons.LogOut} label={t("shell.eject", "Eject")} description={t("shell.ejectDesc", "Close this save and return to the load screen")} sfx={null} onClick={ejectSave} />
        </div>
      </header>

      <SideNav open={navOpen} onClose={closeNav} />

      <main className="rb-main" id="main">
        <ErrorBoundary getRecoverySave={getRecoverySave} resetKeys={[location.pathname]}>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="rb-statusbar">
        <span className="rb-statusbar__desc">{description}</span>
        <HintBar />
        <span className="rb-statusbar__meta">
          <span className="rb-statusbar__stat" title={t("shell.playtime", "Playtime")}><Icons.Clock size={13} aria-hidden />{playtime}</span>
          <span className="rb-statusbar__stat" title={t("shell.gil", "Gil")}><Icons.Coins size={13} aria-hidden />{gil.toLocaleString()}</span>
        </span>
      </footer>

      {/* Global dialogs */}
      <Suspense fallback={null}>
        {paletteOpen && <CommandPalette open onClose={() => setPaletteOpen(false)} />}
        {bulkCategory && <BulkInventoryDialog open category={bulkCategory} onClose={() => closeParam(BULK_PARAM)} />}
        {importOpen && <SectionImportDialog open onClose={() => closeParam(IMPORT_PARAM)} />}
        {diffOpen && <SaveDiffDialog open onClose={() => closeParam(DIFF_PARAM)} />}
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
        <p className="rb-note">{t("app.inventoryRiskDialog.body")}</p>
        <ul className="rb-issue-list">
          {(pendingSafetyExport?.warnings ?? []).map((warning, index) => (
            <li key={`${warning.type}-${warning.slot ?? "global"}-${index}`}>
              <Icons.AlertTriangle size={15} aria-hidden />
              <span>{formatInventorySafetyIssue(warning, t)}</span>
            </li>
          ))}
        </ul>
      </DialogShell>
    </div>
  );
}
