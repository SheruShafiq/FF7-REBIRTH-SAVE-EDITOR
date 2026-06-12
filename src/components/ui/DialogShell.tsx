/**
 * Modal dialog with the in-game popup look: dark panel, centered black pill
 * title with wing lines. Owns its nav scope so arrow/gamepad navigation is
 * trapped inside, and closes on Esc / pad-B via the game-back event.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { playSfx } from "../../sfx";

interface DialogShellProps {
  open: boolean;
  title: ReactNode;
  width?: number;
  children: ReactNode;
  actions?: ReactNode;
  /** Set false when the caller already plays its own open sfx. */
  sfx?: boolean;
  onClose: () => void;
}

export function DialogShell({ open, title, width, children, actions, sfx = true, onClose }: DialogShellProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const playedOpen = useRef(false);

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
    dialog.querySelector<HTMLElement>("[data-nav]")?.focus();

    const onBack = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    dialog.addEventListener("game-back", onBack);
    return () => {
      dialog.removeEventListener("game-back", onBack);
      previous?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="rb-dialog-overlay" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div
        ref={dialogRef}
        className="rb-dialog"
        role="dialog"
        aria-modal="true"
        data-nav-scope=""
        style={width ? ({ "--rb-dialog-w": `${width}px` } as React.CSSProperties) : undefined}
      >
        <div className="rb-dialog__head">
          <div className="rb-pill rb-pill--center">{title}</div>
        </div>
        <div className="rb-dialog__body">{children}</div>
        {actions && <div className="rb-dialog__actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}
