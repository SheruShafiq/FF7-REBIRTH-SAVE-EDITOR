import DownloadIcon from "@mui/icons-material/Download";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";
import type { TFunction } from "i18next";
import { useEffect, useReducer } from "react";
import { useTranslation } from "react-i18next";

import { hasDesktopBridge } from "../adapters/fileAdapter";
import { desktopUpdateReducer, initialUpdateState, type DesktopUpdateState } from "./desktopUpdateState";

const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

export function DesktopUpdatePrompt() {
  const { t } = useTranslation();
  const [state, dispatch] = useReducer(desktopUpdateReducer, initialUpdateState);

  useEffect(() => {
    if (!hasDesktopBridge()) {
      return undefined;
    }

    const unsubscribe = window.ff7Desktop!.onUpdateEvent((event) => dispatch(event));
    void window.ff7Desktop!.checkForUpdates(false);
    const updateCheckInterval = window.setInterval(() => {
      void window.ff7Desktop!.checkForUpdates(false);
    }, UPDATE_CHECK_INTERVAL_MS);

    return () => {
      window.clearInterval(updateCheckInterval);
      unsubscribe();
    };
  }, []);

  if (!hasDesktopBridge()) {
    return null;
  }

  const message = getUpdateMessage(state, t);
  const showDialog = state.status === "downloaded";

  return (
    <>
      <Snackbar
        anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
        autoHideDuration={state.status === "available" || state.status === "downloading" ? null : 7000}
        onClose={() => dispatch({ type: "dismiss" })}
        open={state.open && !showDialog}
      >
        <Alert
          action={state.status === "available" ? (
            <Button
              color="inherit"
              size="small"
              startIcon={state.installable ? <DownloadIcon /> : <OpenInNewIcon />}
              onClick={() => void (state.installable ? window.ff7Desktop!.downloadUpdate() : window.ff7Desktop!.openUpdatePage())}
            >
              {state.installable ? t("common.download") : t("desktopUpdate.openReleases")}
            </Button>
          ) : undefined}
          severity={state.status === "error" ? "error" : state.status === "available" ? "info" : "success"}
          sx={{
            color: "#effbff",
            "& .MuiAlert-action": {
              color: "inherit",
            },
            "& .MuiAlert-icon": {
              color: "inherit",
            },
            "& .MuiButton-root": {
              color: "inherit",
            },
          }}
          variant="filled"
        >
          <Stack spacing={0.75}>
            <Typography variant="body2">{message}</Typography>
            {state.status === "downloading" && <LinearProgress color="inherit" value={state.progress} variant="determinate" />}
          </Stack>
        </Alert>
      </Snackbar>

      <Dialog open={showDialog} onClose={() => dispatch({ type: "dismiss" })}>
        <DialogTitle>{t("desktopUpdate.readyTitle")}</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {state.info?.version ? t("desktopUpdate.downloadedWithVersion", { version: state.info.version }) : t("desktopUpdate.downloadedWithoutVersion")}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => dispatch({ type: "dismiss" })}>{t("common.later")}</Button>
          <Button startIcon={<RestartAltIcon />} variant="contained" onClick={() => void window.ff7Desktop!.installUpdate()}>
            {t("common.restart")}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function getUpdateMessage(state: DesktopUpdateState, t: TFunction): string {
  switch (state.status) {
    case "checking":
      return t("desktopUpdate.checking");
    case "available":
      if (state.installable) {
        return state.info?.version ? t("desktopUpdate.availableVersion", { version: state.info.version }) : t("desktopUpdate.available");
      }

      return state.info?.version ? t("desktopUpdate.availableGithubVersion", { version: state.info.version }) : t("desktopUpdate.availableGithub");
    case "downloading":
      return t("desktopUpdate.downloading", { progress: Math.round(state.progress) });
    case "downloaded":
      return t("desktopUpdate.downloaded");
    case "error":
      return state.error || t("desktopUpdate.unknownError");
    case "not-available":
      return t("desktopUpdate.unavailable");
    default:
      return "";
  }
}
