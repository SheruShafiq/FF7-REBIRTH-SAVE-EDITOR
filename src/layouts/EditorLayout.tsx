/**
 * Persistent editor shell, modeled on the in-game menus: a docked section
 * menu on the left (a drawer on narrow screens), a slim top bar with the save
 * actions, and a bottom bar with the focused control's description, button
 * hints, and playtime/gil. Esc / pad-B returns to the Overview, and
 * Alt+PgUp/PgDn (bumpers) cycle between sections.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { track } from "../analytics";
import { assetPath } from "../core/assets";
import { clearRequestedPath, rememberRequestedPath } from "../app/requestedPath";
import { MENU_ROUTES, NAV_GROUPS, pageForPath } from "../app/routes";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { PrivacyButton } from "../components/privacy/PrivacyButton";
import { SceneBackdrop } from "../components/SceneBackdrop";
import { DialogShell, GameButton, IconButton, Icons, Kbd } from "../components/ui";
import type { BulkAddCategory } from "../core/model";
import { useDescriptionText } from "../input/description";
import { HintBar, useHints } from "../input/hints";
import { isLayerOpen } from "../input/InputProvider";
import { formatInventorySafetyIssue, useSave } from "../providers/SaveProvider";
import { isSfxEnabled, playSfx, setSfxEnabled, subscribeSfxPreference } from "../sfx";
import { SideNav } from "./SideNav";
import { usePageFocus } from "./usePageFocus";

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
  const { isValidSave, saveFile, playtime, gil, exportSave, createBackup, currentSlot, desktopRuntime, showBackups, ejectSave, getRecoverySave, pendingSafetyExport, resolveSafetyExport, setSnapshotBytes } = useSave();
  const description = useDescriptionText();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => isSfxEnabled());
  const [navOpen, setNavOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const hadSaveRef = useRef(false);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const [searchParams, setSearchParams] = useSearchParams();

  const bulkCategory = searchParams.get(BULK_PARAM) as BulkAddCategory | null;
  const importOpen = searchParams.get(IMPORT_PARAM) === "1";
  const diffOpen = searchParams.get(DIFF_PARAM) === "1";
  const isHome = location.pathname === "/home";
  const { route: activeRoute, rawFields } = pageForPath(location.pathname);
  const pageName = isHome ? t("nav.overview") : activeRoute ? t(activeRoute.labelKey, activeRoute.fallback) : "";
  const routeGroup = activeRoute && !isHome ? NAV_GROUPS.find((group) => group.id === activeRoute.group) : undefined;
  // Skip the group crumb when it would just repeat the page name ("Operations › Operations").
  const activeGroup = routeGroup && activeRoute && t(routeGroup.labelKey, routeGroup.fallback) !== pageName
    ? routeGroup
    : undefined;
  const bulkOpen = !!bulkCategory;

  const closeParam = useCallback((key: string) => {
    setSearchParams((params) => {
      params.delete(key);
      return params;
    }, { replace: true });
  }, [setSearchParams]);

  useEffect(() => subscribeSfxPreference(setSoundEnabled), []);

  usePageFocus(location.pathname);

  useEffect(() => {
    if (!isValidSave) return;
    document.title = [rawFields && t("challenge.rawFields"), pageName, t("shell.appName")].filter(Boolean).join(" - ");
  }, [isValidSave, pageName, rawFields, t]);

  useEffect(() => {
    hadSaveRef.current ||= isValidSave;
    if (isValidSave) clearRequestedPath();
    else if (!hadSaveRef.current) rememberRequestedPath(location.pathname + location.search);
  }, [isValidSave, location.pathname, location.search]);

  // The docked menu of a wide window is never "open".
  useEffect(() => {
    const wide = window.matchMedia?.("(min-width: 1025px)");
    if (!wide) return undefined;
    const onChange = () => { if (wide.matches) setNavOpen(false); };
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, []);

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
    { action: "search", label: t("hints.search", "Search") },
    { action: "save", label: t("hints.save", "Save") },
  ]);

  useEffect(() => {
    // Another dialog keeps the keyboard until it is closed.
    function openPalette(): void {
      if (isLayerOpen()) return;
      playSfx("sidebar_open");
      setPaletteOpen(true);
    }
    function onKeyDown(event: KeyboardEvent): void {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        if (!event.repeat) openPalette();
      } else if (key === "s") {
        event.preventDefault();
        if (!event.repeat) void exportSave(event.shiftKey);
      }
    }
    const onSave = () => void exportSave(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("game-menu", openPalette);
    window.addEventListener("game-save", onSave);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("game-menu", openPalette);
      window.removeEventListener("game-save", onSave);
    };
  }, [exportSave]);

  // Esc / pad-B goes one level up when no dialog takes it.
  const parentPath = rawFields && activeRoute ? activeRoute.path : "/home";
  useEffect(() => {
    function onBack(event: Event): void {
      if (event.defaultPrevented || isLayerOpen() || isHome) return;
      playSfx("cancel");
      navigate(parentPath);
    }
    window.addEventListener("game-back", onBack);
    return () => window.removeEventListener("game-back", onBack);
  }, [isHome, navigate, parentPath]);

  // Bumpers / Alt+PgUp / Alt+PgDn go through the pages in the order of the menu.
  const activePath = activeRoute?.path;
  useEffect(() => {
    function cycle(delta: number): void {
      if (isLayerOpen()) return;
      const index = MENU_ROUTES.findIndex((route) => route.path === activePath);
      playSfx("tab");
      navigate(MENU_ROUTES[(Math.max(index, 0) + delta + MENU_ROUTES.length) % MENU_ROUTES.length].path);
    }
    const onPrev = () => cycle(-1);
    const onNext = () => cycle(1);
    window.addEventListener("game-tab-prev", onPrev);
    window.addEventListener("game-tab-next", onNext);
    return () => {
      window.removeEventListener("game-tab-prev", onPrev);
      window.removeEventListener("game-tab-next", onNext);
    };
  }, [activePath, navigate]);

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

  /** After a dialog crashed: close them all and forget the file that caused it. */
  function closeDialogs(): void {
    setPaletteOpen(false);
    setSnapshotBytes(null);
    setSearchParams({}, { replace: true });
  }

  const soundLabel = soundEnabled ? t("shell.soundOffDesc") : t("shell.soundOnDesc");
  const unsaved = saveFile!.dirty;

  return (
    <div className={`rb-app rb-shell${isHome ? " rb-shell--home" : ""}`}>
      <SceneBackdrop mode={isHome ? "vivid" : "dim"} />

      <header className="rb-topbar" inert={navOpen}>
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
        <div className="rb-topbar__crumbs">
          {activeGroup && <span className="rb-topbar__group">{t(activeGroup.labelKey, activeGroup.fallback)}</span>}
          {activeGroup && <Icons.ChevronRight size={14} className="rb-topbar__sep" aria-hidden />}
          <span className="rb-topbar__page">{pageName}</span>
          {rawFields && <Icons.ChevronRight size={14} className="rb-topbar__sep" aria-hidden />}
          {rawFields && <span className="rb-topbar__page">{t("challenge.rawFields")}</span>}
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
          <GameButton size="sm" variant="primary" icon={Icons.Save} className={`rb-topbar__save${unsaved ? " rb-topbar__save--unsaved" : ""}`} description={t("shell.saveDesc", "Write changes to the save file (Ctrl+S)")} onClick={() => void exportSave(false)}>
            {t("shell.save", "Save")}
          </GameButton>
          <span className="rb-topbar__divider" aria-hidden />
          <IconButton
            icon={soundEnabled ? Icons.Volume2 : Icons.VolumeX}
            label={soundLabel}
            sfx={null}
            onClick={toggleSound}
          />
          <LanguageSwitcher compact />
          <PrivacyButton compact />
          <IconButton icon={Icons.LogOut} label={t("shell.eject", "Eject")} description={t("shell.ejectDesc", "Close this save and return to the load screen")} sfx={null} onClick={() => void ejectSave()} />
          <IconButton className="rb-topbar__more" icon={Icons.Ellipsis} label={t("shell.more")} sfx={null} onClick={() => setMoreOpen(true)} />
        </div>
      </header>

      <SideNav open={navOpen} activePath={activePath} onClose={closeNav} />

      <main className="rb-main" id="main" inert={navOpen}>
        <ErrorBoundary getRecoverySave={getRecoverySave} resetKeys={[location.pathname]}>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="rb-statusbar" inert={navOpen}>
        <span className="rb-statusbar__desc">{description}</span>
        <HintBar />
        <span className="rb-statusbar__meta">
          <span className="rb-statusbar__stat" title={t("shell.playtime", "Playtime")}><Icons.Clock size={13} aria-hidden />{playtime}</span>
          <span className="rb-statusbar__stat" title={t("shell.gil", "Gil")}><Icons.Coins size={13} aria-hidden />{gil.toLocaleString()}</span>
        </span>
      </footer>

      {/* Global dialogs */}
      <ErrorBoundary overlay getRecoverySave={getRecoverySave} resetKeys={[location.key]} onReset={closeDialogs}>
      <Suspense fallback={null}>
        {paletteOpen && <CommandPalette open onClose={() => setPaletteOpen(false)} />}
        {bulkCategory && <BulkInventoryDialog open category={bulkCategory} onClose={() => closeParam(BULK_PARAM)} />}
        {importOpen && <SectionImportDialog open onClose={() => closeParam(IMPORT_PARAM)} />}
        {diffOpen && <SaveDiffDialog open onClose={() => closeParam(DIFF_PARAM)} />}
      </Suspense>
      </ErrorBoundary>

      {/* Phones: everything that does not fit next to Save */}
      <DialogShell
        open={moreOpen}
        width={420}
        title={saveFile!.filename}
        description={unsaved ? t("shell.unsaved") : t("shell.saved")}
        onClose={() => setMoreOpen(false)}
      >
        <div className="rb-more">
          <GameButton icon={Icons.SaveAll} onClick={() => { setMoreOpen(false); void exportSave(true); }}>{t("shell.saveAs")}</GameButton>
          <GameButton icon={Icons.Archive} onClick={() => { setMoreOpen(false); void createBackup(); }}>{t("shell.backup")}</GameButton>
          {currentSlot && <GameButton icon={Icons.History} onClick={() => { setMoreOpen(false); showBackups(currentSlot); }}>{t("backups.open")}</GameButton>}
          <GameButton icon={soundEnabled ? Icons.Volume2 : Icons.VolumeX} sfx={null} onClick={toggleSound}>{soundLabel}</GameButton>
          <LanguageSwitcher />
          <PrivacyButton />
          <GameButton icon={Icons.LogOut} sfx={null} onClick={() => { setMoreOpen(false); void ejectSave(); }}>{t("shell.eject")}</GameButton>
        </div>
      </DialogShell>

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
