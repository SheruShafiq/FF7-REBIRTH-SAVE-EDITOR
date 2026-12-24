/**
 * One way to type numbers for every row in the app. A field keeps a draft while
 * it is being edited; the draft is written once, when the field loses focus.
 */
import { useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

export type ParsedNumber =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "value"; value: number };

/** Reads what a person typed: "1,000,000", "1 000", "１２３４" and "50 %" are all numbers. */
export function parseNumberInput(text: string, { integer = true, suffix = "" }: { integer?: boolean; suffix?: string } = {}): ParsedNumber {
  let cleaned = text.normalize("NFKC").replace(/[\s'’_]/gu, "");
  const unit = suffix.normalize("NFKC").replace(/\s/gu, "");
  if (unit && cleaned.toLowerCase().endsWith(unit.toLowerCase())) cleaned = cleaned.slice(0, -unit.length);
  cleaned = cleaned.replace(/[、，]/gu, ",").replace(/^−/u, "-");
  if (!cleaned) return { kind: "empty" };

  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/u.test(cleaned)) cleaned = cleaned.replaceAll(",", "");
  else if (integer && /^[+-]?\d{1,3}(\.\d{3})+$/u.test(cleaned)) cleaned = cleaned.replaceAll(".", "");

  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/u.test(cleaned)) return { kind: "invalid" };
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return { kind: "invalid" };
  return { kind: "value", value: integer ? Math.trunc(value) : value };
}

export interface NumberMessage {
  tone: "error" | "info";
  text: string;
}

interface NumberDraftOptions {
  value: number;
  /** Text shown while the field is not being edited. */
  display: string;
  min: number;
  max: number;
  integer: boolean;
  suffix?: string;
  onCommit: (value: number) => void;
}

function limitText(t: TFunction, limit: "max" | "min", value: number): string {
  return limit === "max"
    ? t("ui.numberTooHigh", { defaultValue: "The highest value here is {{value}}.", value: value.toLocaleString() })
    : t("ui.numberTooLow", { defaultValue: "The lowest value here is {{value}}.", value: value.toLocaleString() });
}

/**
 * Draft handling for a number field: Enter and leaving the field write the
 * number once, Esc puts the old number back, and an empty field changes nothing.
 */
export function useNumberDraft({ value, display, min, max, integer, suffix, onCommit }: NumberDraftOptions) {
  const { t } = useTranslation();
  const [draft, setDraftState] = useState<string | null>(null);
  // Blur can follow a key press within the same render, so the latest draft is kept in a ref.
  const draftRef = useRef<string | null>(null);
  const [message, setMessage] = useState<NumberMessage | null>(null);

  function setDraft(next: string | null): void {
    draftRef.current = next;
    setDraftState(next);
  }

  function cancel(): void {
    setDraft(null);
    setMessage(null);
  }

  function commit(): void {
    const text = draftRef.current;
    if (text === null) return;
    const parsed = parseNumberInput(text, { integer, suffix });
    if (parsed.kind === "invalid") {
      setMessage({ tone: "error", text: t("ui.numberInvalid", "Not saved: type a number, for example 1000.") });
      return;
    }
    cancel();
    if (parsed.kind === "empty") return;
    const next = Math.min(max, Math.max(min, parsed.value));
    if (next !== parsed.value) setMessage({ tone: "info", text: limitText(t, parsed.value > max ? "max" : "min", next) });
    if (next !== value) onCommit(next);
  }

  /** Leaves the field but keeps the cursor on its row, so the arrow keys carry on from there. */
  function leave(input: HTMLInputElement): void {
    const row = input.closest<HTMLElement>("[data-nav]");
    if (row && row !== input) row.focus({ preventScroll: true });
    else input.blur();
  }

  return {
    message,
    cancel,
    invalid: message?.tone === "error",
    inputProps: {
      type: "text",
      inputMode: integer && min >= 0 ? "numeric" as const : "decimal" as const,
      value: draft ?? display,
      "aria-invalid": message?.tone === "error" || undefined,
      onChange: (event: { target: { value: string } }) => {
        setDraft(event.target.value);
        setMessage(null);
      },
      onFocus: (event: FocusEvent<HTMLInputElement>) => event.target.select(),
      onBlur: commit,
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
          if (event.nativeEvent.isComposing) return;
          event.preventDefault();
          leave(event.currentTarget);
        } else if (event.key === "Escape") {
          // Esc only cancels the edit; it must not reach the global Back handler, which
          // would leave the page or close the dialog around the field.
          event.preventDefault();
          event.stopPropagation();
          cancel();
          leave(event.currentTarget);
        }
      },
      onClick: (event: { stopPropagation: () => void }) => event.stopPropagation(),
    },
  };
}

const HOLD_DELAY_MS = 1200;

/**
 * Step while a direction is held: 1, then 10, 100 and so on, but never more than
 * a fiftieth of the range, so short ranges such as levels stay precise.
 */
export function heldStep(step: number, range: number, heldMs: number): number {
  let current = step;
  for (let ms = heldMs; ms >= HOLD_DELAY_MS && current * 10 <= range / 50; ms -= HOLD_DELAY_MS) current *= 10;
  return current;
}
