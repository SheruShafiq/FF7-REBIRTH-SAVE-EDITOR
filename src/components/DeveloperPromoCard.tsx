import GitHubIcon from "@mui/icons-material/GitHub";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { Box, Button, Chip, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

import { assetPath } from "../core/assets";

const githubUrl = "https://github.com/SheruShafiq";
const xUrl = "https://x.com/home";
const paypalQrUrl = assetPath("qrcode.png");

export function DeveloperPromoCard() {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: { xs: "column", sm: "row" },
        gap: 2,
        p: 2,
        borderRadius: 2,
        border: "1px solid rgba(165, 231, 255, 0.2)",
        background: "linear-gradient(145deg, rgba(0, 40, 100, 0.6), rgba(0, 12, 34, 0.7))",
        backdropFilter: "blur(12px)",
        width: "100%",
      }}
    >
      <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
        <Chip size="small" label={t("developerPromo.builtBy")} sx={{ alignSelf: "flex-start", fontSize: "0.65rem" }} />
        <Typography variant="h6" sx={{ fontSize: "0.95rem", lineHeight: 1.4 }}>
          {t("developerPromo.message")}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t("developerPromo.pitch")}
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            variant="outlined"
            component="a"
            href={githubUrl}
            target="_blank"
            rel="noreferrer"
            startIcon={<GitHubIcon />}
            endIcon={<OpenInNewIcon fontSize="small" />}
          >
            GitHub
          </Button>
          <Button
            size="small"
            variant="outlined"
            component="a"
            href={xUrl}
            target="_blank"
            rel="noreferrer"
            endIcon={<OpenInNewIcon fontSize="small" />}
            sx={{ color: "primary.main", borderColor: "primary.main" }}
          >
            X / Twitter
          </Button>
        </Stack>
      </Stack>
      <Box
        component="a"
        href={paypalQrUrl}
        target="_blank"
        rel="noreferrer"
        aria-label={t("developerPromo.paypalAria")}
        sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5, alignSelf: "center", flexShrink: 0 }}
      >
        <Box
          component="img"
          src={paypalQrUrl}
          alt={t("developerPromo.paypalAlt")}
          sx={{ width: 80, height: 80, borderRadius: 1, border: "1px solid rgba(165, 231, 255, 0.2)" }}
        />
        <Typography variant="caption" sx={{ color: "rgba(220, 245, 255, 0.5)", fontSize: "0.6rem" }}>
          {t("developerPromo.paypalLabel")}
        </Typography>
      </Box>
    </Box>
  );
}
