import BackupIcon from "@mui/icons-material/Backup";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import MenuIcon from "@mui/icons-material/Menu";
import MenuOpenIcon from "@mui/icons-material/MenuOpen";
import SaveAsIcon from "@mui/icons-material/SaveAs";
import SaveIcon from "@mui/icons-material/Save";
import SearchIcon from "@mui/icons-material/Search";
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import { memo, type ReactElement, type ReactNode } from "react";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import BuildIcon from "@mui/icons-material/Build";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import DashboardIcon from "@mui/icons-material/Dashboard";
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents";
import EventIcon from "@mui/icons-material/Event";
import GitHubIcon from "@mui/icons-material/GitHub";
import GroupIcon from "@mui/icons-material/Group";
import HomeRepairServiceIcon from "@mui/icons-material/HomeRepairService";
import InventoryIcon from "@mui/icons-material/Inventory";
import PestControlIcon from "@mui/icons-material/PestControl";
import PublishedWithChangesIcon from "@mui/icons-material/PublishedWithChanges";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import ScienceIcon from "@mui/icons-material/Science";
import SecurityIcon from "@mui/icons-material/Security";
import SportsEsportsIcon from "@mui/icons-material/SportsEsports";
import StarIcon from "@mui/icons-material/Star";
import StyleIcon from "@mui/icons-material/Style";
import TransformIcon from "@mui/icons-material/Transform";
import TravelExploreIcon from "@mui/icons-material/TravelExplore";
import TuneIcon from "@mui/icons-material/Tune";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { useTranslation } from "react-i18next";

import { assetPath } from "../../core/assets";
import type { SaveFile } from "../../core/model";
import type { CharacterVisual } from "../../domain/rebirth/visualAssets";
import { localizeCharacterVisualId } from "../../i18nUtils";
import { LanguageSwitcher } from "../LanguageSwitcher";
import type { ToolGroupDefinition, ToolRegistryEntry, ToolRisk } from "./toolRegistry";
import { TOOL_GROUPS } from "./toolRegistry";

export const RAIL_WIDTH = 260;
export const RAIL_COLLAPSED_WIDTH = 72;
export const INSPECTOR_WIDTH = 296;

interface AppShellProps {
  activeTool?: ToolRegistryEntry;
  children: ReactNode;
  drawerCollapsed: boolean;
  gil?: number;
  isValidSave: boolean;
  nav?: {
    activeSectionId: string;
    groups?: ToolGroupDefinition[];
    onAction: (action: NonNullable<ToolRegistryEntry["action"]>) => void;
    onNavigate: (id: string) => void;
    partyMembers: CharacterVisual[];
    tools: ToolRegistryEntry[];
  };
  onBackup: () => void;
  onOpenFile: () => void;
  onOpenSearch: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onToggleNavigation: () => void;
  playtime?: string;
  saveFile?: SaveFile;
}

export function AppShell({
  activeTool,
  children,
  drawerCollapsed,
  gil,
  isValidSave,
  nav,
  onBackup,
  onOpenFile,
  onOpenSearch,
  onSave,
  onSaveAs,
  onToggleNavigation,
  playtime,
  saveFile,
}: AppShellProps) {
  return (
    <>
      <TopCommandBar
        dirty={Boolean(saveFile?.dirty)}
        drawerCollapsed={drawerCollapsed}
        filename={saveFile?.filename}
        gil={gil}
        isValidSave={isValidSave}
        onBackup={onBackup}
        onOpenFile={onOpenFile}
        onOpenSearch={onOpenSearch}
        onSave={onSave}
        onSaveAs={onSaveAs}
        onToggleNavigation={onToggleNavigation}
        playtime={playtime}
      />
      {isValidSave && nav ? (
        <Box sx={{ flex: 1, display: "flex", overflow: "hidden", position: "relative", zIndex: 1 }}>
          <GroupedNavigationRail collapsed={drawerCollapsed} {...nav} />
          <MainWorkspace>{children}</MainWorkspace>
          <RightInspector activeTool={activeTool} dirty={Boolean(saveFile?.dirty)} filename={saveFile?.filename} />
        </Box>
      ) : (
        children
      )}
    </>
  );
}

interface TopCommandBarProps {
  dirty: boolean;
  drawerCollapsed: boolean;
  filename?: string;
  gil?: number;
  isValidSave: boolean;
  onBackup: () => void;
  onOpenFile: () => void;
  onOpenSearch: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onToggleNavigation: () => void;
  playtime?: string;
}

function TopCommandBar({
  dirty,
  drawerCollapsed,
  filename,
  gil,
  isValidSave,
  onBackup,
  onOpenFile,
  onOpenSearch,
  onSave,
  onSaveAs,
  onToggleNavigation,
  playtime,
}: TopCommandBarProps) {
  const { t } = useTranslation();

  return (
    <AppBar position="static" elevation={0} sx={{ zIndex: 2, flexShrink: 0 }}>
      <Toolbar sx={{ minHeight: 58, px: "clamp(14px, 2.5vw, 28px)", gap: 1 }}>
        {isValidSave && (
          <Tooltip title={t("app.toggleNavigation")}>
            <IconButton
              size="small"
              edge="start"
              onClick={onToggleNavigation}
              sx={{ mr: 0.5, color: "rgba(237, 249, 255, 0.7)" }}
              aria-label={t("app.toggleNavigation")}
            >
              {drawerCollapsed ? <MenuIcon fontSize="small" /> : <MenuOpenIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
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
              label={filename}
              variant="outlined"
              sx={{
                ml: 1,
                height: 22,
                fontSize: 10,
                fontFamily: '"Cascadia Mono", "Consolas", monospace',
                borderColor: "rgba(165, 231, 255, 0.28)",
                color: "rgba(220, 245, 255, 0.76)",
                display: { xs: "none", sm: "flex" },
              }}
            />
            <Chip
              size="small"
              color={dirty ? "secondary" : "success"}
              label={dirty ? t("editor.unsavedChanges") : "Clean"}
              sx={{ height: 22, fontSize: 10 }}
            />
          </>
        )}
        <Box sx={{ flex: 1 }} />
        {isValidSave ? (
          <>
            <Typography
              variant="caption"
              sx={{
                fontFamily: '"Cascadia Mono", "Consolas", monospace',
                color: "rgba(237, 249, 255, 0.55)",
                mr: 0.5,
                display: { xs: "none", lg: "block" },
              }}
            >
              {playtime}
            </Typography>
            <Typography
              variant="caption"
              sx={{
                fontFamily: '"Cascadia Mono", "Consolas", monospace',
                color: "rgba(237, 249, 255, 0.55)",
                mr: 1,
                display: { xs: "none", lg: "block" },
              }}
            >
              {(gil ?? 0).toLocaleString()} {t("party.gil")}
            </Typography>
            <Divider orientation="vertical" flexItem sx={{ mx: 0.5, opacity: 0.3 }} />
            <Button size="small" startIcon={<SearchIcon />} variant="outlined" onClick={onOpenSearch}>
              Command
            </Button>
            <Button size="small" startIcon={<BackupIcon />} variant="outlined" onClick={onBackup} sx={{ display: { xs: "none", sm: "inline-flex" } }}>
              Backup
            </Button>
            <Button size="small" startIcon={<SaveAsIcon />} variant="outlined" onClick={onSaveAs} sx={{ display: { xs: "none", md: "inline-flex" } }}>
              {t("file.saveAsFile")}
            </Button>
            <Button size="small" startIcon={<SaveIcon />} variant="contained" onClick={onSave}>
              {t("common.save")}
            </Button>
          </>
        ) : (
          <Button size="small" startIcon={<FolderOpenIcon />} variant="outlined" onClick={onOpenFile}>
            {t("file.openFile")}
          </Button>
        )}
      </Toolbar>
    </AppBar>
  );
}

interface GroupedNavigationRailProps {
  activeSectionId: string;
  collapsed: boolean;
  groups?: ToolGroupDefinition[];
  onAction: (action: NonNullable<ToolRegistryEntry["action"]>) => void;
  onNavigate: (id: string) => void;
  partyMembers: CharacterVisual[];
  tools: ToolRegistryEntry[];
}

export const GroupedNavigationRail = memo(function GroupedNavigationRail({
  activeSectionId,
  collapsed,
  groups = TOOL_GROUPS,
  onAction,
  onNavigate,
  partyMembers,
  tools,
}: GroupedNavigationRailProps) {
  const { t } = useTranslation();
  const width = collapsed ? RAIL_COLLAPSED_WIDTH : RAIL_WIDTH;

  return (
    <Drawer
      variant="permanent"
      sx={{
        width,
        flexShrink: 0,
        transition: "width 200ms cubic-bezier(0.4, 0, 0.2, 1)",
        "& .MuiDrawer-paper": {
          width,
          position: "relative",
          height: "100%",
          overflow: "hidden",
          transition: "width 200ms cubic-bezier(0.4, 0, 0.2, 1)",
          display: "flex",
          flexDirection: "column",
          background:
            "linear-gradient(106deg, rgba(2, 24, 60, 0.92), rgba(1, 13, 36, 0.82) 60%, rgba(0, 0, 0, 0.46)), linear-gradient(90deg, rgba(91, 208, 255, 0.12), transparent 34%)",
          backdropFilter: "blur(18px)",
          borderRight: "1px solid rgba(165, 231, 255, 0.30)",
          boxSizing: "border-box",
        },
      }}
    >
      {!collapsed && (
        <Box sx={{ px: 2, pt: 1.5, pb: 0.75 }}>
          <Typography variant="overline" sx={{ color: "rgba(233, 249, 255, 0.52)", fontSize: "0.6rem" }}>
            Command Rail
          </Typography>
        </Box>
      )}
      {collapsed && <Box sx={{ pt: 1 }} />}

      <List
        dense
        sx={{
          flex: 1,
          overflowY: "auto",
          overflowX: "hidden",
          p: 0,
          "&::-webkit-scrollbar": { width: 4 },
          "&::-webkit-scrollbar-track": { background: "transparent" },
          "&::-webkit-scrollbar-thumb": { background: "rgba(130, 244, 255, 0.2)", borderRadius: 2 },
        }}
      >
        {groups.map((group) => {
          const groupTools = tools.filter((tool) => tool.group === group.id && (tool.sectionId || tool.action));
          if (!groupTools.length) return null;

          return (
            <Box key={group.id}>
              {!collapsed && (
                <Typography
                  variant="overline"
                  sx={{
                    display: "block",
                    px: 2,
                    pt: 1.4,
                    pb: 0.45,
                    color: group.id === "operations" ? "rgba(255, 190, 100, 0.9)" : "rgba(130, 244, 255, 0.82)",
                    fontSize: "0.58rem",
                  }}
                >
                  {group.label}
                </Typography>
              )}
              {groupTools.map((tool) => {
                const isActive = Boolean(tool.sectionId && tool.sectionId === activeSectionId);
                const icon = getIcon(tool.icon);
                const itemButton = (
                  <ListItemButton
                    key={tool.id}
                    selected={isActive}
                    onClick={() => {
                      if (tool.sectionId) onNavigate(tool.sectionId);
                      else if (tool.action) onAction(tool.action);
                    }}
                    sx={{
                      minHeight: 42,
                      px: collapsed ? 0 : 2,
                      justifyContent: collapsed ? "center" : "flex-start",
                      borderTop: "1px solid rgba(165, 231, 255, 0.06)",
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: collapsed ? "unset" : 36,
                        color: isActive ? "primary.main" : "rgba(220, 245, 255, 0.62)",
                        justifyContent: "center",
                      }}
                    >
                      {icon}
                    </ListItemIcon>
                    {!collapsed && (
                      <ListItemText
                        primary={tool.label}
                        secondary={tool.badges[0]}
                        slotProps={{
                          primary: {
                            sx: {
                              fontSize: 13.2,
                              fontWeight: isActive ? 600 : 400,
                              color: isActive ? "#fff" : "rgba(220, 245, 255, 0.84)",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            },
                          },
                          secondary: {
                            sx: {
                              color: riskTone(tool.risk),
                              fontSize: 10,
                              lineHeight: 1.1,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            },
                          },
                        }}
                      />
                    )}
                  </ListItemButton>
                );

                return collapsed ? (
                  <Tooltip key={tool.id} title={tool.label} placement="right" arrow>
                    <span>{itemButton}</span>
                  </Tooltip>
                ) : itemButton;
              })}
            </Box>
          );
        })}
      </List>

      {partyMembers.length > 0 && (
        <>
          <Divider sx={{ borderColor: "rgba(165, 231, 255, 0.12)", mx: collapsed ? 1 : 1.5 }} />
          <Stack
            direction={collapsed ? "column" : "row"}
            sx={{
              p: collapsed ? 1 : 1.5,
              gap: 0.75,
              alignItems: "center",
              justifyContent: collapsed ? "center" : "flex-start",
              flexWrap: "wrap",
            }}
          >
            {partyMembers.slice(0, collapsed ? 3 : 6).map((member) => {
              const memberLabel = localizeCharacterVisualId(t, member.id, member.label);
              return (
                <Tooltip key={member.id} title={memberLabel} placement={collapsed ? "right" : "top"} arrow>
                  <Avatar
                    src={member.portrait}
                    alt={memberLabel}
                    sx={{
                      width: 28,
                      height: 28,
                      border: "1px solid rgba(171, 235, 255, 0.5)",
                      background: "linear-gradient(145deg, rgba(17, 60, 120, 0.88), rgba(1, 9, 24, 0.92))",
                      fontSize: 12,
                    }}
                  />
                </Tooltip>
              );
            })}
          </Stack>
        </>
      )}

      <Divider sx={{ borderColor: "rgba(165, 231, 255, 0.1)" }} />
      {!collapsed && <LanguageSwitcher />}
      <Divider sx={{ borderColor: "rgba(165, 231, 255, 0.1)" }} />
      <Box
        component="a"
        href="https://github.com/SheruShafiq"
        target="_blank"
        rel="noreferrer"
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "flex-start",
          gap: 1.25,
          px: collapsed ? 0 : 2,
          py: 1,
          color: "rgba(237, 249, 255, 0.44)",
          textDecoration: "none",
          transition: "color 150ms ease",
          "&:hover": { color: "rgba(237, 249, 255, 0.85)" },
        }}
      >
        <GitHubIcon sx={{ fontSize: 16, flexShrink: 0 }} />
        {!collapsed && (
          <Typography variant="caption" sx={{ fontSize: "0.7rem" }}>
            {t("navigation.builtBy")}
          </Typography>
        )}
      </Box>
    </Drawer>
  );
});

function MainWorkspace({ children }: { children: ReactNode }) {
  return (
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
      {children}
    </Box>
  );
}

function RightInspector({ activeTool, dirty, filename }: { activeTool?: ToolRegistryEntry; dirty: boolean; filename?: string }) {
  const inspector = activeTool?.inspector;
  const risk = inspector?.riskLevel ?? activeTool?.risk ?? "safe";

  return (
    <Box
      component="aside"
      sx={{
        width: INSPECTOR_WIDTH,
        flexShrink: 0,
        display: { xs: "none", xl: "block" },
        borderLeft: "1px solid rgba(165, 231, 255, 0.18)",
        background: "linear-gradient(180deg, rgba(1, 16, 42, 0.82), rgba(0, 6, 18, 0.76))",
        backdropFilter: "blur(16px)",
        overflowY: "auto",
        p: 2,
      }}
    >
      <Stack spacing={2}>
        <InspectorBlock title="Save Safety">
          <Stack spacing={0.75}>
            <Chip size="small" label={dirty ? "Unsaved changes" : "Clean working copy"} color={dirty ? "secondary" : "success"} variant="outlined" />
            <Chip size="small" label={`Risk: ${risk}`} color={riskColor(risk)} variant="outlined" />
            <Typography variant="caption" color="text.secondary" sx={{ wordBreak: "break-word" }}>
              {filename}
            </Typography>
          </Stack>
        </InspectorBlock>

        <InspectorBlock title="What Changes">
          {(inspector?.whatChanges ?? ["Mapped fields in the active tool"]).map((item) => (
            <InspectorLine key={item}>{item}</InspectorLine>
          ))}
        </InspectorBlock>

        <InspectorBlock title="Does Not Change">
          {(inspector?.doesNotChange ?? ["Unselected save data"]).map((item) => (
            <InspectorLine key={item}>{item}</InspectorLine>
          ))}
        </InspectorBlock>

        <InspectorBlock title="Backup Advice">
          <Typography variant="body2" sx={{ color: "rgba(220, 245, 255, 0.68)" }}>
            {inspector?.backupAdvice ?? "Create a backup before applying unfamiliar edits."}
          </Typography>
        </InspectorBlock>
      </Stack>
    </Box>
  );
}

function InspectorBlock({ children, title }: { children: ReactNode; title: string }) {
  return (
    <Box
      sx={{
        border: "1px solid rgba(165, 231, 255, 0.14)",
        background: "rgba(0, 8, 24, 0.34)",
        p: 1.5,
      }}
    >
      <Typography variant="overline" sx={{ color: "primary.main", fontSize: 10, display: "block", mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function InspectorLine({ children }: { children: ReactNode }) {
  return (
    <Typography variant="body2" sx={{ color: "rgba(220, 245, 255, 0.68)", mb: 0.75 }}>
      {children}
    </Typography>
  );
}

function getIcon(icon: string): ReactElement {
  const icons: Record<string, ReactElement> = {
    cards: <StyleIcon fontSize="small" />,
    challenges: <EmojiEventsIcon fontSize="small" />,
    characters: <GroupIcon fontSize="small" />,
    "command-center": <HomeRepairServiceIcon fontSize="small" />,
    dashboard: <DashboardIcon fontSize="small" />,
    diff: <CompareArrowsIcon fontSize="small" />,
    enemy: <PestControlIcon fontSize="small" />,
    equipment: <SecurityIcon fontSize="small" />,
    events: <EventIcon fontSize="small" />,
    general: <TuneIcon fontSize="small" />,
    import: <UploadFileIcon fontSize="small" />,
    inventory: <InventoryIcon fontSize="small" />,
    labs: <ScienceIcon fontSize="small" />,
    loadouts: <AutoAwesomeIcon fontSize="small" />,
    materia: <StarIcon fontSize="small" />,
    minigames: <SportsEsportsIcon fontSize="small" />,
    operations: <PublishedWithChangesIcon fontSize="small" />,
    party: <GroupIcon fontSize="small" />,
    reset: <RestartAltIcon fontSize="small" />,
    search: <SearchIcon fontSize="small" />,
    section: <ChevronRightIcon fontSize="small" />,
    transmuter: <TransformIcon fontSize="small" />,
    weapons: <BuildIcon fontSize="small" />,
    world: <TravelExploreIcon fontSize="small" />,
  };

  return icons[icon] ?? icons.section;
}

function riskTone(risk: ToolRisk): string {
  switch (risk) {
    case "guarded":
      return "rgba(255, 190, 100, 0.82)";
    case "experimental":
    case "developer":
      return "rgba(255, 180, 84, 0.74)";
    case "verified":
      return "rgba(135, 211, 124, 0.82)";
    default:
      return "rgba(220, 245, 255, 0.42)";
  }
}

function riskColor(risk: ToolRisk): "default" | "error" | "primary" | "secondary" | "success" | "warning" {
  switch (risk) {
    case "developer":
      return "default";
    case "experimental":
    case "guarded":
      return "warning";
    case "verified":
      return "success";
    default:
      return "primary";
  }
}
