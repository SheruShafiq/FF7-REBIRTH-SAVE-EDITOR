import { type ButtonHTMLAttributes, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

import { RouteGlyph } from "../../app/routeIcons";

import { useDescriptionHandlers } from "../../input/description";
import { playSfx } from "../../sfx";
import { ICON_SIZE, type LucideIcon } from "./icons";

/* --- PageHeader ------------------------------------------------------------
 * Every page starts with this: title, optional status badges, one-line
 * description, optional meta text (counts) and right-aligned actions.
 * ------------------------------------------------------------------------- */
interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Small status badges shown next to the title. */
  badges?: ReactNode;
  /** Secondary info, e.g. "23 fields · 40 flags". */
  meta?: ReactNode;
  actions?: ReactNode;
  /** Defaults to the current route's icon; pass false to hide it. */
  icon?: false;
}

export function PageHeader({ title, description, badges, meta, actions, icon }: PageHeaderProps) {
  const { pathname } = useLocation();
  return (
    <header className="rb-page-header">
      <div className="rb-page-header__main">
        <div className="rb-page-header__titlerow">
          {icon !== false && (
            <span className="rb-page-header__icon" aria-hidden>
              <RouteGlyph path={pathname} size={20} strokeWidth={2} />
            </span>
          )}
          <h1 className="rb-page-header__title">{title}</h1>
          {badges && <div className="rb-page-header__badges">{badges}</div>}
        </div>
        {description && <p className="rb-page-header__desc">{description}</p>}
        {meta && <div className="rb-page-header__meta">{meta}</div>}
      </div>
      {actions && <div className="rb-page-header__actions">{actions}</div>}
    </header>
  );
}

/* --- Panel -----------------------------------------------------------------
 * The one card surface. Title + optional actions in a header row, body below.
 * `tone` adds a colored top edge for featured / warning / labs content.
 * ------------------------------------------------------------------------- */
interface PanelProps {
  title?: ReactNode;
  /** Small text or badge right after the title (counts, status). */
  aside?: ReactNode;
  actions?: ReactNode;
  tone?: "default" | "featured" | "warning" | "danger" | "labs";
  /** Remove body padding (for edge-to-edge lists). */
  flush?: boolean;
  className?: string;
  children?: ReactNode;
}

export function Panel({ title, aside, actions, tone = "default", flush, className, children }: PanelProps) {
  const classes = ["rb-panel", tone !== "default" ? `rb-panel--${tone}` : "", flush ? "rb-panel--flush" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  return (
    <section className={classes}>
      {(title || actions || aside) && (
        <div className="rb-panel__head">
          {title && <h2 className="rb-panel__title">{title}</h2>}
          {aside && <div className="rb-panel__aside">{aside}</div>}
          {actions && <div className="rb-panel__actions">{actions}</div>}
        </div>
      )}
      {children !== undefined && <div className="rb-panel__body">{children}</div>}
    </section>
  );
}

/* --- SectionTitle (small gold caps heading between groups of rows) --------- */
export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="rb-section-title">
      <span>{children}</span>
      {aside && <span className="rb-section-title__aside">{aside}</span>}
    </div>
  );
}

/** @deprecated use SectionTitle */
export function SubHeader({ children }: { children: ReactNode }) {
  return <SectionTitle>{children}</SectionTitle>;
}

/** @deprecated use PageHeader (pages) or a Panel title (cards). */
export function PillHeader({ children, center, icon }: { children: ReactNode; center?: boolean; icon?: ReactNode }) {
  return (
    <div className={`rb-pill${center ? " rb-pill--center" : ""}`}>
      {icon}
      <span>{children}</span>
    </div>
  );
}

/* --- Badge ------------------------------------------------------------------ */
export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger" | "gold" | "labs";

const LEGACY_TONES: Record<string, BadgeTone> = { cyan: "info", green: "success", warn: "warning", red: "danger", gold: "gold" };

export function Badge({ children, tone = "neutral", icon: Icon }: { children: ReactNode; tone?: BadgeTone; icon?: LucideIcon }) {
  return (
    <span className={`rb-badge rb-badge--${tone}`}>
      {Icon && <Icon size={12} strokeWidth={2.4} aria-hidden />}
      {children}
    </span>
  );
}

/** @deprecated use Badge */
export function Chip({ children, tone }: { children: ReactNode; tone?: "gold" | "cyan" | "warn" | "red" | "green" }) {
  return <Badge tone={tone ? LEGACY_TONES[tone] : "neutral"}>{children}</Badge>;
}

/* --- GameButton --------------------------------------------------------------- */
export interface GameButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = the one main action in an area; default = secondary outline. */
  variant?: "default" | "primary" | "warn" | "danger" | "ghost";
  size?: "md" | "sm";
  icon?: LucideIcon;
  description?: string;
  sfx?: Parameters<typeof playSfx>[0] | null;
}

export function GameButton({ variant = "default", size = "md", icon: Icon, description, sfx = "select", className, onClick, children, ...rest }: GameButtonProps) {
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
      {Icon && <Icon size={size === "sm" ? 14 : ICON_SIZE} strokeWidth={2.2} aria-hidden />}
      {children}
    </button>
  );
}

/* --- IconButton (square, icon only; label is required for a11y) --------------- */
interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: LucideIcon;
  label: string;
  description?: string;
  active?: boolean;
  sfx?: Parameters<typeof playSfx>[0] | null;
}

export function IconButton({ icon: Icon, label, description, active, sfx = "select", className, onClick, ...rest }: IconButtonProps) {
  const descHandlers = useDescriptionHandlers(description ?? label);
  return (
    <button
      type="button"
      data-nav=""
      className={`rb-iconbtn${active ? " rb-iconbtn--active" : ""}${className ? ` ${className}` : ""}`}
      aria-label={label}
      title={label}
      onClick={(event) => {
        if (sfx) playSfx(sfx);
        onClick?.(event);
      }}
      {...descHandlers}
      {...rest}
    >
      <Icon size={ICON_SIZE} strokeWidth={2.1} aria-hidden />
    </button>
  );
}

/* --- Kbd ------------------------------------------------------------------------ */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rb-kbd">{children}</kbd>;
}

/* --- Stat (number tile: label, value, optional total + bar) --------------------- */
interface StatProps {
  label: ReactNode;
  value: ReactNode;
  total?: number;
  /** 0..1 progress; derived from value/total when both are numbers. */
  progress?: number;
  tone?: "accent" | "gold" | "success" | "warning";
}

export function Stat({ label, value, total, progress, tone = "accent" }: StatProps) {
  const ratio = progress ?? (typeof value === "number" && total ? value / total : undefined);
  return (
    <div className={`rb-stat rb-stat--${tone}`}>
      <span className="rb-stat__label">{label}</span>
      <span className="rb-stat__value">
        {value}
        {total !== undefined && <span className="rb-stat__total"> / {total.toLocaleString()}</span>}
      </span>
      {ratio !== undefined && <ProgressBar value={ratio * 100} max={100} gold={tone === "gold"} />}
    </div>
  );
}

/* --- EmptyState ------------------------------------------------------------------- */
export function EmptyState({ icon: Icon, title, children, action }: { icon?: LucideIcon; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rb-empty">
      {Icon && <Icon size={28} strokeWidth={1.6} aria-hidden className="rb-empty__icon" />}
      <div className="rb-empty__title">{title}</div>
      {children && <div className="rb-empty__body">{children}</div>}
      {action && <div className="rb-empty__action">{action}</div>}
    </div>
  );
}

/* --- Toolbar (search + filters row above lists) ----------------------------------- */
export function Toolbar({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return (
    <div className="rb-toolbar">
      {children}
      {end && <div className="rb-toolbar__end">{end}</div>}
    </div>
  );
}

/* --- ProgressBar -------------------------------------------------------------- */
export function ProgressBar({ value, max, gold }: { value: number; max: number; gold?: boolean }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="rb-progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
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
