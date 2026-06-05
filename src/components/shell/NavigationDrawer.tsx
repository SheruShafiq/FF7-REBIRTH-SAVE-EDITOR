import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import BuildIcon from "@mui/icons-material/Build";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import DashboardIcon from "@mui/icons-material/Dashboard";
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents";
import EventIcon from "@mui/icons-material/Event";
import GitHubIcon from "@mui/icons-material/GitHub";
import GroupIcon from "@mui/icons-material/Group";
import InventoryIcon from "@mui/icons-material/Inventory";
import PestControlIcon from "@mui/icons-material/PestControl";
import ScienceIcon from "@mui/icons-material/Science";
import SecurityIcon from "@mui/icons-material/Security";
import SportsEsportsIcon from "@mui/icons-material/SportsEsports";
import StarIcon from "@mui/icons-material/Star";
import StyleIcon from "@mui/icons-material/Style";
import TransformIcon from "@mui/icons-material/Transform";
import TravelExploreIcon from "@mui/icons-material/TravelExplore";
import TuneIcon from "@mui/icons-material/Tune";
import {
  Avatar,
  Box,
  Divider,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { memo, type ReactElement } from "react";
import { useTranslation } from "react-i18next";

import type { FeatureSection } from "../../core/model";
import type { CharacterVisual } from "../../domain/rebirth/visualAssets";
import { localizeCharacterVisualId, localizeSectionLabel } from "../../i18nUtils";
import { playSfx } from "../../sfx";
import { LanguageSwitcher } from "../LanguageSwitcher";

export const DRAWER_WIDTH = 220;
export const DRAWER_COLLAPSED_WIDTH = 64;

const SECTION_ICONS: Record<string, ReactElement> = {
  "completion-dashboard": <DashboardIcon fontSize="small" />,
  general: <TuneIcon fontSize="small" />,
  "materia-loadouts": <AutoAwesomeIcon fontSize="small" />,
  "active-party": <GroupIcon fontSize="small" />,
  party: <GroupIcon fontSize="small" />,
  characters: <GroupIcon fontSize="small" />,
  inventory: <InventoryIcon fontSize="small" />,
  materia: <StarIcon fontSize="small" />,
  weapons: <BuildIcon fontSize="small" />,
  equipment: <SecurityIcon fontSize="small" />,
  challenges: <EmojiEventsIcon fontSize="small" />,
  "enemy-intel": <PestControlIcon fontSize="small" />,
  "world-intel": <TravelExploreIcon fontSize="small" />,
  "mini-games": <SportsEsportsIcon fontSize="small" />,
  events: <EventIcon fontSize="small" />,
  "queens-blood": <StyleIcon fontSize="small" />,
  "item-transmuter": <TransformIcon fontSize="small" />,
  "experimental-progress": <ScienceIcon fontSize="small" />,
};

function getIcon(sectionId: string): ReactElement {
  return SECTION_ICONS[sectionId] ?? <ChevronRightIcon fontSize="small" />;
}

interface NavigationDrawerProps {
  collapsed: boolean;
  sections: FeatureSection[];
  activeSectionId: string;
  partyMembers: CharacterVisual[];
  onNavigate: (id: string) => void;
}

export const NavigationDrawer = memo(function NavigationDrawer({
  collapsed,
  sections,
  activeSectionId,
  partyMembers,
  onNavigate,
}: NavigationDrawerProps) {
  const { t } = useTranslation();
  const width = collapsed ? DRAWER_COLLAPSED_WIDTH : DRAWER_WIDTH;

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
            "linear-gradient(102deg, rgba(0, 76, 163, 0.82), rgba(0, 25, 72, 0.54) 56%, rgba(0, 0, 0, 0.32)), linear-gradient(90deg, rgba(91, 208, 255, 0.14), transparent 34%)",
          backdropFilter: "blur(18px)",
          borderRight: "1px solid rgba(165, 231, 255, 0.32)",
          boxSizing: "border-box",
        },
      }}
    >
      {/* Navigation section label */}
      {!collapsed && (
        <Typography
          variant="overline"
          sx={{
            px: 2,
            pt: 1.5,
            pb: 0.5,
            color: "rgba(233, 249, 255, 0.52)",
            fontSize: "0.6rem",
            letterSpacing: "0.12em",
            display: "block",
          }}
        >
          {t("navigation.navigationMenu")}
        </Typography>
      )}
      {collapsed && <Box sx={{ pt: 1 }} />}

      {/* Navigation list */}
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
        {sections.map((section) => {
          const icon = getIcon(section.id);
          const isActive = section.id === activeSectionId;
          const sectionLabel = localizeSectionLabel(t, section.id, section.label);

          const itemButton = (
            <ListItemButton
              key={section.id}
              selected={isActive}
              onClick={() => {
                playSfx("nav");
                onNavigate(section.id);
              }}
              sx={{
                minHeight: 48,
                px: collapsed ? 0 : 2,
                justifyContent: collapsed ? "center" : "flex-start",
                borderTop: "1px solid rgba(165, 231, 255, 0.08)",
                "&:first-of-type": { borderTop: "none" },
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
                  primary={sectionLabel}
                  slotProps={{
                    primary: {
                      sx: {
                        fontSize: 13.5,
                        fontWeight: isActive ? 600 : 400,
                        color: isActive ? "#fff" : "rgba(220, 245, 255, 0.82)",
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
            <Tooltip key={section.id} title={sectionLabel} placement="right" arrow>
              <span>{itemButton}</span>
            </Tooltip>
          ) : (
            itemButton
          );
        })}
      </List>

      {/* Party portraits */}
      {partyMembers.length > 0 && (
        <>
          <Divider sx={{ borderColor: "rgba(165, 231, 255, 0.12)", mx: collapsed ? 1 : 1.5 }} />
          <Stack
            direction={collapsed ? "column" : "row"}
            sx={{
              p: collapsed ? 1 : 1.5,
              gap: collapsed ? 0.75 : 0.75,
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

      {/* Developer credit */}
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
          <Typography variant="caption" sx={{ fontSize: "0.7rem", letterSpacing: "0.04em" }}>
            {t("navigation.builtBy")}
          </Typography>
        )}
      </Box>
    </Drawer>
  );
});
