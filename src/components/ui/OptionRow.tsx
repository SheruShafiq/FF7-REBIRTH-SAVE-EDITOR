/**
 * Options-screen rows: slate label bar + value cell with diamond steppers.
 * The row itself is the focusable navigation unit (data-nav). Left/right (as
 * `game-adjust` events) change numbers in place. Switches and dropdowns change
 * only on Enter, so moving through a page never changes the save by accident.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { announce } from "../../input/announce";
import { useDescriptionHandlers } from "../../input/description";
import { playSfx } from "../../sfx";
import { ChevronDown, ChevronLeft, ChevronRight } from "./icons";
import { heldStep, useNumberDraft, type NumberMessage } from "./numberInput";
import { SelectPopup, type SelectOption } from "./SelectPopup";
import { Thumb } from "./Thumb";

interface RowShellProps {
  label: ReactNode;
  description?: string;
  tag?: string;
  valueClass?: string;
  children: ReactNode;
  /** Shows the stepper arrows for mouse and touch. */
  adjustable?: boolean;
  /** Left/right keys step the value too (numbers only). */
  adjustKeys?: boolean;
  /** What the arrows do: step a number, or go to the previous / next choice. */
  arrowKind?: "number" | "choice";
  disabled?: boolean;
  canDecrease?: boolean;
  canIncrease?: boolean;
  /** `heldMs` is how long the direction has been held down (0 for a single press). */
  onAdjust?: (delta: number, heldMs: number) => void;
  onActivate?: () => void;
  /** ARIA role of the focusable row. Defaults to "button"; toggles use "switch". */
  role?: "button" | "switch" | "group";
  /** aria-checked for role="switch". */
  checked?: boolean;
  /** Set when activating the row opens a popup (e.g. a select list). */
  hasPopup?: "listbox";
  /** Id applied to the label text element (lets inner controls reference it). */
  labelId?: string;
  /** Id of the element that shows the value, so it is read out together with the label. */
  valueId?: string;
  /** Short line under the row, e.g. why a typed number was not accepted. */
  message?: NumberMessage | null;
  /** Lets the search window find this row again. */
  fieldKey?: string;
}

export function RowShell({
  label, description, tag, valueClass, children, adjustable, adjustKeys, arrowKind = "number", disabled, canDecrease = true, canIncrease = true,
  onAdjust, onActivate, role = "button", checked, hasPopup, labelId, valueId, message, fieldKey,
}: RowShellProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const descHandlers = useDescriptionHandlers(description);
  const generatedId = useId();
  const labelElementId = labelId ?? generatedId;
  const labelText = typeof label === "string" ? label : "";
  const roleProps = {
    role,
    "aria-labelledby": valueId ? `${labelElementId} ${valueId}` : labelElementId,
    ...(role === "switch" ? { "aria-checked": !!checked } : {}),
    ...(hasPopup ? { "aria-haspopup": hasPopup } : {}),
  };
  const labelCell = (
    <div className="rb-row__label">
      <span id={labelElementId} className="rb-row__label-text" title={labelText || undefined}>{label}</span>
      {tag && <span className="rb-row__tag">{tag}</span>}
    </div>
  );

  useEffect(() => {
    const el = ref.current;
    if (!el || !onAdjust || !adjustKeys || disabled) return;
    const listener = (event: Event) => {
      const { delta = 0, heldMs = 0 } = (event as CustomEvent<{ delta: number; heldMs?: number }>).detail ?? {};
      if (delta) onAdjust(delta, heldMs);
    };
    el.addEventListener("game-adjust", listener);
    return () => el.removeEventListener("game-adjust", listener);
  }, [onAdjust, adjustKeys, disabled]);

  if (disabled) {
    return (
      <div className="rb-row rb-row--disabled" aria-disabled="true" data-field={fieldKey} {...roleProps}>
        {labelCell}
        <div className={`rb-row__value${valueClass ? ` ${valueClass}` : ""}`}>{children}</div>
      </div>
    );
  }

  const previousLabel = arrowKind === "choice"
    ? t("ui.previousChoice", { defaultValue: "Previous choice: {{label}}", label: labelText })
    : t("ui.decrease", { defaultValue: "Decrease {{label}}", label: labelText });
  const nextLabel = arrowKind === "choice"
    ? t("ui.nextChoice", { defaultValue: "Next choice: {{label}}", label: labelText })
    : t("ui.increase", { defaultValue: "Increase {{label}}", label: labelText });

  return (
    <div
      ref={ref}
      className={`rb-row${arrowKind === "choice" ? " rb-row--choice" : ""}`}
      tabIndex={0}
      data-nav=""
      data-field={fieldKey}
      {...roleProps}
      {...(adjustKeys ? { "data-nav-adjust": "" } : {})}
      onClick={onActivate}
      onKeyDown={(event: KeyboardEvent) => {
        if ((event.key === "Enter" || event.key === " ") && onActivate && event.target === ref.current) {
          event.preventDefault();
          if (!event.repeat) onActivate();
        }
      }}
      {...descHandlers}
    >
      {labelCell}
      <div className={`rb-row__value${valueClass ? ` ${valueClass}` : ""}`}>
        {adjustable && (
          <button
            type="button"
            tabIndex={-1}
            className="rb-row__arrow rb-row__arrow--left"
            disabled={!canDecrease}
            aria-label={previousLabel}
            onClick={(event) => { event.stopPropagation(); onAdjust?.(-1, 0); }}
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
            aria-label={nextLabel}
            onClick={(event) => { event.stopPropagation(); onAdjust?.(1, 0); }}
          >
            <ChevronRight size={16} strokeWidth={2.4} aria-hidden />
          </button>
        )}
      </div>
      {message && (
        <div className={`rb-row__message rb-row__message--${message.tone}`} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </div>
      )}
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
  /** Unit shown after the number; people may type it or leave it out. */
  suffix?: string;
  fieldKey?: string;
  onCommit: (value: number) => void;
}

export function NumberRow({ label, value, min = 0, max = Number.MAX_SAFE_INTEGER, step = 1, description, tag, disabled, format, suffix, fieldKey, onCommit }: NumberRowProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const labelId = useId();
  const show = (next: number): string => (format ? format(next) : `${next}${suffix ? ` ${suffix}` : ""}`);

  function commit(next: number): void {
    playSfx(next > value ? "value_up" : "value_down");
    onCommit(next);
  }

  const { inputProps, message, cancel } = useNumberDraft({
    value, display: show(value), min, max, integer: Number.isInteger(step), suffix, onCommit: commit,
  });

  function adjust(delta: number, heldMs: number): void {
    const size = heldStep(step, max - min, heldMs);
    // Held steps land on round numbers: 1234, 1240, 1250.
    const raw = size > step
      ? (delta > 0 ? Math.floor(value / size) + 1 : Math.ceil(value / size) - 1) * size
      : Number((value + delta * step).toFixed(6));
    const next = Math.min(max, Math.max(min, raw));
    if (next === value) return;
    cancel();
    commit(next);
    announce(show(next));
  }

  return (
    <RowShell
      label={label}
      description={description}
      tag={tag}
      adjustable
      adjustKeys
      role="group"
      labelId={labelId}
      disabled={disabled}
      canDecrease={value > min}
      canIncrease={value < max}
      onAdjust={adjust}
      onActivate={() => inputRef.current?.focus()}
      message={message}
      fieldKey={fieldKey}
    >
      <input
        ref={inputRef}
        className="rb-row__input"
        aria-labelledby={labelId}
        disabled={disabled}
        {...inputProps}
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
  fieldKey?: string;
  onChange: (checked: boolean) => void;
}

export function ToggleRow({ label, checked, description, tag, disabled, onLabel, offLabel, fieldKey, onChange }: ToggleRowProps) {
  const { t } = useTranslation();

  function toggle(): void {
    playSfx(checked ? "toggle_off" : "toggle_on");
    onChange(!checked);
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
      onActivate={toggle}
      fieldKey={fieldKey}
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
interface SelectRowProps<T> {
  label: ReactNode;
  value: T;
  options: Array<SelectOption<T>>;
  description?: string;
  tag?: string;
  disabled?: boolean;
  /** Shows arrows that step through the choices with the mouse or a finger. */
  stepper?: boolean;
  /** Text for a value that is not one of the options. */
  fallbackLabel?: string;
  /** Group label per option (rendered as separators in the list). */
  groupOf?: (option: SelectOption<T>) => string | undefined;
  fieldKey?: string;
  onChange: (value: T) => void;
}

export function SelectRow<T>({ label, value, options, description, tag, disabled, stepper, fallbackLabel, groupOf, fieldKey, onChange }: SelectRowProps<T>) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const valueId = useId();
  const [anchor, setAnchor] = useState<Element | null>(null);
  const index = options.findIndex((option) => Object.is(option.value, value));
  const current = options[index];

  function cycle(delta: number): void {
    if (!options.length) return;
    const next = options[(Math.max(index, 0) + delta + options.length) % options.length];
    playSfx("tab");
    onChange(next.value);
    announce(next.label);
  }

  return (
    <div ref={wrapperRef} className="rb-contents">
      <RowShell
        label={label}
        description={description}
        tag={tag}
        disabled={disabled}
        adjustable={stepper}
        arrowKind="choice"
        valueClass={stepper ? undefined : "rb-row__value--select"}
        hasPopup="listbox"
        valueId={valueId}
        fieldKey={fieldKey}
        onAdjust={stepper ? cycle : undefined}
        onActivate={() => { playSfx("modal_open"); setAnchor(wrapperRef.current?.querySelector(".rb-row__value") ?? null); }}
      >
        <span className="rb-select-value">
          {current?.icon && <Thumb className="rb-select-value__icon" src={current.icon} />}
          <span id={valueId} className="rb-select-value__text">{current?.label ?? fallbackLabel ?? String(value)}</span>
        </span>
        {!stepper && <ChevronDown className="rb-row__caret" size={15} strokeWidth={2.4} aria-hidden />}
      </RowShell>
      {anchor && (
        <SelectPopup
          anchor={anchor}
          label={typeof label === "string" ? label : undefined}
          options={options}
          selectedIndex={index}
          groupOf={groupOf}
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
