/* eslint-disable react-refresh/only-export-components -- provider modules co-locate their hooks/helpers (fast-refresh DX only). */
/**
 * The in-game UI shows a one-line description of the highlighted menu entry in
 * a bar above the status ribbon. Components report their description on
 * focus/hover via useDescriptionSetter; the layout renders it.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

interface DescriptionSetters {
  set: (text: string) => void;
  clear: (text: string) => void;
}

interface DescriptionContextValue extends DescriptionSetters {
  text: string;
}

// Split contexts: the setters are referentially stable for the provider's whole
// life, so buttons/rows that only publish descriptions never re-render when the
// text itself changes on every hover/focus. Only the bar that renders it does.
const DescriptionSetterContext = createContext<DescriptionSetters>({ set: () => {}, clear: () => {} });
const DescriptionTextContext = createContext<string>("");

export function DescriptionProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState("");
  const current = useRef("");

  const set = useCallback((next: string) => {
    current.current = next;
    setText(next);
  }, []);

  // Only clear if nothing else claimed the bar since (avoids flicker when
  // moving between rows: new focus fires before old blur clears).
  const clear = useCallback((previous: string) => {
    if (current.current === previous) {
      current.current = "";
      setText("");
    }
  }, []);

  const setters = useMemo(() => ({ set, clear }), [set, clear]);
  return (
    <DescriptionSetterContext.Provider value={setters}>
      <DescriptionTextContext.Provider value={text}>{children}</DescriptionTextContext.Provider>
    </DescriptionSetterContext.Provider>
  );
}

/** Stable `{ set, clear }`; consumers do not re-render when the text changes. */
export function useSetDescription(): DescriptionSetters {
  return useContext(DescriptionSetterContext);
}

/** The currently highlighted description text (re-renders on every change). */
export function useDescriptionText(): string {
  return useContext(DescriptionTextContext);
}

/** Combined `{ text, set, clear }` (re-renders on text change). Prefer the split hooks. */
export function useDescription(): DescriptionContextValue {
  const setters = useSetDescription();
  const text = useDescriptionText();
  return useMemo(() => ({ text, ...setters }), [text, setters]);
}

/** Spread the returned handlers on any element to publish its description. */
export function useDescriptionHandlers(description: string | undefined) {
  const { set, clear } = useSetDescription();
  return useMemo(() => {
    if (!description) return {};
    return {
      onFocus: () => set(description),
      onBlur: () => clear(description),
      onMouseEnter: () => set(description),
      onMouseLeave: () => clear(description),
    };
  }, [description, set, clear]);
}
