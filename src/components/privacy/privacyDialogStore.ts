/**
 * Open state of the "Privacy & analytics" dialog. A tiny module store (same
 * pattern as the sfx preference) so the banner, the load screen and the top
 * bar can all open the one dialog without another context provider.
 */
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let open = false;

function setOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function openPrivacyDialog(): void {
  setOpen(true);
}

export function closePrivacyDialog(): void {
  setOpen(false);
}

export function usePrivacyDialogOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open);
}
