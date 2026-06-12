import { type ButtonHTMLAttributes, type ReactNode } from "react";

import { useDescriptionHandlers } from "../../input/description";
import { playSfx } from "../../sfx";

/* --- PillHeader ----------------------------------------------------------- */
export function PillHeader({ children, center, icon }: { children: ReactNode; center?: boolean; icon?: ReactNode }) {
  return (
    <div className={`rb-pill${center ? " rb-pill--center" : ""}`}>
      {icon}
      <span>{children}</span>
    </div>
  );
}

/* --- SubHeader (gold) ------------------------------------------------------ */
export function SubHeader({ children }: { children: ReactNode }) {
  return <div className="rb-subhead">{children}</div>;
}

/* --- GameButton ------------------------------------------------------------ */
export interface GameButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "primary" | "warn" | "danger" | "ghost";
  size?: "md" | "sm";
  description?: string;
  sfx?: Parameters<typeof playSfx>[0] | null;
}

export function GameButton({ variant = "default", size = "md", description, sfx = "select", className, onClick, children, ...rest }: GameButtonProps) {
  const descHandlers = useDescriptionHandlers(description);
  const classes = [
    "rb-btn",
    variant !== "default" ? `rb-btn--${variant}` : "",
    size === "sm" ? "rb-btn--sm" : "",
    className ?? "",
  ].filter(Boolean).join(" ");

  return (
    <button
      type="button"
      data-nav=""
      className={classes}
      onClick={(event) => {
        if (sfx) playSfx(sfx);
        onClick?.(event);
      }}
      {...descHandlers}
      {...rest}
    >
      {children}
    </button>
  );
}

/* --- LinkChip / Chip --------------------------------------------------------- */
export function Chip({ children, tone }: { children: ReactNode; tone?: "gold" | "cyan" | "warn" | "red" | "green" }) {
  return <span className={`rb-chip${tone ? ` rb-chip--${tone}` : ""}`}>{children}</span>;
}

/* --- ProgressBar -------------------------------------------------------------- */
export function ProgressBar({ value, max, gold }: { value: number; max: number; gold?: boolean }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="rb-progress" role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <div className={`rb-progress__fill${gold ? " rb-progress__fill--gold" : ""}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/* --- Skeleton -------------------------------------------------------------------- */
export function RowsSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="rb-rows" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div className="rb-skeleton" key={i} style={{ opacity: 1 - i * 0.09 }} />
      ))}
    </div>
  );
}
