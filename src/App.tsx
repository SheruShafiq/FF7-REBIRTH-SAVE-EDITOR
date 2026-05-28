import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import { Copyright } from "@mui/icons-material";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import EjectIcon from "@mui/icons-material/Eject";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import SaveAsIcon from "@mui/icons-material/SaveAs";
import SaveIcon from "@mui/icons-material/Save";
import SearchIcon from "@mui/icons-material/Search";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  Alert,
  AppBar,
  Box,
  Button,
  Chip,
  CssBaseline,
  Divider,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  Link,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  ThemeProvider,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import { lazy, Suspense, type CSSProperties, useEffect, useMemo, useRef, useState } from "react";

import { hasDesktopBridge, openBrowserFile, openDesktopSaveFile, saveEditedFile } from "./adapters/fileAdapter";
import { playSfx } from "./sfx";
import { BulkInventoryPanel } from "./components/BulkInventoryPanel";
import { DeveloperPromoCard } from "./components/DeveloperPromoCard";
import { EditorControls, EditorToolbar, SectionSummary } from "./components/EditorControls";
import { assetCssUrl, assetPath } from "./core/assets";
import type { FeatureSection, SaveFile } from "./core/model";
import { RebirthSaveEditor } from "./domain/rebirth/RebirthSaveEditor";
import { partyMembers } from "./domain/rebirth/visualAssets";
import { rebirthTheme } from "./theme/rebirthTheme";
import "./App.css";

const CompletionDashboard = lazy(async () => import("./components/CompletionDashboard").then((module) => ({ default: module.CompletionDashboard })));
const DesktopUpdatePrompt = lazy(async () => import("./components/DesktopUpdatePrompt").then((module) => ({ default: module.DesktopUpdatePrompt })));
const ExperimentalProgressPanel = lazy(async () => import("./components/ExperimentalProgressPanel").then((module) => ({ default: module.ExperimentalProgressPanel })));
const GlobalSearchPanel = lazy(async () => import("./components/GlobalSearchPanel").then((module) => ({ default: module.GlobalSearchPanel })));
const MateriaLoadoutsPanel = lazy(async () => import("./components/MateriaLoadoutsPanel").then((module) => ({ default: module.MateriaLoadoutsPanel })));
const PresetsPanel = lazy(async () => import("./components/PresetsPanel").then((module) => ({ default: module.PresetsPanel })));
const SaveDiffPanel = lazy(async () => import("./components/SaveDiffPanel").then((module) => ({ default: module.SaveDiffPanel })));
const SectionImportPanel = lazy(async () => import("./components/SectionImportPanel").then((module) => ({ default: module.SectionImportPanel })));
const WeaponsPanel = lazy(async () => import("./components/WeaponsPanel").then((module) => ({ default: module.WeaponsPanel })));

function App() {
  const editor = useMemo(() => new RebirthSaveEditor(), []);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saveFile, setSaveFile] = useState<SaveFile | undefined>();
  const [sections, setSections] = useState<FeatureSection[]>([]);
  const [activeSectionId, setActiveSectionId] = useState("");
  const [query, setQuery] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const desktopRuntime = hasDesktopBridge();

  // Phase 2: global search
  const [searchOpen, setSearchOpen] = useState(false);
  // Phase 3: diff / snapshot
  const [diffOpen, setDiffOpen] = useState(false);
  const [snapshotBytes, setSnapshotBytes] = useState<ArrayBuffer | null>(null);
  // Phase 4: presets + section import
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingSafetyExport, setPendingSafetyExport] = useState<{ forceSaveAs: boolean; warnings: string[] } | null>(null);

  const visibleSections = sections.filter((section) => !section.hidden || showHidden);
  const activeSection = visibleSections.find((section) => section.id === activeSectionId) || visibleSections[0];
  const gil = saveFile?.validation.isValid ? Number(editor.read("gil") || 0) : 0;
  const playtimeSeconds = saveFile?.validation.isValid ? saveFile.dataView.getUint32(0x3c30, true) : 0;

  async function handleFile(file: File | undefined): Promise<void> {
    if (!file) {
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const browserFile = await openBrowserFile(file);
      const loaded = await editor.load(browserFile);

      setSaveFile(loaded);

      if (!loaded.validation.isValid) {
        setError(loaded.validation.message || "Not a valid save file.");
        setSections([]);
        setActiveSectionId("");
        return;
      }

      const featureSections = editor.getFeatureSections();
      setSections(featureSections);
      setActiveSectionId(featureSections.find((section) => !section.hidden)?.id || featureSections[0]?.id || "");
      playSfx("file_load");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Not a valid save file.");
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleOpenRequest(): Promise<void> {
    if (desktopRuntime) {
      setError("");

      try {
        await handleFile(await openDesktopSaveFile());
      } catch (openError) {
        setError(openError instanceof Error ? openError.message : "The save file could not be opened.");
      }

      return;
    }

    fileInputRef.current?.click();
  }

  async function handleExport(forceSaveAs = false, skipSafety = false): Promise<void> {
    if (!saveFile) {
      return;
    }

    setError("");

    try {
      if (!skipSafety) {
        const safety = editor.validateInventorySafety();

        if (safety.errors.length > 0) {
          setError(safety.errors.map((issue) => issue.message).join(" "));
          playSfx("cancel");
          return;
        }

        if (safety.warnings.length > 0) {
          setPendingSafetyExport({
            forceSaveAs,
            warnings: safety.warnings.map((issue) => issue.message),
          });
          playSfx("modal_open");
          return;
        }
      }

      const result = await saveEditedFile(saveFile.filename, editor.export({ markClean: false }), forceSaveAs);

      if (result.error) {
        setError(result.error);
        return;
      }

      if (!result.canceled && result.saved) {
        playSfx("file_save");
        setSaveFile(editor.markClean(result.filename));
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The save file could not be written.");
    }
  }

  function handleEject(): void {
    playSfx("eject");
    editor.reset();
    setSaveFile(undefined);
    setSections([]);
    setActiveSectionId("");
    setQuery("");
    setError("");
    setSnapshotBytes(null);
  }

  function handleNavigateToSection(sectionId: string): void {
    playSfx("sidebar_close");
    setActiveSectionId(sectionId);
    setSearchOpen(false);
  }

  function handleEditorChange(): void {
    setSaveFile(editor.getSaveFile());
  }

  useEffect(() => {
    if (!desktopRuntime) {
      return undefined;
    }

    const unsubscribeOpen = window.ff7Desktop!.onOpenRequest(() => {
      void handleOpenRequest();
    });
    const unsubscribeSave = window.ff7Desktop!.onSaveRequest(() => {
      void handleExport(false);
    });

    return () => {
      unsubscribeOpen();
      unsubscribeSave();
    };
  });

  return (
    <ThemeProvider theme={rebirthTheme}>
      <CssBaseline />
      <Box
        className={`app-root${saveFile?.validation.isValid ? " app-loaded" : ""}`}
        style={{
          "--rebirth-bg": assetCssUrl("game-assets/rebirth-background.png"),
          "--rebirth-menu-bg": assetCssUrl("game-assets/backgrounds/menu-bg.png"),
        } as CSSProperties}
      >

        <Box className="menu-vignette" />
        <input
          ref={fileInputRef}
          hidden
          type="file"
          accept=".sav"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
        {!saveFile?.validation.isValid && (
          <AppBar position="sticky" elevation={0} className="topbar">
            <Toolbar className="topbar-toolbar">
              <Stack direction="row" spacing={1.5} className="brand-lockup" sx={{ alignItems: "center" }}>
                <Divider flexItem orientation="vertical" />
              </Stack>
            </Toolbar>
          </AppBar>
        )}
        {isLoading && <LinearProgress />}

        {!saveFile?.validation.isValid ? (
          <Box
            className="load-surface"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              void handleFile(event.dataTransfer.files[0]);
            }}
          >


            <Box className="load-panel">
              <Box component="img" src={assetPath("game-assets/rebirth-logo.png")} alt="Final Fantasy VII Rebirth" className="load-logo" />
              <DeveloperPromoCard />
              <Button size="large" variant="contained" startIcon={<UploadFileIcon />} onClick={() => void handleOpenRequest()}>
                Select Save File
              </Button>
              <Typography variant="body2" color="text.secondary">
                Steam saves named ff7rebirth001.sav, ff7rebirth002.sav, and so on
              </Typography>
              {error && (
                <Stack direction="row" spacing={1} className="error-strip" sx={{ alignItems: "center" }}>
                  <WarningAmberIcon color="error" />
                  <Typography color="error">{error}</Typography>
                </Stack>
              )}
            </Box>
          </Box>
        ) : (
          <>
            <Box className="editor-layout">
              <Box component="aside" className="sidebar">
                <Typography className="  menu-spine">Main Menu</Typography>
                <Typography variant="overline" color="text.secondary">
                  {saveFile.filename}
                </Typography>
                <List dense className="main-menu-list">
                  {visibleSections.map((section) => (
                    <ListItemButton
                      key={section.id}
                      selected={section.id === activeSection?.id}
                      onClick={() => { playSfx("nav"); setActiveSectionId(section.id); }}
                    >
                      
                      <ListItemText primary={section.label} />
                    </ListItemButton>
                  ))}
                </List>
                <PartyPortraitRail />
              </Box>

              <Box component="main" className="editor-main">
                {activeSection && (
                  <>
                    <Stack className="section-header" spacing={1.5}>
                      <Stack className="section-title-row" direction={{ xs: "column", md: "row" }} spacing={2}>
              <Box className="section-title-copy">
                          <Typography variant="overline" className="section-kicker">
                            Save Data
                          </Typography>
                          <Typography variant="h3" className="active-section-title">
                            {activeSection.label}
                          </Typography>
                          {activeSection.kind !== "experimental" && activeSection.kind !== "materia-loadouts" && <SectionSummary editor={editor} items={activeSection.items} />}
                        </Box>
                       
                      <EditorToolbar
                        query={query}
                        showHidden={showHidden}
                        onQueryChange={setQuery}
                        onShowHiddenChange={setShowHidden}
                      />
                    </Stack>
                      {error && (
                        <Stack direction="row" spacing={1} className="error-strip" sx={{ alignItems: "center" }}>
                          <WarningAmberIcon color="error" />
                          <Typography color="error">{error}</Typography>
                        </Stack>
                      )}
                      {activeSection.kind !== "experimental" && activeSection.kind !== "dashboard" && activeSection.kind !== "materia-loadouts" && (
                        <BulkInventoryPanel
                          key={activeSection.id}
                          editor={editor}
                          preferredCategory={bulkCategoryForSection(activeSection.id)}
                          onBulkAdd={handleEditorChange}
                        />
                      )}
                    </Stack>
                    {activeSection.kind === "experimental" ? (
                      <DeferredPanel>
                        <ExperimentalProgressPanel editor={editor} onChange={handleEditorChange} />
                      </DeferredPanel>
                    ) : activeSection.kind === "dashboard" ? (
                      <DeferredPanel>
                        <CompletionDashboard editor={editor} onNavigate={handleNavigateToSection} />
                      </DeferredPanel>
                    ) : activeSection.kind === "materia-loadouts" ? (
                      <DeferredPanel>
                        <MateriaLoadoutsPanel editor={editor} onChange={handleEditorChange} />
                      </DeferredPanel>
                    ) : activeSection.id === "weapons" ? (
                      <DeferredPanel>
                        <WeaponsPanel editor={editor} onChange={handleEditorChange} />
                      </DeferredPanel>
                    ) : (
                      <EditorControls
                        key={activeSection.id}
                        editor={editor}
                        items={activeSection.items}
                        query={query}
                        showHidden={showHidden}
                        onChange={handleEditorChange}
                      />
                    )}
                  </>
                )}
              </Box>
            </Box>
            <DeveloperPromoCard compact />
          </>
        )}
        {saveFile?.validation.isValid && (
          <Box className="hud-bar">
            <Stack direction="row" spacing={2} className="hud-metrics">
              <Typography variant="body2">{formatDuration(playtimeSeconds)}</Typography>
              <Typography variant="body2">{gil.toLocaleString()} gil</Typography>
              <Chip size="small" color={saveFile.dirty ? "secondary" : "success"} label={saveFile.dirty ? "Unsaved" : "Saved"} />
            </Stack>
            <Link href="https://github.com/SheruShafiq" target="_blank" rel="noopener noreferrer">
              <Stack direction={'row'} sx={{
                gap: '5px'
              }}><Copyright fontSize="small" /> {"  "}Created and maintained by {"Sheru "}</Stack>
            </Link>
            <Stack direction="row" spacing={1} className="hud-actions">
              <Tooltip title="Global Search">
                <IconButton color="default" onClick={() => { playSfx("sidebar_open"); setSearchOpen(true); }} aria-label="Global search">
                  <SearchIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="Presets / Quick Apply">
                <IconButton color="primary" onClick={() => { playSfx("modal_open"); setPresetsOpen(true); }} aria-label="Presets">
                  <AutoFixHighIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="Import from Another Save">
                <IconButton color="primary" onClick={() => { playSfx("modal_open"); setImportOpen(true); }} aria-label="Section import">
                  <UploadFileIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="Save Diff / Snapshot">
                <IconButton color="default" onClick={() => { playSfx("modal_open"); setDiffOpen(true); }} aria-label="Save diff">
                  <CompareArrowsIcon />
                </IconButton>
              </Tooltip>
              <Button startIcon={<FolderOpenIcon />} variant="outlined" onClick={() => void handleOpenRequest()}>
                Open
              </Button>
              <Tooltip title="Eject">
                <IconButton color="error" onClick={handleEject} aria-label="Eject save">
                  <EjectIcon />
                </IconButton>
              </Tooltip>
              {desktopRuntime && (
                <Tooltip title="Save As">
                  <IconButton color="primary" onClick={() => void handleExport(true)} aria-label="Save As">
                    <SaveAsIcon />
                  </IconButton>
                </Tooltip>
              )}
              <Button startIcon={<SaveIcon />} variant="contained" onClick={() => void handleExport(false)}>
                Save
              </Button>
            </Stack>
          </Box>
        )}
        <DeferredPanel>
          <DesktopUpdatePrompt />
        </DeferredPanel>

        {/* Phase 2: Global Search */}
        {saveFile?.validation.isValid && (
          <DeferredPanel>
            <GlobalSearchPanel
              open={searchOpen}
              editor={editor}
              sections={sections}
              onClose={() => setSearchOpen(false)}
              onNavigate={handleNavigateToSection}
            />
          </DeferredPanel>
        )}

        {/* Phase 3: Save Diff */}
        {saveFile?.validation.isValid && (
          <DeferredPanel>
            <SaveDiffPanel
              open={diffOpen}
              editor={editor}
              snapshotBytes={snapshotBytes}
              onClose={() => setDiffOpen(false)}
              onSnapshotTaken={setSnapshotBytes}
            />
          </DeferredPanel>
        )}

        {/* Phase 4: Presets */}
        {saveFile?.validation.isValid && (
          <DeferredPanel>
            <PresetsPanel
              open={presetsOpen}
              editor={editor}
              onClose={() => setPresetsOpen(false)}
              onChange={handleEditorChange}
            />
          </DeferredPanel>
        )}

        {/* Phase 4: Section Import */}
        {saveFile?.validation.isValid && (
          <DeferredPanel>
            <SectionImportPanel
              open={importOpen}
              editor={editor}
              onClose={() => setImportOpen(false)}
              onChange={handleEditorChange}
            />
          </DeferredPanel>
        )}
        <Dialog open={!!pendingSafetyExport} onClose={() => setPendingSafetyExport(null)} maxWidth="sm" fullWidth>
          <DialogTitle>Review Risky Inventory Changes</DialogTitle>
          <DialogContent>
            <Alert severity="warning" sx={{ mb: 2 }}>
              This save has inventory entries that may be cross-checked by the game. Review them before saving.
            </Alert>
            <Stack spacing={1}>
              {(pendingSafetyExport?.warnings || []).map((warning, index) => (
                <Typography key={`${warning}-${index}`} variant="body2">
                  {warning}
                </Typography>
              ))}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => { playSfx("cancel"); setPendingSafetyExport(null); }}>Cancel</Button>
            <Button
              color="warning"
              variant="contained"
              onClick={() => {
                const pending = pendingSafetyExport;
                setPendingSafetyExport(null);
                if (pending) {
                  void handleExport(pending.forceSaveAs, true);
                }
              }}
            >
              Save Anyway
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </ThemeProvider>
  );
}

function DeferredPanel({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LinearProgress />}>
      {children}
    </Suspense>
  );
}

function PartyPortraitRail() {
  return (
    <Box className="party-rail">
      {partyMembers.map((member, index) => (
        <Stack key={member.id} direction="row" spacing={1.25} className="party-rail-row" sx={{ alignItems: "center" }}>
          <AssetSlot src={member.portrait} label={member.label} className="portrait-slot" />
          <Typography variant="body2">{member.label}</Typography>
          {index === 0 && <Chip size="small" label="Leader" className="leader-chip" />}
        </Stack>
      ))}
    </Box>
  );
}

function AssetSlot({ className, label, src }: { className: string; label: string; src: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <Box className={`${className} asset-slot${failed ? " asset-missing" : ""}`}>
      {!failed && (
        <Box
          component="img"
          src={src}
          alt={label}
          onError={() => setFailed(true)}
        />
      )}
      {failed && <span>{label.charAt(0)}</span>}
    </Box>
  );
}

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${String(hours).padStart(3, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function bulkCategoryForSection(sectionId: string) {
  switch (sectionId) {
    case "weapons":
      return "weapons";
    case "materia":
      return "materia";
    case "inventory":
      return "items";
    case "item-transmuter":
      return "transmuterChips";
    default:
      return undefined;
  }
}

export default App;
