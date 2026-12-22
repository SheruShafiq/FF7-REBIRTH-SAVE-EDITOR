/**
 * The one dropdown list of the app. Mouse, touch, keyboard and controller all
 * choose from it: it takes the focus, arrows move inside it, Back closes only
 * the list, and afterwards the focus is on the control that opened it.
 */
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { Thumb } from "./Thumb";
import { useModalFocus } from "./useModalFocus";

export interface SelectOption<T> {
  value: T;
  label: string;
  icon?: string;
}

interface SelectPopupProps<T, O extends SelectOption<T>> {
  anchor: Element | null;
  options: O[];
  selectedIndex: number;
  /** Name of the list for screen readers, e.g. the label of the row. */
  label?: string;
  searchPlaceholder?: string;
  /** Always show the search box (by default only for lists of more than 12). */
  searchable?: boolean;
  emptyText?: string;
  /** Extra class for a list with its own look. */
  className?: string;
  /** Group label per option (rendered as separators). */
  groupOf?: (option: O) => string | undefined;
  renderOption?: (option: O) => ReactNode;
  onSelect: (option: O) => void;
  onClose: () => void;
}

const SEARCHABLE_THRESHOLD = 12;
const EDGE = 8;

/** The search box is for typing: on touch it would open the keyboard, and a controller cannot type. */
function prefersList(): boolean {
  if (document.documentElement.dataset.inputDevice === "gamepad") return true;
  return typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

const optionElements = (popup: HTMLElement) => Array.from(popup.querySelectorAll<HTMLElement>("[role='option']"));
const currentOption = (popup: HTMLElement) => popup.querySelector<HTMLElement>("[role='option'][aria-selected='true']") ?? optionElements(popup)[0];

export function SelectPopup<T, O extends SelectOption<T> = SelectOption<T>>({
  anchor, options, selectedIndex, label, searchPlaceholder, searchable = options.length > SEARCHABLE_THRESHOLD, emptyText, className, groupOf, renderOption, onSelect, onClose,
}: SelectPopupProps<T, O>) {
  const { t } = useTranslation();
  const popupRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState("");

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return options
      .map((option, realIndex) => ({ option, realIndex }))
      .filter(({ option }) => !needle || option.label.toLowerCase().includes(needle));
  }, [filter, options]);

  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!popup) return;
    const rect = anchor?.getBoundingClientRect();
    if (!rect) {
      popup.classList.add("rb-popup--center");
      return;
    }
    popup.style.minWidth = `${Math.min(Math.max(rect.width, 240), window.innerWidth - 2 * EDGE)}px`;
    popup.style.left = `${Math.max(EDGE, Math.min(rect.left, window.innerWidth - popup.offsetWidth - EDGE))}px`;
    const below = rect.bottom + 4;
    popup.style.top = below + popup.offsetHeight > window.innerHeight - EDGE
      ? `${Math.max(EDGE, rect.top - popup.offsetHeight - 4)}px`
      : `${below}px`;
    currentOption(popup)?.scrollIntoView?.({ block: "nearest" });
  }, [anchor]);

  useModalFocus(popupRef, {
    open: true,
    onClose,
    initialFocus: (popup) => (searchable && !prefersList() ? popup.querySelector("input") : currentOption(popup)),
  });

  function handleSearchKey(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "ArrowDown") {
      const target = filter ? optionElements(popupRef.current!)[0] : currentOption(popupRef.current!);
      if (!target) return;
      event.preventDefault();
      target.focus();
    } else if (event.key === "Enter" && !event.repeat && !event.nativeEvent.isComposing) {
      event.preventDefault();
      // Without a search text Enter only confirms what was already chosen.
      if (!filter.trim()) onClose();
      else if (visible[0]) onSelect(visible[0].option);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (filter) setFilter("");
      else onClose();
    }
  }

  return createPortal(
    <>
      <div className="rb-popup-backdrop" onClick={onClose} />
      <div ref={popupRef} className={`rb-popup${className ? ` ${className}` : ""}`} tabIndex={-1} data-nav-scope="">
        {searchable && (
          <div className="rb-popup__search">
            <input
              data-nav=""
              aria-label={label ? t("ui.searchIn", { defaultValue: "Search in {{label}}", label }) : t("ui.search", "Search")}
              placeholder={searchPlaceholder ?? t("ui.search", "Search")}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              onKeyDown={handleSearchKey}
            />
          </div>
        )}
        <div role="listbox" aria-label={label}>
          {visible.map(({ option, realIndex }, position) => {
            const group = groupOf?.(option);
            const showGroup = group && group !== (position > 0 ? groupOf?.(visible[position - 1].option) : undefined);
            return (
              <div key={realIndex} role="presentation" className="rb-popup__item">
                {showGroup && <div role="presentation" className="rb-popup__group">{group}</div>}
                <button
                  type="button"
                  className="rb-popup__option"
                  role="option"
                  aria-selected={realIndex === selectedIndex}
                  data-nav=""
                  onClick={() => onSelect(option)}
                >
                  {renderOption ? renderOption(option) : (
                    <>
                      {option.icon && <Thumb className="rb-popup__icon" src={option.icon} />}
                      <span className="rb-popup__label">{option.label}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
        {!visible.length && <p className="rb-popup__empty" role="status">{emptyText ?? t("ui.noMatches", "Nothing found.")}</p>}
      </div>
    </>,
    document.body,
  );
}
