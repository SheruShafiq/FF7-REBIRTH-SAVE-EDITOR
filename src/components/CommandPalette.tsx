import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import {
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import type { TFunction } from "i18next";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { FeatureSection } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { type SchemaIndexEntry, buildSchemaIndex } from "../domain/rebirth/schemaIndex";
import { localizeSectionLabel } from "../i18nUtils";
import { playSfx } from "../sfx";
import type { ToolActionId, ToolRegistryEntry } from "./shell/toolRegistry";

interface CommandPaletteProps {
  editor: RebirthSaveEditor;
  onAction: (action: ToolActionId) => void;
  onClose: () => void;
  onNavigate: (sectionId: string) => void;
  open: boolean;
  sections: FeatureSection[];
  tools: ToolRegistryEntry[];
}

type CommandResult =
  | { entry: ToolRegistryEntry; kind: "tool" }
  | { entry: SchemaIndexEntry; kind: "field" };

function entryMatchesQuery(entry: SchemaIndexEntry, q: string): boolean {
  const lower = q.toLowerCase();
  return (
    entry.fieldLabel.toLowerCase().includes(lower) ||
    entry.path.toLowerCase().includes(lower) ||
    entry.sectionLabel.toLowerCase().includes(lower)
  );
}

function toolMatchesQuery(entry: ToolRegistryEntry, q: string): boolean {
  const lower = q.toLowerCase();
  return [
    entry.label,
    entry.description,
    entry.group,
    entry.risk,
    ...entry.badges,
    ...entry.keywords,
  ].some((value) => value.toLowerCase().includes(lower));
}

function readEntryValue(editor: RebirthSaveEditor, entry: SchemaIndexEntry, t: TFunction): string {
  try {
    if (entry.kind === "bitflag" && entry.bitflagsItem) {
      const flags = editor.readBitflags(entry.bitflagsItem);
      const match = flags.find((f) => f.offset === entry.flag?.offset && f.bit === entry.flag?.bit);
      return match ? (match.checked ? t("common.on") : t("common.off")) : "-";
    }
    if (entry.kind === "int" && entry.intItem) {
      return String(editor.readInt(entry.intItem));
    }
  } catch {
    return "-";
  }
  return "-";
}

export function CommandPalette({ editor, onAction, onClose, onNavigate, open, sections, tools }: CommandPaletteProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleQueryChange(value: string): void {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => playSfx("typing"), 300);
    setQuery(value);
  }

  const index = useMemo(() => buildSchemaIndex(sections), [sections]);
  const deferredQuery = useDeferredValue(query);

  const results = useMemo<CommandResult[]>(() => {
    const q = deferredQuery.trim();
    const suggested = tools.filter((tool) => tool.sectionId || tool.action).slice(0, 8);
    if (q.length < 2) {
      return suggested.map((entry) => ({ kind: "tool", entry }));
    }

    const toolResults = tools
      .filter((tool) => (tool.sectionId || tool.action) && toolMatchesQuery(tool, q))
      .slice(0, 24)
      .map((entry): CommandResult => ({ kind: "tool", entry }));

    const fieldResults = index
      .filter((entry) => entryMatchesQuery(entry, q))
      .slice(0, 80)
      .map((entry): CommandResult => ({ kind: "field", entry }));

    return [...toolResults, ...fieldResults].slice(0, 100);
  }, [deferredQuery, index, tools]);

  function handleClose(): void {
    playSfx("sidebar_close");
    onClose();
  }

  function runResult(result: CommandResult): void {
    playSfx("nav");
    if (result.kind === "tool") {
      if (result.entry.sectionId) {
        onNavigate(result.entry.sectionId);
      } else if (result.entry.action) {
        onAction(result.entry.action);
      }
    } else {
      onNavigate(result.entry.sectionId);
    }
    handleClose();
  }

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={handleClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: "100%", sm: 560 },
            background: "linear-gradient(160deg, rgba(2, 22, 58, 0.98), rgba(0, 8, 24, 0.98))",
            borderLeft: "1px solid rgba(165, 231, 255, 0.28)",
          },
        },
      }}
    >
      <Stack sx={{ height: "100%", overflow: "hidden" }}>
        <Stack direction="row" spacing={1} sx={{ px: 2, pt: 2, pb: 1, alignItems: "center" }}>
          <AutoAwesomeIcon color="primary" />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h6">Command Palette</Typography>
            <Typography variant="caption" color="text.secondary">
              Search tools, actions, and schema fields.
            </Typography>
          </Box>
          <Chip size="small" label="Ctrl+K" variant="outlined" />
          <IconButton size="small" onClick={handleClose} aria-label={t("globalSearch.close")}>
            <CloseIcon />
          </IconButton>
        </Stack>

        <Box sx={{ px: 2, pb: 1 }}>
          <TextField
            autoFocus
            fullWidth
            size="small"
            placeholder="Try Zack, bulk add materia, Gilgamesh, compare, Gil, or hard mode"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: query ? (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={() => setQuery("")} aria-label={t("common.clear")}>
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
              },
            }}
          />
        </Box>

        <Box sx={{ px: 2, pb: 0.5 }}>
          <Typography variant="caption" color="text.secondary">
            {deferredQuery.trim().length < 2 ? "Suggested commands" : `${results.length} results`}
          </Typography>
        </Box>

        <Box sx={{ flex: 1, overflowY: "auto" }}>
          <List dense disablePadding>
            {results.map((result, index) => {
              if (result.kind === "tool") {
                return (
                  <ListItemButton key={`${result.entry.id}-${index}`} onClick={() => runResult(result)}>
                    <ListItemText
                      primary={<Typography variant="body2">{result.entry.label}</Typography>}
                      secondary={(
                        <Typography variant="caption" color="text.secondary">
                          {result.entry.description}
                        </Typography>
                      )}
                    />
                    <Stack direction="row" spacing={0.5} sx={{ ml: 1, flexShrink: 0 }}>
                      <Chip size="small" label={result.entry.group} variant="outlined" />
                      <Chip size="small" label={result.entry.risk} color={result.entry.risk === "guarded" || result.entry.risk === "experimental" ? "warning" : "primary"} variant="outlined" />
                    </Stack>
                  </ListItemButton>
                );
              }

              const value = readEntryValue(editor, result.entry, t);
              return (
                <ListItemButton key={`${result.entry.sectionId}-${result.entry.path}-${index}`} onClick={() => runResult(result)}>
                  <ListItemText
                    primary={<Typography variant="body2">{result.entry.fieldLabel}</Typography>}
                    secondary={(
                      <Typography variant="caption" color="text.secondary">
                        {localizeSectionLabel(t, result.entry.sectionId, result.entry.sectionLabel)} / {result.entry.path}
                      </Typography>
                    )}
                  />
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 1, whiteSpace: "nowrap" }}>
                    {value}
                  </Typography>
                </ListItemButton>
              );
            })}
          </List>

          {deferredQuery.trim().length >= 2 && results.length === 0 && (
            <>
              <Divider />
              <Box sx={{ px: 2, py: 3, textAlign: "center" }}>
                <Typography color="text.secondary">{t("globalSearch.noMatches")}</Typography>
              </Box>
            </>
          )}
        </Box>
      </Stack>
    </Drawer>
  );
}
