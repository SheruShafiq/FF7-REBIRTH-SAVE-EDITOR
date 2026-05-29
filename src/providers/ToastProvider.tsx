import { Alert, Snackbar } from "@mui/material";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { playSfx } from "../sfx";

type ToastSeverity = "error" | "info" | "success";

interface Toast {
  id: number;
  message: string;
  severity: ToastSeverity;
  duration: number;
}

export interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  achievement: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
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
