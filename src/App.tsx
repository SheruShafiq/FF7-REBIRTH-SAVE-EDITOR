import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import { Copyright } from "@mui/icons-material";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import EjectIcon from "@mui/icons-material/Eject";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import MenuIcon from "@mui/icons-material/Menu";
import MenuOpenIcon from "@mui/icons-material/MenuOpen";
import SaveAsIcon from "@mui/icons-material/SaveAs";
import SaveIcon from "@mui/icons-material/Save";
import SearchIcon from "@mui/icons-material/Search";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import type { TFunction } from "i18next";
import {
  Alert,
  AppBar,
  Box,
  Button,
  Chip,
  CssBaseline,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  LinearProgress,
  Link,
  Stack,
  ThemeProvider,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import { lazy, Suspense, type CSSProperties, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { hasDesktopBridge, openBrowserFile, openDesktopSaveFile, saveEditedFile } from "./adapters/fileAdapter";
import { playSfx } from "./sfx";
import { DeveloperPromoCard } from "./components/DeveloperPromoCard";
import { EditorControls, EditorToolbar, SectionSummary } from "./components/EditorControls";
import { BulkInventoryFab } from "./components/shell/BulkInventoryFab";
import { NavigationDrawer } from "./components/shell/NavigationDrawer";
import { SectionSkeleton } from "./components/common/SectionSkeleton";
import { ToastProvider } from "./providers/ToastProvider";
import { useToast } from "./providers/toastContext";
import { assetCssUrl, assetPath } from "./core/assets";
import type { FeatureSection, InventorySafetyIssue, SaveFile } from "./core/model";
import { RebirthSaveEditor } from "./domain/rebirth/RebirthSaveEditor";
import { partyMembers } from "./domain/rebirth/visualAssets";
import { localizeSectionLabel } from "./i18nUtils";
import { rebirthTheme } from "./theme/rebirthTheme";

const CompletionDashboard = lazy(async () => import("./components/CompletionDashboard").then((m) => ({ default: m.CompletionDashboard })));
const ActivePartyPanel = lazy(async () => import("./components/ActivePartyPanel").then((m) => ({ default: m.ActivePartyPanel })));
const DesktopUpdatePrompt = lazy(async () => import("./components/DesktopUpdatePrompt").then((m) => ({ default: m.DesktopUpdatePrompt })));
const EnemyIntelPanel = lazy(async () => import("./components/EnemyIntelPanel").then((m) => ({ default: m.EnemyIntelPanel })));
const ExperimentalProgressPanel = lazy(async () => import("./components/ExperimentalProgressPanel").then((m) => ({ default: m.ExperimentalProgressPanel })));
const GlobalSearchPanel = lazy(async () => import("./components/GlobalSearchPanel").then((m) => ({ default: m.GlobalSearchPanel })));
const MateriaLoadoutsPanel = lazy(async () => import("./components/MateriaLoadoutsPanel").then((m) => ({ default: m.MateriaLoadoutsPanel })));
const PresetsPanel = lazy(async () => import("./components/PresetsPanel").then((m) => ({ default: m.PresetsPanel })));
const SaveDiffPanel = lazy(async () => import("./components/SaveDiffPanel").then((m) => ({ default: m.SaveDiffPanel })));
const SectionImportPanel = lazy(async () => import("./components/SectionImportPanel").then((m) => ({ default: m.SectionImportPanel })));
const WeaponsPanel = lazy(async () => import("./components/WeaponsPanel").then((m) => ({ default: m.WeaponsPanel })));

function App() {
  return (
    <ThemeProvider theme={rebirthTheme}>
      <CssBaseline />
      <ToastProvider>
        <AppInner />
      </ToastProvider>
    </ThemeProvider>
  );
}

function AppInner() {
  const { t } = useTranslation();
  const toast = useToast();
  const editor = useMemo(() => new RebirthSaveEditor(), []);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saveFile, setSaveFile] = useState<SaveFile | undefined>();
  const [sections, setSections] = useState<FeatureSection[]>([]);
  const [activeSectionId, setActiveSectionId] = useState("");
  const [query, setQuery] = useState("");
  // Filtering the schema tree is expensive on large sections; deferring the
  // query keeps the search field responsive while the tree catches up.
  const deferredQuery = useDeferredValue(query);
  const [showHidden, setShowHidden] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [drawerCollapsed, setDrawerCollapsed] = useState(false);
  const desktopRuntime = hasDesktopBridge();

  const [searchOpen, setSearchOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [snapshotBytes, setSnapshotBytes] = useState<ArrayBuffer | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingSafetyExport, setPendingSafetyExport] = useState<{ forceSaveAs: boolean; warnings: InventorySafetyIssue[] } | null>(null);

  const isValidSave = saveFile?.validation.isValid;
  const visibleSections = sections.filter((s) => !s.hidden || showHidden);
  const activeSection = visibleSections.find((s) => s.id === activeSectionId) ?? visibleSections[0];
  const gil = isValidSave ? Number(editor.read("gil") || 0) : 0;
  const playtimeSeconds = isValidSave ? saveFile!.dataView.getUint32(0x3c30, true) : 0;

  const handleEditorChange = useCallback(() => {
    setSaveFile(editor.getSaveFile());
  }, [editor]);

  async function handleFile(file: File | undefined): Promise<void> {
    if (!file) return;
    setIsLoading(true);
    try {
      const browserFile = await openBrowserFile(file);
      const loaded = await editor.load(browserFile);
      setSaveFile(loaded);
      if (!loaded.validation.isValid) {
        toast.error(localizeValidationMessage(loaded.validation.message, t));
        setSections([]);
        setActiveSectionId("");
        return;
      }
      const featureSections = editor.getFeatureSections();
      setSections(featureSections);
      setActiveSectionId(featureSections.find((s) => !s.hidden)?.id ?? featureSections[0]?.id ?? "");
      playSfx("file_load");
    } catch (loadError) {
      toast.error(localizeKnownError(loadError, t, "validation.invalidSave"));
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleOpenRequest(): Promise<void> {
    if (desktopRuntime) {
      try {
        await handleFile(await openDesktopSaveFile());
      } catch (openError) {
        toast.error(localizeKnownError(openError, t, "validation.openFailed"));
      }
      return;
    }
    fileInputRef.current?.click();
  }

  async function handleExport(forceSaveAs = false, skipSafety = false): Promise<void> {
    if (!saveFile) return;
    try {
      if (!skipSafety) {
        const safety = editor.validateInventorySafety();
        if (safety.errors.length > 0) {
          toast.error(safety.errors.map((issue) => formatInventorySafetyIssue(issue, t)).join(" "));
          return;
        }
        if (safety.warnings.length > 0) {
          setPendingSafetyExport({ forceSaveAs, warnings: safety.warnings });
          playSfx("modal_open");
          return;
        }
      }
      const result = await saveEditedFile(saveFile.filename, editor.export({ markClean: false }), forceSaveAs);
      if (result.error) { toast.error(localizeKnownMessage(result.error, t, "validation.saveWriteFailed")); return; }
      if (!result.canceled && result.saved) {
        toast.success(t("app.saveFileWritten", { filename: result.filename ?? saveFile.filename }));
        setSaveFile(editor.markClean(result.filename));
      }
    } catch (saveError) {
      toast.error(localizeKnownError(saveError, t, "validation.saveWriteFailed"));
    }
  }

  function handleEject(): void {
    playSfx("eject");
    editor.reset();
    setSaveFile(undefined);
    setSections([]);
    setActiveSectionId("");
    setQuery("");
    setSnapshotBytes(null);
  }

  function handleNavigateToSection(sectionId: string): void {
    playSfx("nav");
    setActiveSectionId(sectionId);
    setSearchOpen(false);
  }

  useEffect(() => {
    if (!desktopRuntime) return undefined;
    const unsubOpen = window.ff7Desktop!.onOpenRequest(() => { void handleOpenRequest(); });
    const unsubSave = window.ff7Desktop!.onSaveRequest(() => { void handleExport(false); });
    return () => { unsubOpen(); unsubSave(); };
  });

  const bgStyle: CSSProperties = {
    "--rebirth-bg": assetCssUrl("game-assets/rebirth-background.png"),
    "--rebirth-menu-bg": assetCssUrl("game-assets/backgrounds/menu-bg.png"),
  } as CSSProperties;

  return (
    <Box
      sx={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflow: "hidden",
        color: "#effbff",
        background: [
          "radial-gradient(circle at 64% 24%, rgba(100, 222, 255, 0.18), transparent 26%)",
          "radial-gradient(circle at 18% 18%, rgba(18, 115, 225, 0.26), transparent 30%)",
          "linear-gradient(90deg, rgba(0, 8, 22, 0.92), rgba(2, 20, 56, 0.6), rgba(0, 0, 0, 0.84))",
          "var(--rebirth-menu-bg, transparent) center/cover fixed no-repeat",
          "var(--rebirth-bg, transparent) center/cover fixed no-repeat",
        ].join(", "),
      }}
      style={bgStyle}
    >
      {/* Decorative grid overlay */}
      <Box
        sx={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 0,
          background:
            "linear-gradient(rgba(112, 218, 255, 0.06) 1px, transparent 1px) 0 0 / 100% 54px, linear-gradient(90deg, rgba(112, 218, 255, 0.05) 1px, transparent 1px) 0 0 / 90px 100%",
          maskImage: "linear-gradient(90deg, black, rgba(0, 0, 0, 0.5), transparent 88%)",
        }}
      />
      {/* Decorative dot overlay */}
      <Box
        sx={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 0,
          background: "radial-gradient(circle, rgba(160, 239, 255, 0.2) 0 1px, transparent 1.5px) 0 0 / 64px 64px",
          opacity: 0.28,
        }}
      />
      {/* Vignette border */}
      {isValidSave && (
        <Box
          sx={{
            position: "fixed",
            inset: "34px 42px 58px",
            pointerEvents: "none",
            zIndex: 0,
            border: "1px solid rgba(151, 230, 255, 0.38)",
            boxShadow: "inset 0 0 24px rgba(49, 173, 255, 0.14), 0 0 28px rgba(49, 173, 255, 0.1)",
            "&::before": {
              content: '""',
              position: "absolute",
              width: 9,
              height: 9,
              border: "1px solid #82f4ff",
              boxShadow: "0 0 14px rgba(130, 244, 255, 0.34)",
              transform: "rotate(45deg)",
              top: -5,
              right: -5,
            },
            "&::after": {
              content: '""',
              position: "absolute",
              width: 9,
              height: 9,
              border: "1px solid #82f4ff",
              boxShadow: "0 0 14px rgba(130, 244, 255, 0.34)",
              transform: "rotate(45deg)",
              bottom: -5,
              left: -5,
            },
          }}
        />
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        hidden
        type="file"
        accept=".sav"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      {/* Loading bar */}
      {isLoading && <LinearProgress sx={{ position: "fixed", inset: "0 0 auto", zIndex: 9999 }} />}

      {/* AppBar */}
      <AppBar position="static" elevation={0} sx={{ zIndex: 1, flexShrink: 0 }}>
        <Toolbar sx={{ minHeight: 56, px: "clamp(14px, 2.5vw, 28px)", gap: 1 }}>
          {isValidSave && (
            <IconButton
              size="small"
              edge="start"
              onClick={() => {
                playSfx(drawerCollapsed ? "sidebar_open" : "sidebar_close");
                setDrawerCollapsed((c) => !c);
              }}
              sx={{ mr: 0.5, color: "rgba(237, 249, 255, 0.7)" }}
              aria-label={t("app.toggleNavigation")}
            >
              {drawerCollapsed ? <MenuIcon fontSize="small" /> : <MenuOpenIcon fontSize="small" />}
            </IconButton>
          )}
          <Box
            component="img"
            src={assetPath("game-assets/rebirth-logo.png")}
            alt=""
            aria-hidden="true"
            sx={{
              height: 30,
              width: "auto",
              objectFit: "contain",
              filter: "drop-shadow(0 0 8px rgba(83, 208, 255, 0.35))",
            }}
          />
          {isValidSave && (
            <>
              <Chip
                size="small"
                label={saveFile!.filename}
                variant="outlined"
                sx={{
                  ml: 1,
                  height: 20,
                  fontSize: 10,
                  fontFamily: '"Cascadia Mono", "Consolas", monospace',
                  borderColor: "rgba(165, 231, 255, 0.28)",
                  color: "rgba(220, 245, 255, 0.7)",
                  display: { xs: "none", sm: "flex" },
                }}
              />
              <Chip
                size="small"
                color={saveFile!.dirty ? "secondary" : "success"}
                label={saveFile!.dirty ? t("editor.unsavedChanges") : t("common.save")}
                sx={{ height: 20, fontSize: 10 }}
              />
            </>
          )}
          <Box sx={{ flex: 1 }} />
          {isValidSave && (
            <>
              <Typography
                variant="caption"
                sx={{
                  fontFamily: '"Cascadia Mono", "Consolas", monospace',
                  color: "rgba(237, 249, 255, 0.55)",
                  mr: 0.5,
                  display: { xs: "none", md: "block" },
                }}
              >
                {formatDuration(playtimeSeconds)}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  fontFamily: '"Cascadia Mono", "Consolas", monospace',
                  color: "rgba(237, 249, 255, 0.55)",
                  mr: 1,
                  display: { xs: "none", md: "block" },
                }}
              >
                {gil.toLocaleString()} {t("party.gil")}
              </Typography>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5, opacity: 0.3 }} />
              <Tooltip title={t("file.globalSearch")}>
                <IconButton
                  size="small"
                  onClick={() => { playSfx("sidebar_open"); setSearchOpen(true); }}
                  aria-label={t("app.globalSearch")}
                  sx={{ color: "rgba(237, 249, 255, 0.7)" }}
                >
                  <SearchIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t("file.presets")}>
                <IconButton
                  size="small"
                  color="primary"
                  onClick={() => { playSfx("modal_open"); setPresetsOpen(true); }}
                  aria-label={t("file.presets")}
                >
                  <AutoFixHighIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t("file.importFromAnother")}>
                <IconButton
                  size="small"
                  color="primary"
                  onClick={() => { playSfx("modal_open"); setImportOpen(true); }}
                  aria-label={t("app.sectionImport")}
                >
                  <UploadFileIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t("file.saveDiff")}>
                <IconButton
                  size="small"
                  onClick={() => { playSfx("modal_open"); setDiffOpen(true); }}
                  aria-label={t("file.saveDiff")}
                  sx={{ color: "rgba(237, 249, 255, 0.7)" }}
                >
                  <CompareArrowsIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5, opacity: 0.3 }} />
              <Button
                size="small"
                startIcon={<FolderOpenIcon />}
                variant="outlined"
                onClick={() => void handleOpenRequest()}
                sx={{ display: { xs: "none", sm: "inline-flex" } }}
              >
                {t("file.openFile")}
              </Button>
              <Tooltip title={t("file.dragDropFile")}>
                <IconButton size="small" color="error" onClick={handleEject} aria-label={t("app.ejectSave")}>
                  <EjectIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {desktopRuntime && (
                <Tooltip title={t("file.saveAsFile")}>
                  <IconButton size="small" color="primary" onClick={() => void handleExport(true)} aria-label={t("app.saveAs")}>
                    <SaveAsIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              <Button size="small" startIcon={<SaveIcon />} variant="contained" onClick={() => void handleExport(false)}>
                {t("common.save")}
              </Button>
            </>
          )}
          {!isValidSave && (
            <Link
              href="https://github.com/SheruShafiq"
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                ml: 1,
                color: "rgba(237, 249, 255, 0.44)",
                fontSize: 12,
                display: "flex",
                alignItems: "center",
                gap: 0.5,
                textDecoration: "none",
                "&:hover": { color: "rgba(237, 249, 255, 0.85)" },
              }}
            >
              <Copyright sx={{ fontSize: 13 }} /> Sheru
            </Link>
          )}
        </Toolbar>
      </AppBar>

      {/* Main body */}
      {!isValidSave ? (
        <Box
          sx={{ flex: 1, display: "grid", placeItems: "center", p: 3, position: "relative", zIndex: 1, overflowY: "auto" }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); void handleFile(e.dataTransfer.files[0]); }}
        >
          <Stack spacing={3} sx={{ alignItems: "center", width: "min(560px, 100%)", py: 4 }}>
            <Box
              component="img"
              src={assetPath("game-assets/rebirth-logo.png")}
              alt="Final Fantasy VII Rebirth"
              sx={{ width: "min(360px, 80vw)", height: "auto", filter: "drop-shadow(0 0 10px rgba(83, 208, 255, 0.35))" }}
            />
            <DeveloperPromoCard />
            <Button size="large" variant="contained" startIcon={<UploadFileIcon />} onClick={() => void handleOpenRequest()}>
              {t("file.selectFile")}
            </Button>
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center" }}>
              {t("app.saveNameHint")}
            </Typography>
          </Stack>
        </Box>
      ) : (
        <Box sx={{ flex: 1, display: "flex", overflow: "hidden", position: "relative", zIndex: 1 }}>
          <NavigationDrawer
            collapsed={drawerCollapsed}
            sections={visibleSections}
            activeSectionId={activeSection?.id ?? ""}
            partyMembers={partyMembers}
            onNavigate={handleNavigateToSection}
          />
          <Box
            component="main"
            sx={{
              flex: 1,
              overflowY: "auto",
              overflowX: "hidden",
              display: "flex",
              flexDirection: "column",
              minWidth: 0,
              "&::-webkit-scrollbar": { width: 6 },
              "&::-webkit-scrollbar-track": { background: "transparent" },
              "&::-webkit-scrollbar-thumb": { background: "rgba(130, 244, 255, 0.18)", borderRadius: 3 },
            }}
          >
            {activeSection && (
              <>
                <Box
                  sx={{
                    px: "clamp(20px, 3vw, 40px)",
                    pt: 2.5,
                    pb: 2,
                    position: "sticky",
                    top: 0,
                    zIndex: 2,
                    background: "rgba(0, 5, 16, 0.88)",
                    backdropFilter: "blur(14px)",
                    borderBottom: "1px solid rgba(165, 231, 255, 0.1)",
                  }}
                >
                  <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ alignItems: { md: "center" } }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="overline" sx={{ color: "rgba(220, 245, 255, 0.42)", lineHeight: 1.2, display: "block", fontSize: "0.6rem", letterSpacing: "0.1em" }}>
                        {saveFile?.filename}
                      </Typography>
                      <Typography variant="h5" sx={{ lineHeight: 1.1, mt: 0.25, mb: 0.5 }}>
                        {localizeSectionLabel(t, activeSection.id, activeSection.label)}
                      </Typography>
                      {activeSection.kind !== "active-party" && activeSection.kind !== "experimental" && activeSection.kind !== "materia-loadouts" && activeSection.id !== "enemy-intel" && (
                        <SectionSummary editor={editor} items={activeSection.items} />
                      )}
                    </Box>
                    <EditorToolbar query={query} showHidden={showHidden} onQueryChange={setQuery} onShowHiddenChange={setShowHidden} />
                  </Stack>
                </Box>
                <Box sx={{ px: "clamp(20px, 3vw, 40px)", py: 3, flex: 1 }}>
                  {activeSection.kind === "active-party" ? (
                    <Suspense fallback={<SectionSkeleton />}>
                      <ActivePartyPanel editor={editor} onChange={handleEditorChange} />
                    </Suspense>
                  ) : activeSection.kind === "experimental" ? (
                    <Suspense fallback={<SectionSkeleton />}>
                      <ExperimentalProgressPanel editor={editor} onChange={handleEditorChange} />
                    </Suspense>
                  ) : activeSection.kind === "dashboard" ? (
                    <Suspense fallback={<SectionSkeleton />}>
                      <CompletionDashboard editor={editor} onNavigate={handleNavigateToSection} />
                    </Suspense>
                  ) : activeSection.kind === "materia-loadouts" ? (
                    <Suspense fallback={<SectionSkeleton />}>
                      <MateriaLoadoutsPanel editor={editor} onChange={handleEditorChange} />
                    </Suspense>
                  ) : activeSection.id === "enemy-intel" ? (
                    <Stack spacing={2}>
                      <Suspense fallback={<SectionSkeleton />}>
                        <EnemyIntelPanel editor={editor} query={deferredQuery} onChange={handleEditorChange} />
                      </Suspense>
                      {showHidden && (
                        <Box
                          sx={{
                            border: "1px solid rgba(165, 231, 255, 0.16)",
                            background: "rgba(0, 0, 0, 0.22)",
                            p: 2,
                          }}
                        >
                          <Typography variant="overline" sx={{ color: "primary.main", display: "block", mb: 1.5 }}>
                            {t("enemyIntel.rawFields")}
                          </Typography>
                          <EditorControls
                            key={`${activeSection.id}-raw`}
                            editor={editor}
                            items={activeSection.items}
                            query={deferredQuery}
                            showHidden={showHidden}
                            onChange={handleEditorChange}
                          />
                        </Box>
                      )}
                    </Stack>
                  ) : activeSection.id === "weapons" ? (
                    <Suspense fallback={<SectionSkeleton />}>
                      <WeaponsPanel editor={editor} onChange={handleEditorChange} />
                    </Suspense>
                  ) : (
                    <EditorControls
                      key={activeSection.id}
                      editor={editor}
                      items={activeSection.items}
                      query={deferredQuery}
                      showHidden={showHidden}
                      onChange={handleEditorChange}
                    />
                  )}
                </Box>
              </>
            )}
          </Box>
        </Box>
      )}

      {/* Bulk Inventory FAB */}
      {isValidSave &&
        activeSection &&
        activeSection.kind !== "dashboard" &&
        activeSection.kind !== "active-party" &&
        activeSection.kind !== "experimental" &&
        activeSection.kind !== "materia-loadouts" &&
        activeSection.id !== "enemy-intel" && (
          <BulkInventoryFab
            editor={editor}
            preferredCategory={bulkCategoryForSection(activeSection.id)}
            onBulkAdd={handleEditorChange}
          />
        )}

      {/* Desktop auto-update prompt */}
      <Suspense fallback={null}>
        <DesktopUpdatePrompt />
      </Suspense>

      {/* Global search */}
      {isValidSave && (
        <Suspense fallback={null}>
          <GlobalSearchPanel open={searchOpen} editor={editor} sections={sections} onClose={() => setSearchOpen(false)} onNavigate={handleNavigateToSection} />
        </Suspense>
      )}

      {/* Save diff */}
      {isValidSave && (
        <Suspense fallback={null}>
          <SaveDiffPanel open={diffOpen} editor={editor} snapshotBytes={snapshotBytes} onClose={() => setDiffOpen(false)} onSnapshotTaken={setSnapshotBytes} />
        </Suspense>
      )}

      {/* Presets */}
      {isValidSave && (
        <Suspense fallback={null}>
          <PresetsPanel open={presetsOpen} editor={editor} onClose={() => setPresetsOpen(false)} onChange={handleEditorChange} />
        </Suspense>
      )}

      {/* Section import */}
      {isValidSave && (
        <Suspense fallback={null}>
          <SectionImportPanel open={importOpen} editor={editor} onClose={() => setImportOpen(false)} onChange={handleEditorChange} />
        </Suspense>
      )}

      {/* Safety export dialog */}
      <Dialog open={!!pendingSafetyExport} onClose={() => setPendingSafetyExport(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{t("app.inventoryRiskDialog.title")}</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            {t("app.inventoryRiskDialog.body")}
          </Alert>
          <Stack spacing={1}>
            {(pendingSafetyExport?.warnings ?? []).map((warning, index) => (
              <Typography key={`${warning.type}-${warning.slot ?? "global"}-${index}`} variant="body2">
                {formatInventorySafetyIssue(warning, t)}
              </Typography>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { playSfx("cancel"); setPendingSafetyExport(null); }}>{t("common.cancel")}</Button>
          <Button
            color="warning"
            variant="contained"
            onClick={() => {
              const pending = pendingSafetyExport;
              setPendingSafetyExport(null);
              if (pending) void handleExport(pending.forceSaveAs, true);
            }}
          >
            {t("app.inventoryRiskDialog.saveAnyway")}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(3, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function localizeValidationMessage(message: string | undefined, t: TFunction): string {
  if (message === 'Works with "ff7rebirth{xxx}.sav" files.') {
    return t("validation.wrongFilename");
  }

  if (message === "The save file is empty.") {
    return t("validation.saveEmpty");
  }

  return message || t("validation.invalidSave");
}

function localizeKnownError(error: unknown, t: TFunction, fallbackKey: string): string {
  return localizeKnownMessage(error instanceof Error ? error.message : undefined, t, fallbackKey);
}

function localizeKnownMessage(message: string | undefined, t: TFunction, fallbackKey: string): string {
  if (message === 'Works with "ff7rebirth{xxx}.sav" files.') {
    return t("validation.wrongFilename");
  }

  if (message === 'Save files must be named like "ff7rebirth001.sav".') {
    return t("validation.saveNameRequired");
  }

  if (message === "The selected save file could not be read.") {
    return t("validation.selectedSaveReadFailed");
  }

  return message || t(fallbackKey);
}

function formatInventorySafetyIssue(issue: InventorySafetyIssue, t: TFunction): string {
  const slot = issue.slot === undefined ? t("common.unknown") : issue.slot + 1;
  const fallbackItem = issue.itemIndex === undefined ? t("common.unknown") : toHex(issue.itemIndex);

  switch (issue.type) {
    case "capacity":
      return t("app.inventorySafety.capacity");
    case "invalid-entry":
      if (issue.details?.length === 1) {
        return t("app.inventorySafety.unknownItem", { slot, index: issue.details[0] });
      }
      if (issue.details?.length === 3) {
        return t("app.inventorySafety.wrongType", {
          actual: issue.details[1],
          expected: issue.details[2],
          item: issue.details[0],
          slot,
        });
      }
      return issue.message || t("app.inventorySafety.invalidEntry", { slot });
    case "qb-booster":
      return t("app.inventorySafety.qbBooster", { item: issue.details?.[0] ?? fallbackItem });
    case "treasure-trove":
      return t("app.inventorySafety.treasureTrove", { item: issue.details?.[0] ?? fallbackItem });
    case "zero-quantity":
      return t("app.inventorySafety.zeroQuantity", { item: issue.details?.[0] ?? fallbackItem, slot });
    default:
      return issue.message;
  }
}

function toHex(value: number): string {
  return `0x${value.toString(16)}`;
}

function bulkCategoryForSection(sectionId: string) {
  switch (sectionId) {
    case "weapons": return "weapons";
    case "materia": return "materia";
    case "inventory": return "items";
    case "item-transmuter": return "transmuterChips";
    default: return undefined;
  }
}

export default App;

