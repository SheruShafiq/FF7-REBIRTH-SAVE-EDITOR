import GitHubIcon from "@mui/icons-material/GitHub";
import KeyboardArrowLeftIcon from "@mui/icons-material/KeyboardArrowLeft";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { Box, Button, Chip, Stack, Typography } from "@mui/material";
import { useState } from "react";

import { assetPath } from "../core/assets";

interface DeveloperPromoCardProps {
  compact?: boolean;
}

const githubUrl = "https://github.com/SheruShafiq";
const xUrl = "https://x.com/home";
const paypalQrUrl = assetPath("qrcode.png");

export function DeveloperPromoCard({ compact = false }: DeveloperPromoCardProps) {
  const [open, setOpen] = useState(false);

  if (compact) {
    return (
      <Box className="developer-promo-dock">
        {open && <PromoCardSurface className="developer-promo developer-promo--drawer" />}
        <Box
          component="button"
          type="button"
          className="developer-promo-tab"
          aria-controls="developer-promo-drawer"
          aria-expanded={open}
          aria-label={open ? "Hide developer promo" : "Show developer promo"}
          onClick={() => setOpen((current) => !current)}
        >
          <Stack spacing={0.2} className="developer-promo-tab__copy">
            <span className="developer-promo-tab__eyebrow">Built by</span>
            <span className="developer-promo-tab__label">Sheru</span>
          </Stack>
          {open ? <KeyboardArrowRightIcon fontSize="small" /> : <KeyboardArrowLeftIcon fontSize="small" />}
        </Box>
      </Box>
    );
  }

  return <PromoCardSurface className="developer-promo developer-promo--hero" />;
}

function PromoCardSurface({ className }: { className: string }) {
  return (
    <Box id="developer-promo-drawer" className={className}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} className="developer-promo__inner">
        <Stack spacing={1.5} className="developer-promo__copy">
          <Chip size="small" label="Built by Sheru" className="developer-promo__badge" />
          <Typography variant="h6" className="developer-promo__headline">
            This editor is free :))) Feel free to buy me coffee if you feel like it tho!
          </Typography>
          <Typography variant="body2" className="developer-promo__subcopy">
            Want an app built like this one? Contact me on X or LinkedIn.
          </Typography>
          <Stack direction="row" spacing={1} className="developer-promo__actions">
            <Button
              size="medium"
              variant="outlined"
              component="a"
              href={githubUrl}
              target="_blank"
              rel="noreferrer"
              className="developer-promo__action"
              startIcon={<GitHubIcon />}
              endIcon={<OpenInNewIcon fontSize="small" />}
            >
              GitHub
            </Button>
            <Button
              size="medium"
              variant="outlined"
              component="a"
              href={xUrl}
              target="_blank"
              rel="noreferrer"
              className="developer-promo__action developer-promo__action--accent"
              endIcon={<OpenInNewIcon fontSize="small" />}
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
          className="developer-promo__qr-link"
          aria-label="Open PayPal QR code"
        >
          <Box component="img" src={paypalQrUrl} alt="PayPal QR code" className="developer-promo__qr" />
          <Typography variant="caption" className="developer-promo__qr-label">
            PayPal QR
          </Typography>
        </Box>
      </Stack>
    </Box>
  );
}