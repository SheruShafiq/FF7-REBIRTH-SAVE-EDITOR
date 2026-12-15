/**
 * Desktop auto-update flow, surfaced entirely through notistack (live
 * progress included) with a DialogShell restart confirmation once the
 * update has downloaded.
 */
import { closeSnackbar, enqueueSnackbar } from "notistack";
import type { TFunction } from "i18next";
import { forwardRef, useEffect, useReducer, useRef, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";

import { hasDesktopBridge } from "../adapters/fileAdapter";
import { track } from "../analytics";
import { playSfx } from "../sfx";
import { desktopUpdateReducer, initialUpdateState, isUpdateBusy, type DesktopUpdateState } from "./desktopUpdateState";
import "./dialogs.css";
import { DialogShell, GameButton, Icons, ProgressBar } from "./ui";

const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const SNACKBAR_KEY = "desktop-update";
// Progress is announced to screen readers in coarse steps; the visible percentage still ticks live.
const PROGRESS_ANNOUNCE_STEP = 25;

// Tiny external store so the persistent snackbar content re-renders live
// (download progress) without re-enqueueing.
let storeState: DesktopUpdateState = initialUpdateState;
const listeners = new Set<() => void>();

function publish(state: DesktopUpdateState): void {
  storeState = state;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// notistack forks a ref onto whatever a snackbar renders (its Slide transition
// reads nodeRef.current and throws "Custom snackbar is not refForwarding" if it
// is null), so custom `content` must forward its ref to a real DOM node.
export const UpdateToastContent = forwardRef<HTMLDivElement>((_props, ref) => {
  const { t } = useTranslation();
  const state = useSyncExternalStore(subscribe, () => storeState);
  const message = getUpdateMessage(state, t);
  const downloading = state.status === "downloading";

  return (
    <div ref={ref} className="rb-toast rb-toast--achievement" role="status" aria-live="polite">
      <span className="rb-toast__glyph"><Icons.Download size={14} strokeWidth={2.4} aria-hidden /></span>
      <span className="rb-toast__msg">
        <span aria-hidden={downloading || undefined}>{message}</span>
        {downloading && (
          <span className="rb-sr-only">
            {t("desktopUpdate.downloading", {
              progress: Math.floor(state.progress / PROGRESS_ANNOUNCE_STEP) * PROGRESS_ANNOUNCE_STEP,
            })}
          </span>
        )}
        {downloading && (
          <span className="rb-toast__msg-progress">
            <ProgressBar value={state.progress} max={100} gold />
          </span>
        )}
      </span>
      {state.status === "available" && (
        <span className="rb-toast__action">
          <GameButton
            size="sm"
            variant="primary"
            icon={state.installable ? Icons.Download : Icons.ExternalLink}
            onClick={() => {
              // Shared event names; on the desktop build these go nowhere (no analytics adapter).
              track("update_prompt", { action: state.installable ? "download" : "open_releases" });
              void (state.installable ? window.ff7Desktop!.downloadUpdate() : window.ff7Desktop!.openUpdatePage());
            }}
          >
            {state.installable ? t("common.download") : t("desktopUpdate.openReleases")}
          </GameButton>
        </span>
      )}
    </div>
  );
});
UpdateToastContent.displayName = "UpdateToastContent";

export function DesktopUpdatePrompt() {
  const { t } = useTranslation();
  const [state, dispatch] = useReducer(desktopUpdateReducer, initialUpdateState);
  const statusRef = useRef(state.status);

  useEffect(() => {
    statusRef.current = state.status;
  }, [state.status]);

  useEffect(() => {
    if (!hasDesktopBridge()) return undefined;

    const unsubscribe = window.ff7Desktop!.onUpdateEvent((event) => dispatch(event));
    void window.ff7Desktop!.checkForUpdates(false);
    const updateCheckInterval = window.setInterval(() => {
      // Don't re-check while a download is running or an update is waiting to be installed.
      if (isUpdateBusy(statusRef.current)) return;
      void window.ff7Desktop!.checkForUpdates(false);
    }, UPDATE_CHECK_INTERVAL_MS);

    return () => {
      window.clearInterval(updateCheckInterval);
      unsubscribe();
    };
  }, []);

  const showDialog = state.status === "downloaded";
  const showToast = state.open && !showDialog;
  const persistToast = state.status === "available" || state.status === "downloading";

  // Push the latest state to the external store so the persistent snackbar
  // re-renders live (download progress) WITHOUT re-enqueueing it.
  useEffect(() => {
    publish(state);
  }, [state]);

  // Show/hide the snackbar only when its visibility or persistence actually
  // changes. Download progress updates `state` many times a second but never
  // flips these, so the snackbar is not re-enqueued per tick — re-enqueueing on
  // every tick previously fed an infinite update loop (React error #185).
  useEffect(() => {
    if (showToast) {
      enqueueSnackbar("", {
        key: SNACKBAR_KEY,
        persist: persistToast,
        autoHideDuration: 7000,
        preventDuplicate: true,
        content: () => <UpdateToastContent />,
        onClose: () => dispatch({ type: "dismiss" }),
      });
    } else {
      closeSnackbar(SNACKBAR_KEY);
    }
  }, [showToast, persistToast]);

  // Chime once when an update first becomes available.
  useEffect(() => {
    if (state.status === "available") {
      playSfx("achievement");
      track("update_prompt", { action: "shown" });
    }
  }, [state.status]);

  if (!hasDesktopBridge()) return null;

  return (
    <DialogShell
      open={showDialog}
      title={t("desktopUpdate.readyTitle")}
      onClose={() => dispatch({ type: "dismiss" })}
      actions={(
        <>
          <GameButton sfx="cancel" onClick={() => dispatch({ type: "dismiss" })}>{t("common.later")}</GameButton>
          <GameButton variant="primary" icon={Icons.RotateCcw} onClick={() => { track("update_prompt", { action: "restart" }); void window.ff7Desktop!.installUpdate(); }}>
            {t("common.restart")}
          </GameButton>
        </>
      )}
    >
      <p className="rb-note">
        {state.info?.version
          ? t("desktopUpdate.downloadedWithVersion", { version: state.info.version })
          : t("desktopUpdate.downloadedWithoutVersion")}
      </p>
    </DialogShell>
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
