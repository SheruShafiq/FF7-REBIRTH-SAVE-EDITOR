import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import type { TFunction } from "i18next";
import {
  Alert,
  Box,
  Button,
  CssBaseline,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
  ThemeProvider,
  Typography,
} from "@mui/material";
import { lazy, Suspense, type CSSProperties, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { hasDesktopBridge, openBrowserFile, openDesktopSaveFile, saveEditedFile } from "./adapters/fileAdapter";
import { playSfx } from "./sfx";
import { CommandCenter } from "./components/CommandCenter";
import { CommandPalette } from "./components/CommandPalette";
import { DeveloperPromoCard } from "./components/DeveloperPromoCard";
import { EditorControls, EditorToolbar, SectionSummary } from "./components/EditorControls";
import { SectionSkeleton } from "./components/common/SectionSkeleton";
import { AppShell } from "./components/shell/AppShell";
import { BulkInventoryDrawer } from "./components/shell/BulkInventoryDrawer";
import { SectionHeroHeader } from "./components/shell/SectionHeroHeader";
import {
  COMMAND_CENTER_SECTION_ID,
  OPERATIONS_SECTION_ID,
  buildNavigationTools,
  createShellSections,
  getToolEntryForSection,
  type ToolActionId,
} from "./components/shell/toolRegistry";
import { ToastProvider } from "./providers/ToastProvider";
import { useToast } from "./providers/toastContext";
import { assetCssUrl, assetPath } from "./core/assets";
import type { BulkAddCategory, FeatureSection, InventorySafetyIssue, SaveFile } from "./core/model";
import { RebirthSaveEditor } from "./domain/rebirth/RebirthSaveEditor";
import { partyMembers } from "./domain/rebirth/visualAssets";
import { localizeSectionLabel } from "./i18nUtils";
import { rebirthTheme } from "./theme/rebirthTheme";

const CompletionDashboard = lazy(async () => import("./components/CompletionDashboard").then((m) => ({ default: m.CompletionDashboard })));
const ActivePartyPanel = lazy(async () => import("./components/ActivePartyPanel").then((m) => ({ default: m.ActivePartyPanel })));
const DesktopUpdatePrompt = lazy(async () => import("./components/DesktopUpdatePrompt").then((m) => ({ default: m.DesktopUpdatePrompt })));
const EnemyIntelPanel = lazy(async () => import("./components/EnemyIntelPanel").then((m) => ({ default: m.EnemyIntelPanel })));
const ExperimentalProgressPanel = lazy(async () => import("./components/ExperimentalProgressPanel").then((m) => ({ default: m.ExperimentalProgressPanel })));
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
  const [importOpen, setImportOpen] = useState(false);
  const [bulkAddOpen, setBulkAddOpen] = useState(false);
  const [bulkAddCategory, setBulkAddCategory] = useState<BulkAddCategory | undefined>();
  const [pendingSafetyExport, setPendingSafetyExport] = useState<{ forceSaveAs: boolean; warnings: InventorySafetyIssue[] } | null>(null);

  const isValidSave = saveFile?.validation.isValid;
  const visibleSections = sections.filter((s) => !s.hidden || showHidden);
  const activeSection = visibleSections.find((s) => s.id === activeSectionId) ?? visibleSections[0];
  const navigationTools = useMemo(() => buildNavigationTools(visibleSections), [visibleSections]);
  const activeTool = useMemo(() => getToolEntryForSection(activeSection), [activeSection]);
  const gil = isValidSave ? Number(editor.read("gil") || 0) : 0;
  const playtimeSeconds = isValidSave ? saveFile!.dataView.getUint32(0x3c30, true) : 0;
  const formattedPlaytime = formatDuration(playtimeSeconds);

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
      const featureSections = createShellSections(editor.getFeatureSections());
      setSections(featureSections);
      setActiveSectionId(COMMAND_CENTER_SECTION_ID);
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

  async function handleBackup(): Promise<void> {
    if (!saveFile) return;
    try {
      const filename = backupFilename(saveFile.filename);
      const result = await saveEditedFile(filename, editor.export({ markClean: false }), true);
      if (result.error) {
        toast.error(localizeKnownMessage(result.error, t, "validation.saveWriteFailed"));
        return;
      }
      if (!result.canceled && result.saved) {
        toast.success(`Backup written: ${result.filename ?? filename}`);
      }
    } catch (backupError) {
      toast.error(localizeKnownError(backupError, t, "validation.saveWriteFailed"));
    }
  }

  function handleNavigateToSection(sectionId: string): void {
    playSfx("nav");
    setActiveSectionId(sectionId);
    setSearchOpen(false);
  }

  function handleOpenBulkAdd(category?: BulkAddCategory): void {
    setBulkAddCategory(category);
    setBulkAddOpen(true);
    playSfx("modal_open");
  }

  function handleToolAction(action: ToolActionId): void {
    switch (action) {
      case "create-backup":
        void handleBackup();
        break;
      case "open-bulk-items":
        handleOpenBulkAdd("items");
        break;
      case "open-bulk-materia":
        handleOpenBulkAdd("materia");
        break;
      case "open-bulk-transmuter":
        handleOpenBulkAdd("transmuterChips");
        break;
      case "open-bulk-weapons":
        handleOpenBulkAdd("weapons");
        break;
      case "open-command-palette":
        setSearchOpen(true);
        break;
      case "open-import-save":
        setImportOpen(true);
        playSfx("modal_open");
        break;
      case "open-rebattle-reset":
        handleNavigateToSection(OPERATIONS_SECTION_ID);
        break;
      case "open-save-diff":
        setDiffOpen(true);
        playSfx("modal_open");
        break;
    }
  }

  useEffect(() => {
    if (!desktopRuntime) return undefined;
    const unsubOpen = window.ff7Desktop!.onOpenRequest(() => { void handleOpenRequest(); });
    const unsubSave = window.ff7Desktop!.onSaveRequest(() => { void handleExport(false); });
    return () => { unsubOpen(); unsubSave(); };
  });

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (!isValidSave) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        playSfx("sidebar_open");
        setSearchOpen(true);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isValidSave]);

  const bgStyle: CSSProperties = {
    "--rebirth-bg": assetCssUrl("game-assets/rebirth-background.png"),
    "--rebirth-menu-bg": assetCssUrl("game-assets/backgrounds/menu-bg.png"),
  } as CSSProperties;

  function renderSectionActions(section: FeatureSection) {
    const bulkCategory = bulkCategoryForSection(section.id);
    const actions = [];

    if (bulkCategory) {
      actions.push(
        <Button
          key="bulk-add"
          size="small"
          startIcon={<AutoAwesomeIcon />}
          variant="contained"
          onClick={() => handleOpenBulkAdd(bulkCategory)}
        >
          {bulkActionLabel(section.id)}
        </Button>,
      );
    }

    if (section.id === "materia") {
      actions.push(
        <Button key="open-loadouts" size="small" variant="outlined" onClick={() => handleNavigateToSection("materia-loadouts")}>
          Open Loadouts
        </Button>,
      );
    }

    if (section.id === OPERATIONS_SECTION_ID) {
      actions.push(
        <Button key="import" size="small" variant="outlined" onClick={() => { playSfx("modal_open"); setImportOpen(true); }}>
          Open Import
        </Button>,
        <Button key="diff" size="small" variant="outlined" onClick={() => { playSfx("modal_open"); setDiffOpen(true); }}>
          Open Save Diff
        </Button>,
      );
    }

    return actions.length ? actions : undefined;
  }

  function renderActiveSectionBody(section: FeatureSection) {
    if (section.kind === "command-center") {
      return (
        <CommandCenter
          gil={gil}
          onBulkAdd={handleOpenBulkAdd}
          onNavigate={handleNavigateToSection}
          onOpenDiff={() => { playSfx("modal_open"); setDiffOpen(true); }}
          onOpenImport={() => { playSfx("modal_open"); setImportOpen(true); }}
          playtime={formattedPlaytime}
          saveFile={saveFile!}
        />
      );
    }

    if (section.kind === "operations") {
      return (
        <Suspense fallback={<SectionSkeleton />}>
          <PresetsPanel
            mode="page"
            editor={editor}
            onChange={handleEditorChange}
            onOpenDiff={() => { playSfx("modal_open"); setDiffOpen(true); }}
            onOpenImport={() => { playSfx("modal_open"); setImportOpen(true); }}
          />
        </Suspense>
      );
    }

    if (section.kind === "active-party") {
      return (
        <Suspense fallback={<SectionSkeleton />}>
          <ActivePartyPanel editor={editor} onChange={handleEditorChange} />
        </Suspense>
      );
    }

    if (section.kind === "experimental") {
      return (
        <Suspense fallback={<SectionSkeleton />}>
          <ExperimentalProgressPanel editor={editor} onChange={handleEditorChange} />
        </Suspense>
      );
    }

    if (section.kind === "dashboard") {
      return (
        <Suspense fallback={<SectionSkeleton />}>
          <CompletionDashboard editor={editor} onNavigate={handleNavigateToSection} />
        </Suspense>
      );
    }

    if (section.kind === "materia-loadouts") {
      return (
        <Suspense fallback={<SectionSkeleton />}>
          <MateriaLoadoutsPanel editor={editor} onChange={handleEditorChange} />
        </Suspense>
      );
    }

    if (section.id === "enemy-intel") {
      return (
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
                key={`${section.id}-raw`}
                editor={editor}
                items={section.items}
                query={deferredQuery}
                showHidden={showHidden}
                onChange={handleEditorChange}
              />
            </Box>
          )}
        </Stack>
      );
    }

    if (section.id === "weapons") {
      return (
        <Suspense fallback={<SectionSkeleton />}>
          <WeaponsPanel editor={editor} onChange={handleEditorChange} />
        </Suspense>
      );
    }

    return (
      <EditorControls
        key={section.id}
        editor={editor}
        items={section.items}
        query={deferredQuery}
        showHidden={showHidden}
        onChange={handleEditorChange}
      />
    );
  }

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

      <AppShell
        activeTool={activeTool}
        drawerCollapsed={drawerCollapsed}
        gil={gil}
        isValidSave={Boolean(isValidSave)}
        nav={isValidSave ? {
          activeSectionId: activeSection?.id ?? "",
          onAction: handleToolAction,
          onNavigate: handleNavigateToSection,
          partyMembers,
          tools: navigationTools,
        } : undefined}
        onBackup={() => void handleBackup()}
        onOpenFile={() => void handleOpenRequest()}
        onOpenSearch={() => { playSfx("sidebar_open"); setSearchOpen(true); }}
        onSave={() => void handleExport(false)}
        onSaveAs={() => void handleExport(true)}
        onToggleNavigation={() => {
          playSfx(drawerCollapsed ? "sidebar_open" : "sidebar_close");
          setDrawerCollapsed((c) => !c);
        }}
        playtime={formattedPlaytime}
        saveFile={saveFile}
      >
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
        ) : activeSection ? (
          activeSection.kind === "command-center" ? (
            renderActiveSectionBody(activeSection)
          ) : (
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
                <SectionHeroHeader
                  title={localizeSectionLabel(t, activeSection.id, activeSection.label)}
                  description={activeTool?.description ?? "Edit mapped save data in this section."}
                  badges={activeTool?.badges}
                  risk={activeTool?.risk}
                  actions={renderSectionActions(activeSection)}
                  summary={
                    activeSection.kind === "schema" && activeSection.id !== "enemy-intel"
                      ? <SectionSummary editor={editor} items={activeSection.items} />
                      : undefined
                  }
                >
                  {(activeSection.kind === "schema" || activeSection.id === "enemy-intel") && (
                    <Box sx={{ mt: 1.5 }}>
                      <EditorToolbar query={query} showHidden={showHidden} onQueryChange={setQuery} onShowHiddenChange={setShowHidden} />
                    </Box>
                  )}
                </SectionHeroHeader>
              </Box>
              <Box sx={{ px: "clamp(20px, 3vw, 40px)", py: 3, flex: 1 }}>
                {renderActiveSectionBody(activeSection)}
              </Box>
            </>
          )
        ) : null}
      </AppShell>

      {isValidSave && (
        <BulkInventoryDrawer
          editor={editor}
          onBulkAdd={handleEditorChange}
          onClose={() => setBulkAddOpen(false)}
          open={bulkAddOpen}
          preferredCategory={bulkAddCategory}
        />
      )}

      {/* Desktop auto-update prompt */}
      <Suspense fallback={null}>
        <DesktopUpdatePrompt />
      </Suspense>

      {/* Command palette */}
      {isValidSave && (
        <Suspense fallback={null}>
          <CommandPalette
            open={searchOpen}
            editor={editor}
            sections={sections}
            tools={navigationTools}
            onAction={handleToolAction}
            onClose={() => setSearchOpen(false)}
            onNavigate={handleNavigateToSection}
          />
        </Suspense>
      )}

      {/* Save diff */}
      {isValidSave && (
        <Suspense fallback={null}>
          <SaveDiffPanel open={diffOpen} editor={editor} snapshotBytes={snapshotBytes} onClose={() => setDiffOpen(false)} onSnapshotTaken={setSnapshotBytes} />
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

function bulkCategoryForSection(sectionId: string): BulkAddCategory | undefined {
  switch (sectionId) {
    case "weapons": return "weapons";
    case "materia": return "materia";
    case "inventory": return "items";
    case "item-transmuter": return "transmuterChips";
    default: return undefined;
  }
}

function bulkActionLabel(sectionId: string): string {
  switch (sectionId) {
    case "weapons": return "Bulk Add Weapons";
    case "materia": return "Bulk Add Materia";
    case "inventory": return "Bulk Add Items";
    case "item-transmuter": return "Bulk Add Chips";
    default: return "Bulk Add";
  }
}

function backupFilename(filename: string): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "").replace("T", "-");
  return filename.replace(/\.sav$/i, `.backup-${stamp}.sav`);
}

export default App;

