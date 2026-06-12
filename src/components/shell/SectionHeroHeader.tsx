import type { ReactNode } from "react";
import { Box, Chip, Stack, Typography } from "@mui/material";

import type { ToolRisk } from "./toolRegistry";

interface SectionHeroHeaderProps {
  actions?: ReactNode;
  badges?: string[];
  children?: ReactNode;
  description: string;
  risk?: ToolRisk;
  summary?: ReactNode;
  title: string;
}

const riskColor: Record<ToolRisk, "default" | "error" | "primary" | "secondary" | "success" | "warning"> = {
  developer: "default",
  experimental: "warning",
  guarded: "warning",
  safe: "primary",
  verified: "success",
};

export function SectionHeroHeader({ actions, badges = [], children, description, risk = "safe", summary, title }: SectionHeroHeaderProps) {
  const allBadges = [...badges];
  if (!allBadges.some((badge) => badge.toLowerCase() === risk)) {
    allBadges.unshift(risk === "verified" ? "Verified" : risk[0].toUpperCase() + risk.slice(1));
  }

  return (
    <Box
      sx={{
        border: "1px solid rgba(165, 231, 255, 0.18)",
        background: "linear-gradient(140deg, rgba(3, 24, 58, 0.78), rgba(0, 8, 24, 0.72))",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04), 0 12px 28px rgba(0,0,0,0.24)",
        p: { xs: 1.5, md: 2 },
        position: "relative",
        overflow: "hidden",
        "&::before": {
          content: '""',
          position: "absolute",
          insetBlock: 0,
          left: 0,
          width: 3,
          background: risk === "guarded" || risk === "experimental"
            ? "linear-gradient(180deg, #ffb454, rgba(255,180,84,0.1))"
            : "linear-gradient(180deg, #82f4ff, rgba(130,244,255,0.1))",
        },
      }}
    >
      <Stack direction={{ xs: "column", lg: "row" }} spacing={1.5} sx={{ alignItems: { lg: "flex-start" } }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", flexWrap: "wrap", mb: 0.75 }}>
            <Typography variant="overline" sx={{ color: "rgba(220, 245, 255, 0.48)", fontSize: 10 }}>
              Tool
            </Typography>
            {allBadges.map((badge) => (
              <Chip
                key={badge}
                size="small"
                color={badge.toLowerCase() === "verified" ? "success" : riskColor[risk]}
                label={badge}
                variant="outlined"
                sx={{ height: 22 }}
              />
            ))}
          </Stack>
          <Typography variant="h5" sx={{ lineHeight: 1.05, mb: 0.75 }}>
            {title}
          </Typography>
          <Typography variant="body2" sx={{ color: "rgba(220, 245, 255, 0.68)", maxWidth: 760 }}>
            {description}
          </Typography>
          {summary && <Box sx={{ mt: 0.75 }}>{summary}</Box>}
        </Box>
        {actions && (
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1, justifyContent: { lg: "flex-end" } }}>
            {actions}
          </Stack>
        )}
      </Stack>
      {children}
    </Box>
  );
}
