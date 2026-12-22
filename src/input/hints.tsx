/* eslint-disable react-refresh/only-export-components -- provider modules co-locate their hooks/helpers (fast-refresh DX only). */
/**
 * Contextual button hints, rendered in the bottom bar like the in-game UI
 * ("✕ Confirm  ○ Back"). Pages and dialogs push hint sets onto a stack with
 * useHints(); the topmost set wins. Glyphs follow the active input device.
 */
import { createContext, useContext, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { useInputDevice } from "./InputProvider";
import { padGlyph, type PadStyle } from "./padButtons";

export type HintAction =
  | "confirm"
  | "back"
  | "navigate"
  | "adjust"
  | "tabs"
  | "search"
  | "save"
  | "custom";

export interface Hint {
  action: HintAction;
  label: string;
  /** Custom keyboard glyph text when action === "custom" (e.g. "Ctrl+K"). */
  keys?: string;
}

interface HintsContextValue {
  hints: Hint[];
  push: (id: string, hints: Hint[]) => void;
  remove: (id: string) => void;
}

const HintsContext = createContext<HintsContextValue>({ hints: [], push: () => {}, remove: () => {} });

export function HintsProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Array<{ id: string; hints: Hint[] }>>([]);

  const value = useMemo<HintsContextValue>(
    () => ({
      hints: stack.length ? stack[stack.length - 1].hints : [],
      push: (id, hints) =>
        setStack((prev) => {
          const without = prev.filter((entry) => entry.id !== id);
          return [...without, { id, hints }];
        }),
      remove: (id) => setStack((prev) => prev.filter((entry) => entry.id !== id)),
    }),
    [stack],
  );

  return <HintsContext.Provider value={value}>{children}</HintsContext.Provider>;
}

/** Declare the hint set for the mounted page/dialog. Last mounted wins. */
export function useHints(hints: Hint[]): void {
  const id = useId();
  const { push, remove } = useContext(HintsContext);
  const serialized = JSON.stringify(hints);

  useEffect(() => {
    push(id, JSON.parse(serialized) as Hint[]);
    return () => remove(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, serialized]);
}

function padHintGlyph(action: Exclude<HintAction, "custom">, style: PadStyle): string {
  switch (action) {
    case "navigate": return "✛";
    case "adjust": return "◄►";
    case "tabs": return `${padGlyph("tabPrev", style)}/${padGlyph("tabNext", style)}`;
    default: return padGlyph(action, style);
  }
}

const KEY_GLYPHS: Record<Exclude<HintAction, "custom">, string> = {
  confirm: "Enter",
  back: "Esc",
  navigate: "↑↓",
  adjust: "←→",
  tabs: "Alt+PgUp/PgDn",
  search: "Ctrl+K",
  save: "Ctrl+S",
};

export function HintBar() {
  const { hints } = useContext(HintsContext);
  const { device, padStyle } = useInputDevice();
  const { t } = useTranslation();
  const pad = device === "gamepad";

  const base: Hint[] = hints.length
    ? hints
    : [
        { action: "navigate", label: t("hints.navigate", "Navigate") },
        { action: "confirm", label: t("hints.confirm", "Confirm") },
        { action: "back", label: t("hints.back", "Back") },
      ];

  return (
    <div className="rb-hintbar" aria-hidden>
      {base.map((hint, index) => (
        <span className="rb-hint" key={`${hint.action}-${index}`}>
          <span className={`rb-hint-glyph${pad ? " rb-hint-glyph--pad" : ""}`}>
            {hint.action === "custom" ? hint.keys : pad ? padHintGlyph(hint.action, padStyle) : KEY_GLYPHS[hint.action]}
          </span>
          <span className="rb-hint-label">{hint.label}</span>
        </span>
      ))}
    </div>
  );
}
