import { useEffect, useRef, type InputHTMLAttributes, type ReactNode } from "react";

import { playSfx } from "../../sfx";

/* --- SearchField ------------------------------------------------------------ */
interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  value: string;
  onValueChange: (value: string) => void;
  autoFocusField?: boolean;
}

export function SearchField({ value, onValueChange, autoFocusField, style, className, ...rest }: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocusField) inputRef.current?.focus();
  }, [autoFocusField]);

  return (
    <div className={`rb-search${className ? ` ${className}` : ""}`} style={style} onClick={() => inputRef.current?.focus()}>
      <span className="rb-search__icon">◇</span>
      <input
        ref={inputRef}
        data-nav=""
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        {...rest}
      />
      {value && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="clear"
          style={{ background: "none", border: "none", color: "var(--rb-text-faint)", cursor: "pointer", fontSize: 12 }}
          onClick={() => { playSfx("clear"); onValueChange(""); inputRef.current?.focus(); }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

/* --- ListRow (equipment-screen style item row) --------------------------------- */
interface ListRowProps {
  icon?: string;
  iconFallback?: ReactNode;
  name: ReactNode;
  meta?: ReactNode;
  selected?: boolean;
  description?: string;
  onClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
}

export function ListRow({ icon, iconFallback, name, meta, selected, onClick, ...handlers }: ListRowProps) {
  return (
    <button
      type="button"
      className="rb-list-row rb-list-row--pick"
      data-nav=""
      aria-selected={selected || undefined}
      onClick={onClick}
      {...handlers}
    >
      <span className="rb-list-row__bullet" aria-hidden />
      <span className="rb-list-row__name">{name}</span>
      {icon ? (
        <img className="rb-list-row__icon" src={icon} alt="" loading="lazy" />
      ) : (
        <span className="rb-list-row__icon--placeholder">{iconFallback ?? "◆"}</span>
      )}
      {meta !== undefined && <span className="rb-list-row__meta">{meta}</span>}
    </button>
  );
}
