/**
 * Options-screen rows: slate label bar + value cell with diamond steppers.
 * The row itself is the focusable navigation unit (data-nav); left/right
 * arrows or `game-adjust` events change the value in place.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { useDescriptionHandlers } from "../../input/description";
import { playSfx } from "../../sfx";
import { ChevronDown, ChevronLeft, ChevronRight } from "./icons";

interface RowShellProps {
  label: ReactNode;
  description?: string;
  tag?: string;
  valueClass?: string;
  children: ReactNode;
  adjustable?: boolean;
  /** Left/right keys adjust the value without showing stepper arrows (toggles). */
  adjustKeys?: boolean;
  disabled?: boolean;
  canDecrease?: boolean;
  canIncrease?: boolean;
  onAdjust?: (delta: number) => void;
  onActivate?: () => void;
  /** ARIA role of the focusable row. Defaults to "button"; toggles use "switch". */
  role?: "button" | "switch" | "group";
  /** aria-checked for role="switch". */
  checked?: boolean;
  /** Set when activating the row opens a popup (e.g. a select list). */
  hasPopup?: "listbox";
  /** Id applied to the label text element (lets inner controls reference it). */
  labelId?: string;
}

export function RowShell({ label, description, tag, valueClass, children, adjustable, adjustKeys, disabled, canDecrease = true, canIncrease = true, onAdjust, onActivate, role = "button", checked, hasPopup, labelId }: RowShellProps) {
  const ref = useRef<HTMLDivElement>(null);
  const descHandlers = useDescriptionHandlers(description);
  const generatedId = useId();
  const labelElementId = labelId ?? generatedId;
  const roleProps = {
    role,
    "aria-labelledby": labelElementId,
    ...(role === "switch" ? { "aria-checked": !!checked } : {}),
    ...(hasPopup ? { "aria-haspopup": hasPopup } : {}),
  };

  useEffect(() => {
    const el = ref.current;
    if (!el || !onAdjust || disabled) return;
    const listener = (event: Event) => {
      const delta = (event as CustomEvent<{ delta: number }>).detail?.delta ?? 0;
      if (delta) onAdjust(delta);
    };
    el.addEventListener("game-adjust", listener);
    return () => el.removeEventListener("game-adjust", listener);
  }, [onAdjust, disabled]);

  if (disabled) {
    return (
      <div className="rb-row rb-row--disabled" aria-disabled="true" {...roleProps}>
        <div className="rb-row__label">
          <span id={labelElementId} className="rb-row__label-text">{label}</span>
          {tag && <span className="rb-row__tag">{tag}</span>}
        </div>
        <div className={`rb-row__value${valueClass ? ` ${valueClass}` : ""}`}>{children}</div>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className="rb-row"
      tabIndex={0}
      data-nav=""
      {...roleProps}
      {...(adjustable || adjustKeys ? { "data-nav-adjust": "" } : {})}
      onClick={onActivate}
      onKeyDown={(event: KeyboardEvent) => {
        if ((event.key === "Enter" || event.key === " ") && onActivate && event.target === ref.current) {
          event.preventDefault();
          onActivate();
        }
      }}
      {...descHandlers}
    >
      <div className="rb-row__label">
        <span id={labelElementId} className="rb-row__label-text">{label}</span>
        {tag && <span className="rb-row__tag">{tag}</span>}
      </div>
      <div className={`rb-row__value${valueClass ? ` ${valueClass}` : ""}`}>
        {adjustable && (
          <button
            type="button"
            tabIndex={-1}
            className="rb-row__arrow rb-row__arrow--left"
            disabled={!canDecrease}
            aria-label="decrease"
            onClick={(event) => { event.stopPropagation(); onAdjust?.(-1); }}
          >
            <ChevronLeft size={16} strokeWidth={2.4} aria-hidden />
          </button>
        )}
        {children}
        {adjustable && (
          <button
            type="button"
            tabIndex={-1}
            className="rb-row__arrow rb-row__arrow--right"
            disabled={!canIncrease}
            aria-label="increase"
            onClick={(event) => { event.stopPropagation(); onAdjust?.(1); }}
          >
            <ChevronRight size={16} strokeWidth={2.4} aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}

/* --- NumberRow --------------------------------------------------------------- */
interface NumberRowProps {
  label: ReactNode;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  description?: string;
  tag?: string;
  disabled?: boolean;
  format?: (value: number) => string;
  onCommit: (value: number) => void;
}

export function NumberRow({ label, value, min = 0, max = Number.MAX_SAFE_INTEGER, step = 1, description, tag, disabled, format, onCommit }: NumberRowProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const labelId = useId();

  function clamp(next: number): number {
    return Math.min(max, Math.max(min, next));
  }

  function adjust(delta: number): void {
    const next = clamp(value + delta * step);
    if (next === value) return;
    playSfx(delta > 0 ? "value_up" : "value_down");
    setDraft(null);
    onCommit(next);
  }

  function commitDraft(): void {
    if (draft === null) return;
    const parsed = Number(draft);
    setDraft(null);
    if (!Number.isFinite(parsed)) return;
    const next = clamp(Number.isInteger(step) ? Math.trunc(parsed) : parsed);
    if (next !== value) {
      playSfx(next > value ? "value_up" : "value_down");
      onCommit(next);
    }
  }

  const displayed = draft !== null ? draft : format ? format(value) : String(value);

  return (
    <RowShell
      label={label}
      description={description}
      tag={tag}
      adjustable
      role="group"
      labelId={labelId}
      disabled={disabled}
      canDecrease={value > min}
      canIncrease={value < max}
      onAdjust={adjust}
      onActivate={() => inputRef.current?.focus()}
    >
      <input
        ref={inputRef}
        className="rb-row__input"
        aria-labelledby={labelId}
        type="text"
        inputMode="numeric"
        disabled={disabled}
        value={displayed}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === "Enter") { commitDraft(); (event.target as HTMLInputElement).blur(); }
          if (event.key === "Escape") {
            // Esc only cancels the edit; it must not bubble to the global game-back handler
            // (which would leave the page / close the containing dialog).
            event.preventDefault();
            event.stopPropagation();
            setDraft(null);
            (event.target as HTMLInputElement).blur();
          }
        }}
        onClick={(event) => event.stopPropagation()}
      />
    </RowShell>
  );
}

/* --- ToggleRow ----------------------------------------------------------------- */
interface ToggleRowProps {
  label: ReactNode;
  checked: boolean;
  description?: string;
  tag?: string;
  disabled?: boolean;
  onLabel?: string;
  offLabel?: string;
  onChange: (checked: boolean) => void;
}

export function ToggleRow({ label, checked, description, tag, disabled, onLabel, offLabel, onChange }: ToggleRowProps) {
  const { t } = useTranslation();

  function toggle(next: boolean): void {
    if (next === checked) return;
    playSfx(next ? "toggle_on" : "toggle_off");
    onChange(next);
  }

  return (
    <RowShell
      label={label}
      description={description}
      tag={tag}
      disabled={disabled}
      role="switch"
      checked={checked}
      valueClass={`rb-row__value--switch ${checked ? "rb-row__value--on" : "rb-row__value--off"}`}
      onAdjust={(delta) => toggle(delta > 0)}
      adjustKeys
      onActivate={() => toggle(!checked)}
    >
      <span className="switchLabel">
        {checked ? onLabel ?? t("ui.on", "On") : offLabel ?? t("ui.off", "Off")}
      </span>
      <span className={`rb-switch${checked ? " rb-switch--on" : ""}`} aria-hidden>
        <span className="rb-switch__knob" />
      </span>
    </RowShell>
  );
}

/* --- SelectRow ------------------------------------------------------------------- */
export interface SelectOption<T> {
  value: T;
  label: string;
  icon?: string;
}

interface SelectRowProps<T> {
  label: ReactNode;
  value: T;
  options: Array<SelectOption<T>>;
  description?: string;
  tag?: string;
  onChange: (value: T) => void;
}

export function SelectRow<T>({ label, value, options, description, tag, onChange }: SelectRowProps<T>) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<Element | null>(null);
  const index = options.findIndex((option) => Object.is(option.value, value));
  const current = options[index];

  function cycle(delta: number): void {
    if (!options.length) return;
    const next = options[(index + delta + options.length) % options.length];
    playSfx("tab");
    onChange(next.value);
  }

  return (
    <div ref={wrapperRef} className="rb-contents">
      <RowShell
        label={label}
        description={description}
        tag={tag}
        adjustKeys
        valueClass="rb-row__value--select"
        hasPopup="listbox"
        onAdjust={cycle}
        onActivate={() => { playSfx("modal_open"); setAnchor(wrapperRef.current?.querySelector(".rb-row__value") ?? null); }}
      >
        <span>{current?.label ?? String(value)}</span>
        <ChevronDown className="rb-row__caret" size={15} strokeWidth={2.4} aria-hidden />
      </RowShell>
      {anchor && (
        <SelectPopup
          anchor={anchor}
          options={options}
          selectedIndex={index}
          onSelect={(option) => {
            setAnchor(null);
            playSfx("select");
            onChange(option.value);
          }}
          onClose={() => { playSfx("modal_close"); setAnchor(null); }}
        />
      )}
    </div>
  );
}

/* --- SelectPopup (shared dropdown surface) ----------------------------------------- */
interface SelectPopupProps<T> {
  anchor: Element | null;
  options: Array<SelectOption<T>>;
  selectedIndex: number;
  /** Group label per option index (rendered as separators). */
  groupOf?: (option: SelectOption<T>) => string | undefined;
  onSelect: (option: SelectOption<T>) => void;
  onClose: () => void;
}

const SEARCHABLE_THRESHOLD = 12;

export function SelectPopup<T>({ anchor, options, selectedIndex, groupOf, onSelect, onClose }: SelectPopupProps<T>) {
  const popupRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  const [filter, setFilter] = useState("");
  const searchable = options.length > SEARCHABLE_THRESHOLD;

  const indexed = useMemo(
    () => options.map((option, realIndex) => ({ option, realIndex })),
    [options],
  );
  const visible = useMemo(() => {
    if (!filter) return indexed;
    const needle = filter.toLowerCase();
    return indexed.filter(({ option }) => option.label.toLowerCase().includes(needle));
  }, [filter, indexed]);
  const shown = visible.slice(0, 200);

  useEffect(() => {
    const popup = popupRef.current;
    if (!popup) return;

    // Position near anchor, clamped to viewport.
    const rect = anchor?.getBoundingClientRect();
    if (rect) {
      const width = Math.max(rect.width, 240);
      popup.style.minWidth = `${width}px`;
      popup.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 12))}px`;
      const top = rect.bottom + 4;
      popup.style.top = top + popup.offsetHeight > window.innerHeight - 8
        ? `${Math.max(8, rect.top - popup.offsetHeight - 4)}px`
        : `${top}px`;
    } else {
      popup.style.left = "50%";
      popup.style.top = "30%";
      popup.style.transform = "translateX(-50%)";
    }

    if (searchable) {
      popup.querySelector<HTMLInputElement>("input")?.focus();
    } else {
      (popup.querySelector<HTMLElement>("[aria-selected='true']") ?? popup.querySelector<HTMLElement>("[data-nav]"))?.focus();
    }

    const onBack = (event: Event) => { event.preventDefault(); event.stopPropagation(); onCloseRef.current(); };
    popup.addEventListener("game-back", onBack);
    return () => popup.removeEventListener("game-back", onBack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor]);

  return createPortal(
    <>
      <div className="rb-popup-backdrop" onClick={onClose} />
      <div ref={popupRef} className="rb-popup" role="listbox" data-nav-scope="">
        {searchable && (
          <div className="rb-popup__search">
            <input
              data-nav=""
              placeholder="…"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
        )}
        {shown.map(({ option, realIndex }, optionIndex) => {
          const group = groupOf?.(option);
          const prevGroup = optionIndex > 0 ? groupOf?.(shown[optionIndex - 1].option) : undefined;
          const showGroup = group && group !== prevGroup;
          return (
            <div key={`${realIndex}-${optionIndex}`}>
              {showGroup && <div className="rb-popup__group">{group}</div>}
              <button
                type="button"
                className="rb-popup__option"
                role="option"
                aria-selected={realIndex === selectedIndex}
                data-nav=""
                onClick={() => onSelect(option)}
              >
                {option.icon && <img className="rb-popup__icon" src={option.icon} alt="" loading="lazy" />}
                <span className="rb-popup__label">{option.label}</span>
              </button>
            </div>
          );
        })}
        {visible.length > shown.length && (
          <div className="rb-popup__group">+{visible.length - shown.length}…</div>
        )}
        {!visible.length && <div className="rb-popup__group">—</div>}
      </div>
    </>,
    document.body,
  );
}
