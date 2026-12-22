/** Web version: Save writes a download, so the player has to put the file back. This opens the steps. */
import { useSyncExternalStore } from "react";

const HIDDEN_KEY = "ff7r-put-back-help-hidden";
let open = false;
let shown = false;
const listeners = new Set<() => void>();

function setOpen(next: boolean): void {
  open = next;
  listeners.forEach((listener) => listener());
}

function isHiddenForGood(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

/** Shows the steps after the first download of a visit, unless the player turned them off. */
export function offerPutBackHelp(): void {
  if (shown || isHiddenForGood()) return;
  shown = true;
  setOpen(true);
}

export function closePutBackHelp(forGood: boolean): void {
  if (forGood) {
    try {
      window.localStorage.setItem(HIDDEN_KEY, "1");
    } catch {
      // Storage is blocked: the steps are shown again on the next visit.
    }
  }
  setOpen(false);
}

export function usePutBackHelpOpen(): boolean {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => open);
}
