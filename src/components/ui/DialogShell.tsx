/**
 * Modal dialog: dark solid panel, left-aligned title (+ optional description)
 * with an icon close button on the right, scrolling body and a footer action
 * row. Owns its nav scope so arrow/gamepad navigation is trapped inside, and
 * closes on Esc / pad-B via the game-back event.
 */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { playSfx } from "../../sfx";
import "../dialogs.css";
import { X } from "./icons";
import { IconButton } from "./primitives";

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
    if (el.getAttribute("aria-disabled") === "true") return false;
    if (el.closest("[hidden],[inert]")) return false;
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}

interface DialogShellProps {
  open: boolean;
  title: ReactNode;
  /** Optional one-line explanation shown under the title. */
  description?: ReactNode;
  width?: number;
  children: ReactNode;
  actions?: ReactNode;
  /** Set false when the caller already plays its own open sfx. */
  sfx?: boolean;
  onClose: () => void;
}

export function DialogShell({ open, title, description, width, children, actions, sfx = true, onClose }: DialogShellProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  const playedOpen = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  // Callers usually pass an inline onClose; keep the latest in a ref so the focus
  // effect below only runs on open/close and never steals focus on re-render.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (open && !playedOpen.current) {
      playedOpen.current = true;
      if (sfx) playSfx("modal_open");
    }
    if (!open && playedOpen.current) {
      playedOpen.current = false;
      if (sfx) playSfx("modal_close");
    }
  }, [open, sfx]);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previous = document.activeElement as HTMLElement | null;
    // Start on the first control in the body/footer; the header close button is a fallback.
    (dialog.querySelector<HTMLElement>(".rb-dialog__body [data-nav], .rb-dialog__actions [data-nav]")
      ?? dialog.querySelector<HTMLElement>("[data-nav]")
      ?? dialog).focus();

    const onBack = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
    };

    // Focus trap: keep Tab / Shift+Tab cycling inside the dialog.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
      const items = focusableWithin(dialog);
      if (!items.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !dialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && (active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    dialog.addEventListener("game-back", onBack);
    dialog.addEventListener("keydown", onKeyDown);
    return () => {
      dialog.removeEventListener("game-back", onBack);
      dialog.removeEventListener("keydown", onKeyDown);
      if (previous?.isConnected) previous.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="rb-dialog-overlay" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div
        ref={dialogRef}
        className="rb-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        data-nav-scope=""
        style={width ? ({ "--rb-dialog-w": `${width}px` } as React.CSSProperties) : undefined}
      >
        <div className="rb-dialog__head">
          <div className="rb-dialog__titles">
            <h2 id={titleId} className="rb-dialog__title">{title}</h2>
            {description && <p id={descriptionId} className="rb-dialog__desc">{description}</p>}
          </div>
          <IconButton icon={X} label={t("common.close", "Close")} sfx={null} className="rb-dialog__close" onClick={onClose} />
        </div>
        <div className="rb-dialog__body">{children}</div>
        {actions && <div className="rb-dialog__actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}
