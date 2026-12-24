/* eslint-disable react-refresh/only-export-components -- provider modules co-locate their hooks/helpers (fast-refresh DX only). */
/**
 * All notifications go through notistack with custom Rebirth-styled snackbar
 * content. The useToast() API is unchanged from the old provider so call
 * sites don't care about the backend; SFX per variant are preserved.
 */
import i18next from "i18next";
import { SnackbarProvider, SnackbarContent, closeSnackbar, enqueueSnackbar, type CustomContentProps, type SnackbarAction } from "notistack";
import { forwardRef, useMemo, type ReactNode } from "react";

import { playSfx } from "../sfx";
import { AlertTriangle, CircleCheck, Info, Sparkles, X, type LucideIcon } from "../components/ui/icons";
import { ToastContext, type ToastApi } from "./toastContext";

type RebirthVariant = "success" | "error" | "info" | "achievement";

const GLYPHS: Record<RebirthVariant, LucideIcon> = {
  success: CircleCheck,
  error: AlertTriangle,
  info: Info,
  achievement: Sparkles,
};

interface RebirthToastProps extends CustomContentProps {
  rebirthVariant?: RebirthVariant;
}

const RebirthToast = forwardRef<HTMLDivElement, RebirthToastProps>((props, ref) => {
  const variant = props.rebirthVariant ?? "info";
  const Glyph = GLYPHS[variant];
  const action: SnackbarAction = props.action;
  return (
    <SnackbarContent
      ref={ref}
      role={variant === "error" ? "alert" : "status"}
      aria-live={variant === "error" ? "assertive" : "polite"}
    >
      <div className={`rb-toast rb-toast--${variant}`}>
        <span className="rb-toast__glyph"><Glyph size={14} strokeWidth={2.4} aria-hidden /></span>
        <span className="rb-toast__msg">{props.message}</span>
        {props.persist && action == null && (
          <button type="button" className="rb-iconbtn rb-toast__close" data-nav="" aria-label={i18next.t("common.close")} onClick={() => closeSnackbar(props.id)}>
            <X size={15} strokeWidth={2.4} aria-hidden />
          </button>
        )}
        {action != null && (
          <span className="rb-toast__action">{typeof action === "function" ? action(props.id) : action}</span>
        )}
      </div>
    </SnackbarContent>
  );
});
RebirthToast.displayName = "RebirthToast";

declare module "notistack" {
  interface VariantOverrides {
    rebirth: { rebirthVariant?: RebirthVariant };
  }
}

/** No duration: the message stays until it is closed. */
function notify(message: string, variant: RebirthVariant, duration?: number): void {
  enqueueSnackbar(message, {
    variant: "rebirth",
    rebirthVariant: variant,
    autoHideDuration: duration ?? null,
    persist: duration === undefined,
    // The same problem again should not pile up.
    preventDuplicate: duration === undefined,
  });
}

/** Persistent toast with an action button — used by the PWA/desktop update flow. */
export function showUpdateToast(message: string, actionLabel: string, onAction: () => void): void {
  playSfx("achievement");
  enqueueSnackbar(message, {
    variant: "rebirth",
    rebirthVariant: "achievement",
    persist: true,
    action: (id) => (
      <button
        type="button"
        className="rb-btn rb-btn--primary rb-btn--sm"
        onClick={() => { closeSnackbar(id); onAction(); }}
      >
        {actionLabel}
      </button>
    ),
  });
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => { playSfx("toast"); notify(message, "success", 3000); },
      error: (message) => { playSfx("cancel"); notify(message, "error"); },
      info: (message) => { playSfx("toast_info"); notify(message, "info", 3000); },
      achievement: (message) => { playSfx("achievement"); notify(message, "achievement", 4500); },
    }),
    [],
  );

  return (
    <SnackbarProvider
      maxSnack={3}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      Components={{ rebirth: RebirthToast }}
      dense
    >
      <ToastContext.Provider value={api}>{children}</ToastContext.Provider>
    </SnackbarProvider>
  );
}
