import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import GroupIcon from "@mui/icons-material/Group";
import InventoryIcon from "@mui/icons-material/Inventory";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import TravelExploreIcon from "@mui/icons-material/TravelExplore";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { Box, Button, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";

import type { BulkAddCategory, SaveFile } from "../core/model";
import { OPERATIONS_SECTION_ID } from "./shell/toolRegistry";

interface CommandCenterProps {
  gil: number;
  onBulkAdd: (category: BulkAddCategory) => void;
  onNavigate: (sectionId: string) => void;
  onOpenDiff: () => void;
  onOpenImport: () => void;
  playtime: string;
  saveFile: SaveFile;
}

export function CommandCenter({ gil, onBulkAdd, onNavigate, onOpenDiff, onOpenImport, playtime, saveFile }: CommandCenterProps) {
  return (
    <Box sx={{ px: "clamp(20px, 3vw, 40px)", py: 3 }}>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="overline" sx={{ color: "rgba(220, 245, 255, 0.48)", fontSize: 10 }}>
            Loaded save
          </Typography>
          <Stack direction={{ xs: "column", md: "row" }} spacing={1} sx={{ alignItems: { md: "center" }, mt: 0.5, flexWrap: "wrap" }}>
            <Typography variant="h4" sx={{ lineHeight: 1 }}>
              Command Center
            </Typography>
            <Chip label={saveFile.filename} variant="outlined" />
            <Chip label={playtime} variant="outlined" />
            <Chip label={`${gil.toLocaleString()} Gil`} color="secondary" variant="outlined" />
            <Chip label={saveFile.dirty ? "Unsaved changes" : "Clean"} color={saveFile.dirty ? "secondary" : "success"} variant="outlined" />
          </Stack>
        </Box>

        <Typography variant="body1" sx={{ color: "rgba(220, 245, 255, 0.72)", maxWidth: 900 }}>
          Pick the job first. The editor keeps verified tools, guarded operations, transfer utilities, and lab surfaces separated so you can move quickly without guessing where a feature lives.
        </Typography>

        <Box
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: {
              xs: "minmax(0, 1fr)",
              md: "repeat(2, minmax(0, 1fr))",
              xl: "repeat(3, minmax(0, 1fr))",
            },
          }}
        >
          <TaskCard
            icon={<GroupIcon />}
            title="Party & Builds"
            status="Verified tools available"
            body="Change the active party, manage materia builds, and edit weapons, equipment, materia, and character values."
            actions={(
              <>
                <Button variant="contained" onClick={() => onNavigate("active-party")}>Open Party Tools</Button>
                <Button variant="outlined" onClick={() => onNavigate("materia-loadouts")}>Materia Loadouts</Button>
              </>
            )}
          />
          <TaskCard
            icon={<InventoryIcon />}
            title="Inventory & Rewards"
            status="Bulk add is visible in context"
            body="Add items, materia, weapons, cards, transmuter chips, and review guarded reward categories before writing."
            actions={(
              <>
                <Button variant="contained" onClick={() => onNavigate("inventory")}>Open Inventory</Button>
                <Button variant="outlined" onClick={() => onBulkAdd("items")}>Bulk Add Items</Button>
              </>
            )}
          />
          <TaskCard
            icon={<TravelExploreIcon />}
            title="Completion & Unlocks"
            status="Progress hub plus mapped editors"
            body="Review World Intel, Enemy Intel, Challenges, Queen's Blood, piano, chocobo stops, mini-games, and events."
            actions={(
              <>
                <Button variant="contained" onClick={() => onNavigate("completion-dashboard")}>Open Dashboard</Button>
                <Button variant="outlined" onClick={() => onNavigate("enemy-intel")}>Enemy Intel</Button>
              </>
            )}
          />
          <TaskCard
            icon={<RestartAltIcon />}
            title="Rebattle & Reset"
            status="Guarded changes require preview"
            body="Replay or reset permanent content through operations that keep safe, guarded, and reset tools clearly separated."
            actions={(
              <>
                <Button color="warning" variant="contained" onClick={() => onNavigate(OPERATIONS_SECTION_ID)}>Open Operations</Button>
                <Button variant="outlined" onClick={() => onNavigate("experimental-progress")}>Labs</Button>
              </>
            )}
          />
          <TaskCard
            icon={<CompareArrowsIcon />}
            title="Transfer & Compare"
            status="Preview before apply"
            body="Import selected sections from another save and compare current edits against snapshots without hiding the tools in the top bar."
            actions={(
              <>
                <Button startIcon={<UploadFileIcon />} variant="contained" onClick={onOpenImport}>Import Save</Button>
                <Button startIcon={<CompareArrowsIcon />} variant="outlined" onClick={onOpenDiff}>Save Diff</Button>
              </>
            )}
          />
          <TaskCard
            icon={<AutoAwesomeIcon />}
            title="Fast Paths"
            status="Command palette: Ctrl+K"
            body="Search normal words like Zack, Gilgamesh, bulk add materia, compare, hard mode, or Queen's Blood."
            actions={(
              <>
                <Button variant="outlined" onClick={() => onBulkAdd("materia")}>Bulk Add Materia</Button>
                <Button variant="outlined" onClick={() => onNavigate(OPERATIONS_SECTION_ID)}>Quick Apply</Button>
              </>
            )}
          />
        </Box>
      </Stack>
    </Box>
  );
}

function TaskCard({ actions, body, icon, status, title }: { actions: ReactNode; body: string; icon: ReactNode; status: string; title: string }) {
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <Stack spacing={1.5} sx={{ height: "100%" }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Box sx={{ color: "primary.main", display: "flex" }}>{icon}</Box>
            <Typography variant="h6" sx={{ flex: 1, fontSize: 18 }}>
              {title}
            </Typography>
          </Stack>
          <Chip size="small" label={status} variant="outlined" color={/guarded|preview/i.test(status) ? "warning" : "success"} sx={{ alignSelf: "flex-start" }} />
          <Typography variant="body2" sx={{ color: "rgba(220, 245, 255, 0.68)", flex: 1 }}>
            {body}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
            {actions}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
