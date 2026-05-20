import type { DesktopUpdateEvent, DesktopUpdateInfo } from "../desktop/desktopBridge";

export interface DesktopUpdateState {
  error?: string;
  info?: DesktopUpdateInfo;
  manual: boolean;
  open: boolean;
  progress: number;
  status: "idle" | DesktopUpdateEvent["type"];
}

export const initialUpdateState: DesktopUpdateState = {
  manual: false,
  open: false,
  progress: 0,
  status: "idle",
};

export function desktopUpdateReducer(state: DesktopUpdateState, event: DesktopUpdateEvent | { type: "dismiss" }): DesktopUpdateState {
  if (event.type === "dismiss") {
    return {
      ...state,
      open: false,
    };
  }

  if (event.type === "checking") {
    return {
      ...state,
      manual: Boolean(event.manual),
      open: Boolean(event.manual),
      status: "checking",
    };
  }

  if (event.type === "not-available") {
    return {
      ...state,
      info: event.info,
      manual: Boolean(event.manual),
      open: Boolean(event.manual),
      status: "not-available",
    };
  }

  if (event.type === "downloading") {
    return {
      ...state,
      open: true,
      progress: event.progress?.percent ?? state.progress,
      status: "downloading",
    };
  }

  if (event.type === "error") {
    return {
      ...state,
      error: event.error || "Unable to check for updates.",
      manual: Boolean(event.manual),
      open: Boolean(event.manual),
      status: "error",
    };
  }

  return {
    ...state,
    info: event.info,
    manual: Boolean(event.manual),
    open: true,
    progress: event.type === "downloaded" ? 100 : state.progress,
    status: event.type,
  };
}
