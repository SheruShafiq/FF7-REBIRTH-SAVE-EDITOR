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
import { useMemo, useRef, useState } from "react";

import type { FeatureSection } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { type SchemaIndexEntry, buildSchemaIndex } from "../domain/rebirth/schemaIndex";
import { playSfx } from "../sfx";

interface GlobalSearchPanelProps {
  open: boolean;
  editor: RebirthSaveEditor;
  sections: FeatureSection[];
  onClose: () => void;
  onNavigate: (sectionId: string) => void;
}

function entryMatchesQuery(entry: SchemaIndexEntry, q: string): boolean {
  const lower = q.toLowerCase();
  return (
    entry.fieldLabel.toLowerCase().includes(lower) ||
    entry.path.toLowerCase().includes(lower) ||
    entry.sectionLabel.toLowerCase().includes(lower)
  );
}

function groupBySection(entries: SchemaIndexEntry[]): Map<string, SchemaIndexEntry[]> {
  const map = new Map<string, SchemaIndexEntry[]>();
  for (const entry of entries) {
    const key = `${entry.sectionId}__${entry.sectionLabel}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(entry);
  }
  return map;
}

function readEntryValue(editor: RebirthSaveEditor, entry: SchemaIndexEntry): string {
  try {
    if (entry.kind === "bitflag" && entry.bitflagsItem) {
      const flags = editor.readBitflags(entry.bitflagsItem);
      const match = flags.find(
        (f) => f.offset === entry.flag?.offset && f.bit === entry.flag?.bit,
      );
      return match ? (match.checked ? "✓ On" : "○ Off") : "—";
    }
    if (entry.kind === "int" && entry.intItem) {
      const val = editor.readInt(entry.intItem);
      return String(val);
    }
  } catch {
    // skip
  }
  return "—";
}

export function GlobalSearchPanel({ open, editor, sections, onClose, onNavigate }: GlobalSearchPanelProps) {
  const [query, setQuery] = useState("");
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleQueryChange(value: string): void {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => playSfx("typing"), 300);
    setQuery(value);
  }

  const index = useMemo(() => buildSchemaIndex(sections), [sections]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (q.length < 2) return [];
    return index.filter((entry) => entryMatchesQuery(entry, q)).slice(0, 200);
  }, [index, query]);

  const grouped = useMemo(() => groupBySection(filtered), [filtered]);

  function handleClose(): void {
    playSfx("sidebar_close");
    onClose();
  }

  function handleNavigate(sectionId: string): void {
    playSfx("nav");
    onNavigate(sectionId);
    handleClose();
  }

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={handleClose}
      slotProps={{ paper: { sx: { width: { xs: "100%", sm: 480 }, p: 0 } } }}
    >
      <Stack sx={{ height: "100%", overflow: "hidden" }}>
        {/* Header */}
        <Stack direction="row" spacing={1} sx={{ px: 2, pt: 2, pb: 1, alignItems: "center" }}>
          <SearchIcon color="primary" />
          <Typography variant="h6" sx={{ flex: 1 }}>
            Global Search
          </Typography>
          <IconButton size="small" onClick={handleClose} aria-label="Close search">
            <CloseIcon />
          </IconButton>
        </Stack>

        <Box sx={{ px: 2, pb: 1 }}>
          <TextField
            autoFocus
            fullWidth
            size="small"
            placeholder="Search fields, flags, items…"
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
                    <IconButton size="small" onClick={() => setQuery("")} aria-label="Clear">
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
              },
            }}
          />
        </Box>

        {query.trim().length >= 2 && (
          <Box sx={{ px: 2, pb: 0.5 }}>
            <Typography variant="caption" color="text.secondary">
              {filtered.length === 200 ? "200+ results (showing first 200)" : `${filtered.length} results`}
            </Typography>
          </Box>
        )}

        {query.trim().length > 0 && query.trim().length < 2 && (
          <Box sx={{ px: 2, py: 1 }}>
            <Typography variant="caption" color="text.secondary">
              Type at least 2 characters to search.
            </Typography>
          </Box>
        )}

        {/* Results */}
        <Box sx={{ flex: 1, overflowY: "auto" }}>
          {Array.from(grouped.entries()).map(([key, entries]) => {
            const [sectionId, sectionLabel] = key.split("__");
            return (
              <Box key={key}>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{
                    px: 2,
                    py: 0.75,
                    alignItems: "center",
                    background: "linear-gradient(90deg, rgba(0, 10, 28, 0.82), rgba(0, 30, 70, 0.35))",
                    borderBottom: "1px solid rgba(165, 231, 255, 0.12)",
                    borderTop: "1px solid rgba(165, 231, 255, 0.08)",
                  }}
                >
                  <Typography variant="overline" sx={{ fontSize: "0.65rem", color: "primary.main", letterSpacing: "0.1em" }}>
                    {sectionLabel}
                  </Typography>
                  <Chip size="small" label={entries.length} />
                  <Box sx={{ flex: 1 }} />
                  <Chip
                    size="small"
                    label="Go to section"
                    clickable
                    onClick={() => handleNavigate(sectionId)}
                    color="primary"
                    variant="outlined"
                  />
                </Stack>
                <Divider />
                <List dense disablePadding>
                  {entries.map((entry, i) => {
                    const value = readEntryValue(editor, entry);
                    return (
                      <ListItemButton
                        key={i}
                        onClick={() => handleNavigate(entry.sectionId)}
                        sx={{ pl: 2 }}
                      >
                        <ListItemText
                          primary={<Typography variant="body2">{entry.fieldLabel}</Typography>}
                          secondary={(
                            <Typography variant="caption" color="text.secondary">
                              {entry.path || entry.sectionLabel}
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
              </Box>
            );
          })}

          {query.trim().length >= 2 && filtered.length === 0 && (
            <Box sx={{ px: 2, py: 3, textAlign: "center" }}>
              <Typography color="text.secondary">No matching fields found.</Typography>
            </Box>
          )}

          {query.trim().length === 0 && (
            <Box sx={{ px: 2, py: 3, textAlign: "center" }}>
              <Typography color="text.secondary">
                Search across all save sections — fields, flags, items…
              </Typography>
            </Box>
          )}
        </Box>
      </Stack>
    </Drawer>
  );
}
