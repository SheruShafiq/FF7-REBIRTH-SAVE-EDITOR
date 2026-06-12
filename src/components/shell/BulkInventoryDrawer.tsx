import CloseIcon from "@mui/icons-material/Close";
import InventoryIcon from "@mui/icons-material/Inventory";
import { Box, Drawer, IconButton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

import type { BulkAddCategory } from "../../core/model";
import type { RebirthSaveEditor } from "../../domain/rebirth/RebirthSaveEditor";
import { playSfx } from "../../sfx";
import { BulkInventoryPanel } from "../BulkInventoryPanel";

interface BulkInventoryDrawerProps {
  editor: RebirthSaveEditor;
  onBulkAdd: () => void;
  onClose: () => void;
  open: boolean;
  preferredCategory?: BulkAddCategory;
}

export function BulkInventoryDrawer({ editor, onBulkAdd, onClose, open, preferredCategory }: BulkInventoryDrawerProps) {
  const { t } = useTranslation();

  function handleClose(): void {
    playSfx("modal_close");
    onClose();
  }

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={handleClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: "100%", sm: 620 },
            background: "linear-gradient(160deg, rgba(0, 60, 140, 0.98), rgba(0, 20, 56, 0.98))",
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
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h6" sx={{ fontSize: 16, fontWeight: 600 }}>
              {t("bulkInventory.title")}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Verified inventory writers with guarded categories clearly labeled.
            </Typography>
          </Box>
          <IconButton size="small" onClick={handleClose} aria-label={t("bulkInventory.close")}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Box sx={{ flex: 1, overflowY: "auto", p: 2.5 }}>
          <BulkInventoryPanel editor={editor} preferredCategory={preferredCategory} onBulkAdd={onBulkAdd} />
        </Box>
      </Stack>
    </Drawer>
  );
}
