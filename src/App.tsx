import EjectIcon from "@mui/icons-material/Eject";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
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
  ListItemText,
  Stack,
  ThemeProvider,
  Toolbar,
  Tooltip,
  Typography,
  createTheme,
} from "@mui/material";
import { useMemo, useRef, useState } from "react";

import { downloadSave, openBrowserFile } from "./adapters/fileAdapter";
import { BulkInventoryPanel } from "./components/BulkInventoryPanel";
import { EditorControls, EditorToolbar, SectionSummary } from "./components/EditorControls";
import type { FeatureSection, SaveFile } from "./core/model";
import { RebirthSaveEditor } from "./domain/rebirth/RebirthSaveEditor";
import "./App.css";

const theme = createTheme({
  palette: {
    mode: "dark",
    background: {
      default: "#080b0d",
      paper: "rgba(13, 19, 22, 0.88)",
    },
    primary: {
      main: "#74e1d6",
    },
    secondary: {
      main: "#d5b36a",
    },
    error: {
      main: "#ff766d",
    },
    success: {
      main: "#87d37c",
    },
  },
  shape: {
    borderRadius: 8,
  },
  typography: {
    fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
    h1: {
      letterSpacing: 0,
    },
    h2: {
      letterSpacing: 0,
    },
    button: {
      letterSpacing: 0,
      textTransform: "none",
    },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          minHeight: 36,
        },
      },
    },
    MuiTextField: {
      defaultProps: {
        variant: "outlined",
      },
    },
  },
});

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

  const activeSection = sections.find((section) => section.id === activeSectionId) || sections[0];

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
      setActiveSectionId(featureSections[0]?.id || "");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Not a valid save file.");
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleExport(): void {
    if (!saveFile) {
      return;
    }

    downloadSave(saveFile.filename, editor.export());
    setSaveFile(editor.getSaveFile());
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

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box className="app-root">
        <AppBar position="sticky" elevation={0} className="topbar">
          <Toolbar className="topbar-toolbar">
            <Stack direction="row" spacing={1.5} className="brand-lockup" sx={{ alignItems: "center" }}>
              <Box component="img" src="/game-assets/rebirth-logo.png" alt="Final Fantasy VII Rebirth" className="game-logo" />
              <Divider flexItem orientation="vertical" />
              <Typography variant="subtitle2">Save Editor</Typography>
            </Stack>

            <Stack direction="row" spacing={1} className="topbar-actions" sx={{ alignItems: "center" }}>
              {saveFile?.validation.isValid && (
                <>
                  <Chip size="small" color={saveFile.dirty ? "secondary" : "success"} label={saveFile.dirty ? "Unsaved" : "Saved"} />
                  <Tooltip title="Eject">
                    <IconButton color="error" onClick={handleEject} aria-label="Eject save">
                      <EjectIcon />
                    </IconButton>
                  </Tooltip>
                  <Button startIcon={<SaveIcon />} variant="contained" onClick={handleExport}>
                    Save
                  </Button>
                </>
              )}
              <Button startIcon={<FolderOpenIcon />} variant="outlined" onClick={() => fileInputRef.current?.click()}>
                Open
              </Button>
              <input
                ref={fileInputRef}
                hidden
                type="file"
                accept=".sav"
                onChange={(event) => void handleFile(event.target.files?.[0])}
              />
            </Stack>
          </Toolbar>
        </AppBar>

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
              <Box component="img" src="/game-assets/rebirth-logo.png" alt="Final Fantasy VII Rebirth" className="load-logo" />
              <Button size="large" variant="contained" startIcon={<UploadFileIcon />} onClick={() => fileInputRef.current?.click()}>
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
              <Typography variant="overline" color="text.secondary">
                {saveFile.filename}
              </Typography>
              <List dense>
                {sections.map((section) => (
                  <ListItemButton
                    key={section.id}
                    selected={section.id === activeSection?.id}
                    onClick={() => setActiveSectionId(section.id)}
                  >
                    <ListItemText primary={section.label} />
                  </ListItemButton>
                ))}
              </List>
            </Box>

            <Box component="main" className="editor-main">
              {activeSection && (
                <>
                  <Stack className="section-header" spacing={1.5}>
                    <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ justifyContent: "space-between" }}>
                      <Box>
                        <Typography variant="h4">{activeSection.label}</Typography>
                        <SectionSummary editor={editor} items={activeSection.items} />
                      </Box>
                      <EditorToolbar
                        query={query}
                        showHidden={showHidden}
                        onQueryChange={setQuery}
                        onShowHiddenChange={setShowHidden}
                      />
                    </Stack>
                    <BulkInventoryPanel editor={editor} onBulkAdd={handleEditorChange} />
                  </Stack>
                  <EditorControls
                    key={activeSection.id}
                    editor={editor}
                    items={activeSection.items}
                    query={query}
                    showHidden={showHidden}
                    onChange={handleEditorChange}
                  />
                </>
              )}
            </Box>
          </Box>
        )}
      </Box>
    </ThemeProvider>
  );
}

export default App;
