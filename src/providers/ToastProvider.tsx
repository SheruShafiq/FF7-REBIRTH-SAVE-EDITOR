import { Alert, Snackbar } from "@mui/material";
import { useCallback, useMemo, useState, type ReactNode } from "react";

import { playSfx } from "../sfx";
import { ToastContext, type ToastApi, type ToastSeverity } from "./toastContext";

interface Toast {
  id: number;
  message: string;
  severity: ToastSeverity;
  duration: number;
}

let nextId = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Toast[]>([]);

  const push = useCallback((message: string, severity: ToastSeverity, duration: number) => {
    setQueue((q) => [...q.slice(-2), { id: nextId++, message, severity, duration }]);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => {
        playSfx("toast");
        push(message, "success", 3000);
      },
      error: (message) => {
        playSfx("cancel");
        push(message, "error", 5000);
      },
      info: (message) => {
        playSfx("toast_info");
        push(message, "info", 3000);
      },
      achievement: (message) => {
        playSfx("achievement");
        push(message, "success", 4500);
      },
    }),
    [push],
  );

  const current = queue[0] ?? null;

  function handleClose(): void {
    setQueue((q) => q.slice(1));
  }

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Snackbar
        open={!!current}
        autoHideDuration={current?.duration ?? 3000}
        onClose={handleClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        sx={{ mb: 1 }}
        key={current?.id}
      >
        <Alert
          onClose={handleClose}
          severity={current?.severity ?? "info"}
          variant="filled"
          sx={{ width: "100%", minWidth: 280 }}
        >
          {current?.message ?? ""}
        </Alert>
      </Snackbar>
    </ToastContext.Provider>
  );
}
