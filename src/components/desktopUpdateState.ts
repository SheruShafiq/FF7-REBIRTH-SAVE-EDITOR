import type { DesktopUpdateEvent, DesktopUpdateInfo } from "../desktop/desktopBridge";

export interface DesktopUpdateState {
  error?: string;
  info?: DesktopUpdateInfo;
  installable: boolean;
  manual: boolean;
  open: boolean;
  progress: number;
  status: "idle" | DesktopUpdateEvent["type"];
}

export const initialUpdateState: DesktopUpdateState = {
  installable: false,
  manual: false,
  open: false,
  progress: 0,
  status: "idle",
};

/** True while a download is running or an update is ready to install; re-checks must not disturb either. */
export function isUpdateBusy(status: DesktopUpdateState["status"]): boolean {
  return status === "downloading" || status === "downloaded";
}

export function desktopUpdateReducer(state: DesktopUpdateState, event: DesktopUpdateEvent | { type: "dismiss" } | { type: "reopen" }): DesktopUpdateState {
  if (event.type === "dismiss") {
    // Return the same reference when already closed so a redundant dismiss
    // (e.g. notistack calling onClose on a programmatic close) can't churn state
    // identity and re-trigger the show/hide effect in a loop.
    return state.open ? { ...state, open: false } : state;
  }

  if (event.type === "reopen") {
    return state.status === "downloaded" ? { ...state, open: true } : state;
  }

  // A re-check (periodic or from the menu) must never reset a download in
  // progress or close the "ready to restart" dialog. Only an explicit
  // downloading/downloaded/error event may move the state off a busy status.
  if (isUpdateBusy(state.status)) {
    if (event.type === "checking" || event.type === "available" || event.type === "not-available") {
      return state;
    }

    // A late progress tick after the download finished must not demote it.
    if (state.status === "downloaded" && event.type === "downloading") {
      return state;
    }

    // Reported again (the download call and the updater both do): keep the user's "Later".
    if (state.status === "downloaded" && event.type === "downloaded" && !event.manual) {
      return event.info?.version ? { ...state, info: event.info } : state;
    }
  }

  if (event.type === "checking") {
    return {
      ...state,
      installable: false,
      manual: Boolean(event.manual),
      open: Boolean(event.manual),
      status: "checking",
    };
  }

  if (event.type === "not-available") {
    return {
      ...state,
      info: event.info,
      installable: false,
      manual: Boolean(event.manual),
      open: Boolean(event.manual),
      status: "not-available",
    };
  }

  if (event.type === "downloading") {
    return {
      ...state,
      installable: true,
      open: true,
      progress: event.progress?.percent ?? state.progress,
      status: "downloading",
    };
  }

  if (event.type === "error") {
    return {
      ...state,
      error: event.error || "Unable to check for updates.",
      installable: false,
      manual: Boolean(event.manual),
      open: Boolean(event.manual),
      status: "error",
    };
  }

  return {
    ...state,
    info: event.info ?? state.info,
    installable: event.installable ?? state.installable,
    manual: Boolean(event.manual),
    open: true,
    progress: event.type === "downloaded" ? 100 : state.progress,
    status: event.type,
  };
}
