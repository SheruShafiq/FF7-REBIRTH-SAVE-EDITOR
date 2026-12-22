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
import { useModalFocus } from "./useModalFocus";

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

  useModalFocus(dialogRef, {
    open,
    onClose,
    // Start on the first control in the body/footer; the header close button is a fallback.
    initialFocus: (dialog) => dialog.querySelector<HTMLElement>(".rb-dialog__body [data-nav], .rb-dialog__actions [data-nav]")
      ?? dialog.querySelector<HTMLElement>("[data-nav]"),
  });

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
