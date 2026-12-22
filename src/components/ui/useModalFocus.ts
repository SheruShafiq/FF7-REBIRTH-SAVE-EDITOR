/**
 * Keyboard, controller and screen reader behaviour shared by everything that
 * opens on top of the page: it takes the focus, keeps Tab inside, closes on
 * Back, and gives the focus back to where it was.
 */
import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.tabIndex < 0 || el.getAttribute("aria-disabled") === "true") return false;
    if (el.closest("[hidden],[inert]")) return false;
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}

interface ModalFocusOptions {
  open: boolean;
  onClose: () => void;
  /** Picks the first control to focus; the layer itself is the fallback. */
  initialFocus: (layer: HTMLElement) => HTMLElement | null | undefined;
}

export function useModalFocus(ref: RefObject<HTMLElement | null>, { open, onClose, initialFocus }: ModalFocusOptions): void {
  // Callers pass inline functions; the effect must only run when the layer opens or closes.
  const latest = useRef({ onClose, initialFocus });
  useEffect(() => {
    latest.current = { onClose, initialFocus };
  });

  useEffect(() => {
    if (!open) return undefined;
    const layer = ref.current;
    if (!layer) return undefined;

    const previous = document.activeElement as HTMLElement | null;
    (latest.current.initialFocus(layer) ?? layer).focus();

    const onBack = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      latest.current.onClose();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
      const items = focusableWithin(layer);
      if (!items.length) {
        event.preventDefault();
        layer.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !layer.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && (active === first || active === layer)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    layer.addEventListener("game-back", onBack);
    layer.addEventListener("keydown", onKeyDown);
    return () => {
      layer.removeEventListener("game-back", onBack);
      layer.removeEventListener("keydown", onKeyDown);
      // Something else may have taken the focus on purpose (the next dialog, a new page).
      const active = document.activeElement;
      const focusIsLoose = !active || active === document.body || layer.contains(active) || !active.isConnected;
      if (focusIsLoose && previous?.isConnected) previous.focus?.({ preventScroll: true });
    };
  }, [open, ref]);
}
