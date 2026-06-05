import CloseIcon from "@mui/icons-material/Close";
import InventoryIcon from "@mui/icons-material/Inventory";
import { Box, Drawer, Fab, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { BulkInventoryPanel } from "../BulkInventoryPanel";
import type { BulkAddCategory } from "../../core/model";
import type { RebirthSaveEditor } from "../../domain/rebirth/RebirthSaveEditor";
import { playSfx } from "../../sfx";

interface BulkInventoryFabProps {
  editor: RebirthSaveEditor;
  preferredCategory?: BulkAddCategory;
  onBulkAdd: () => void;
}

export function BulkInventoryFab({ editor, preferredCategory, onBulkAdd }: BulkInventoryFabProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  function handleOpen(): void {
    playSfx("modal_open");
    setOpen(true);
  }

  function handleClose(): void {
    playSfx("modal_close");
    setOpen(false);
  }

  return (
    <>
      <Tooltip title={t("bulkInventory.tools")} placement="left">
        <Fab
          color="primary"
          size="medium"
          onClick={handleOpen}
          sx={{
            position: "fixed",
            bottom: 28,
            right: 28,
            zIndex: 10,
            background: "linear-gradient(135deg, #82f4ff, #63bfff)",
            color: "#001827",
            boxShadow: "0 0 24px rgba(130, 244, 255, 0.4), 0 4px 12px rgba(0, 0, 0, 0.4)",
            "&:hover": {
              background: "linear-gradient(135deg, #bdfcff, #82f4ff)",
              boxShadow: "0 0 36px rgba(130, 244, 255, 0.6), 0 4px 16px rgba(0, 0, 0, 0.4)",
            },
          }}
          aria-label={t("bulkInventory.open")}
        >
          <InventoryIcon />
        </Fab>
      </Tooltip>

      <Drawer
        anchor="right"
        open={open}
        onClose={handleClose}
        slotProps={{
          paper: {
            sx: {
              width: { xs: "100%", sm: 580 },
              background:
                "linear-gradient(160deg, rgba(0, 60, 140, 0.98), rgba(0, 20, 56, 0.98))",
              backdropFilter: "blur(24px)",
              borderLeft: "1px solid rgba(165, 231, 255, 0.32)",
            },
          },
        }}
      >
        <Stack sx={{ height: "100%", overflow: "hidden" }}>
          <Stack
            direction="row"
            sx={{
              px: 2.5,
              pt: 2.5,
              pb: 1.5,
              alignItems: "center",
              borderBottom: "1px solid rgba(165, 231, 255, 0.14)",
              gap: 1.5,
            }}
          >
            <InventoryIcon color="primary" fontSize="small" />
            <Typography variant="h6" sx={{ flex: 1, fontSize: 16, fontWeight: 600 }}>
              {t("bulkInventory.title")}
            </Typography>
            <IconButton size="small" onClick={handleClose} aria-label={t("bulkInventory.close")}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
          <Box sx={{ flex: 1, overflowY: "auto", p: 2.5 }}>
            <BulkInventoryPanel editor={editor} preferredCategory={preferredCategory} onBulkAdd={onBulkAdd} />
          </Box>
        </Stack>
      </Drawer>
    </>
  );
}
