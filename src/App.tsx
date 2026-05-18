import EjectIcon from "@mui/icons-material/Eject";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import SaveAsIcon from "@mui/icons-material/SaveAs";
import SaveIcon from "@mui/icons-material/Save";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  AppBar,
  Box,
  Button,
  Chip,
  CssBaseline,
  Divider,
  IconButton,
  LinearProgress,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  ThemeProvider,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";

import { hasDesktopBridge, openBrowserFile, openDesktopSaveFile, saveEditedFile } from "./adapters/fileAdapter";
import { BulkInventoryPanel } from "./components/BulkInventoryPanel";
import { DesktopUpdatePrompt } from "./components/DesktopUpdatePrompt";
import { EditorControls, EditorToolbar, SectionSummary } from "./components/EditorControls";
import { ExperimentalProgressPanel } from "./components/ExperimentalProgressPanel";
import { assetCssUrl, assetPath } from "./core/assets";
import type { FeatureSection, SaveFile } from "./core/model";
import { RebirthSaveEditor } from "./domain/rebirth/RebirthSaveEditor";
import { getSectionVisual, partyMembers } from "./domain/rebirth/visualAssets";
import { rebirthTheme } from "./theme/rebirthTheme";
import "./App.css";
import { Copyright } from "@mui/icons-material";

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

  async function handleExport(forceSaveAs = false): Promise<void> {
    if (!saveFile) {
      return;
    }

    setError("");

    try {
      const result = await saveEditedFile(saveFile.filename, editor.export({ markClean: false }), forceSaveAs);

      if (result.error) {
        setError(result.error);
        return;
      }

      if (!result.canceled && result.saved) {
        setSaveFile(editor.markClean(result.filename));
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The save file could not be written.");
    }
  }

  function handleEject(): void {
    editor.reset();
    setSaveFile(undefined);
    setSections([]);
    setActiveSectionId("");
    setQuery("");
    setError("");
  }

  function handleEditorChange(): void {
    setSaveFile(editor.getSaveFile());
    setSections(editor.getFeatureSections());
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
                <Box component="img" src={assetPath("game-assets/rebirth-logo.png")} alt="Final Fantasy VII Rebirth" className="game-logo" />
                <Divider flexItem orientation="vertical" />
                <Typography variant="subtitle2">Save Editor</Typography>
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
                    onClick={() => setActiveSectionId(section.id)}
                  >
                    <ListItemIcon className="menu-section-icon">
                      {getSectionVisual(section.id) && (
                        <Box component="img" src={getSectionVisual(section.id)!.icon} alt="" />
                      )}
                    </ListItemIcon>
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
                        {activeSection.kind !== "experimental" && <SectionSummary editor={editor} items={activeSection.items} />}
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
                    {activeSection.kind !== "experimental" && (
                      <BulkInventoryPanel
                        key={activeSection.id}
                        editor={editor}
                        preferredCategory={bulkCategoryForSection(activeSection.id)}
                        onBulkAdd={handleEditorChange}
                      />
                    )}
                  </Stack>
                  {activeSection.kind === "experimental" ? (
                    <ExperimentalProgressPanel editor={editor} onChange={handleEditorChange} />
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
        )}
        {saveFile?.validation.isValid && (
          <Box className="hud-bar">
            <Stack direction="row" spacing={2} className="hud-metrics">
              <Typography variant="body2">{formatDuration(playtimeSeconds)}</Typography>
              <Typography variant="body2">{gil.toLocaleString()} gil</Typography>
              <Chip size="small" color={saveFile.dirty ? "secondary" : "success"} label={saveFile.dirty ? "Unsaved" : "Saved"} />
            </Stack>
            <Stack direction={'row'}><Copyright fontSize="small" /> {"  "}Created and maintained by {"Sheru "}</Stack>
            <Stack direction="row" spacing={1} className="hud-actions">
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
        <DesktopUpdatePrompt />
      </Box>
    </ThemeProvider>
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
