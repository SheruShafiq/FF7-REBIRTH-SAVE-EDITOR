import DownloadIcon from "@mui/icons-material/Download";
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
import { useEffect, useReducer } from "react";

import { hasDesktopBridge } from "../adapters/fileAdapter";
import { desktopUpdateReducer, initialUpdateState, type DesktopUpdateState } from "./desktopUpdateState";

export function DesktopUpdatePrompt() {
  const [state, dispatch] = useReducer(desktopUpdateReducer, initialUpdateState);

  useEffect(() => {
    if (!hasDesktopBridge()) {
      return undefined;
    }

    const unsubscribe = window.ff7Desktop!.onUpdateEvent((event) => dispatch(event));
    void window.ff7Desktop!.checkForUpdates(false);

    return unsubscribe;
  }, []);

  if (!hasDesktopBridge()) {
    return null;
  }

  const message = getUpdateMessage(state);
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
              startIcon={<DownloadIcon />}
              onClick={() => void window.ff7Desktop!.downloadUpdate()}
            >
              Download
            </Button>
          ) : undefined}
          severity={state.status === "error" ? "error" : state.status === "available" ? "info" : "success"}
          variant="filled"
        >
          <Stack spacing={0.75}>
            <Typography variant="body2">{message}</Typography>
            {state.status === "downloading" && <LinearProgress color="inherit" value={state.progress} variant="determinate" />}
          </Stack>
        </Alert>
      </Snackbar>

      <Dialog open={showDialog} onClose={() => dispatch({ type: "dismiss" })}>
        <DialogTitle>Update Ready</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {state.info?.version ? `Version ${state.info.version} is ready to install.` : "A desktop update is ready to install."}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => dispatch({ type: "dismiss" })}>Later</Button>
          <Button startIcon={<RestartAltIcon />} variant="contained" onClick={() => void window.ff7Desktop!.installUpdate()}>
            Restart
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function getUpdateMessage(state: DesktopUpdateState): string {
  switch (state.status) {
    case "checking":
      return "Checking for desktop updates...";
    case "available":
      return state.info?.version ? `Desktop update ${state.info.version} is available.` : "A desktop update is available.";
    case "downloading":
      return `Downloading update ${Math.round(state.progress)}%`;
    case "downloaded":
      return "Desktop update downloaded.";
    case "error":
      return state.error || "Unable to check for updates.";
    case "not-available":
      return "No desktop updates are available.";
    default:
      return "";
  }
}
