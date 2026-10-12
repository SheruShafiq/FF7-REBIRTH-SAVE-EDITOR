/**
 * Persistent editor shell, modeled on the in-game menus: no web chrome, no
 * sidebar. The Main Menu page IS the navigation; every page returns to it
 * with Esc / pad-B, and PgUp/PgDn (bumpers) cycle between sections. A slim
 * translucent strip at the top carries the breadcrumb and save actions; the
 * bottom bar shows the focused control's description, button hints, and
 * playtime/gil, exactly like the game.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { assetPath } from "../core/assets";
import { APP_ROUTES } from "../app/routes";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { LifestreamBg } from "../components/LifestreamBg";
import { DialogShell, GameButton } from "../components/ui";
import type { BulkAddCategory } from "../core/model";
import { useDescription } from "../input/description";
import { HintBar, useHints } from "../input/hints";
import { formatInventorySafetyIssue, useSave } from "../providers/SaveProvider";
import { isSfxEnabled, playSfx, setSfxEnabled, subscribeSfxPreference } from "../sfx";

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
  const navigate = useNavigate();
  const location = useLocation();
  const { isValidSave, saveFile, playtime, gil, exportSave, createBackup, ejectSave, getRecoverySave, pendingSafetyExport, resolveSafetyExport } = useSave();
  const { text: description } = useDescription();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => isSfxEnabled());
  const [searchParams, setSearchParams] = useSearchParams();

  const bulkCategory = searchParams.get(BULK_PARAM) as BulkAddCategory | null;
  const importOpen = searchParams.get(IMPORT_PARAM) === "1";
  const diffOpen = searchParams.get(DIFF_PARAM) === "1";
  const isHome = location.pathname === "/home";
  const activeRoute = APP_ROUTES.find((route) => route.path === location.pathname);
  const anyDialogOpen = paletteOpen || !!bulkCategory || importOpen || diffOpen || !!pendingSafetyExport;

  const closeParam = useCallback((key: string) => {
    setSearchParams((params) => {
      params.delete(key);
      return params;
    }, { replace: true });
  }, [setSearchParams]);

  useEffect(() => subscribeSfxPreference(setSoundEnabled), []);

  useHints(isHome ? [
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "search", label: t("hints.search", "Search") },
    { action: "save", label: t("hints.save", "Save") },
  ] : [
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.menu", "Main Menu") },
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

  return (
    <div className="rb-app">
      <LifestreamBg />
      <div className="rb-backdrop-lines" />

      <header className="rb-topstrip">
        <div className="rb-topstrip__left">
          {!isHome && (
            <button
              type="button"
              className="rb-back"
              data-nav=""
              onClick={() => { playSfx("cancel"); navigate("/home"); }}
            >
              <span className="rb-back__diamond" aria-hidden />
              {t("nav.home", "Main Menu")}
            </button>
          )}
          {!isHome && activeRoute && (
            <span className="rb-topstrip__crumb">{t(activeRoute.labelKey, activeRoute.fallback)}</span>
          )}
                    <img className="rb-load__logo_editor" src={assetPath("game-assets/rebirth-logo.png")} alt="Final Fantasy VII Rebirth" />

        </div>
        <div className="rb-topstrip__right">
          <span className="rb-topstrip__file">
            {saveFile!.filename}
            {saveFile!.dirty && <span className="rb-dirty-dot" title={t("shell.unsaved", "Unsaved changes")} />}
          </span>
          <GameButton size="sm" variant="ghost" description={t("shell.searchDesc", "Search every tool and field (Ctrl+K)")} sfx={null} onClick={() => { playSfx("sidebar_open"); setPaletteOpen(true); }}>
            ◇ {t("shell.search", "Search")}
          </GameButton>
          <GameButton
            size="sm"
            variant="ghost"
            description={soundEnabled
              ? t("shell.soundOffDesc", "Mute UI sound effects")
              : t("shell.soundOnDesc", "Enable UI sound effects")}
            sfx={null}
            onClick={() => {
              if (soundEnabled) {
                playSfx("toggle_off");
                setSfxEnabled(false);
              } else {
                setSfxEnabled(true);
                playSfx("toggle_on");
              }
            }}
          >
            {soundEnabled ? t("shell.soundOn", "Sound On") : t("shell.soundOff", "Muted")}
          </GameButton>
          <GameButton size="sm" variant="ghost" description={t("shell.backupOriginalDesc", "Write a timestamped backup copy of the original, unedited save file")} onClick={() => void createBackup()}>
            {t("shell.backup", "Backup")}
          </GameButton>
          <GameButton size="sm" variant="primary" description={t("shell.saveDesc", "Write changes to the save file (Ctrl+S)")} onClick={() => void exportSave(false)}>
            {t("shell.save", "Save")}
          </GameButton>
          <GameButton size="sm" variant="ghost" description={t("shell.saveAsDesc", "Write the edited save to a new file")} onClick={() => void exportSave(true)}>
            {t("shell.saveAs", "Save As")}
          </GameButton>
          <GameButton size="sm" variant="ghost" description={t("shell.ejectDesc", "Close this save and return to the load screen")} sfx={null} onClick={ejectSave}>
            {t("shell.eject", "Eject")}
          </GameButton>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="rb-content">
        <ErrorBoundary getRecoverySave={getRecoverySave} resetKeys={[location.pathname]}>
          <Outlet />
        </ErrorBoundary>
      </main>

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
