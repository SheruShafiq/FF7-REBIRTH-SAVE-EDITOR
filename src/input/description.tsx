/* eslint-disable react-refresh/only-export-components -- provider modules co-locate their hooks/helpers (fast-refresh DX only). */
/**
 * The in-game UI shows a one-line description of the highlighted menu entry in
 * a bar above the status ribbon. Components report their description on
 * focus/hover via useDescriptionSetter; the layout renders it.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

interface DescriptionContextValue {
  text: string;
  set: (text: string) => void;
  clear: (text: string) => void;
}

const DescriptionContext = createContext<DescriptionContextValue>({ text: "", set: () => {}, clear: () => {} });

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

  const value = useMemo(() => ({ text, set, clear }), [text, set, clear]);
  return <DescriptionContext.Provider value={value}>{children}</DescriptionContext.Provider>;
}

export function useDescription(): DescriptionContextValue {
  return useContext(DescriptionContext);
}

/** Spread the returned handlers on any element to publish its description. */
export function useDescriptionHandlers(description: string | undefined) {
  const { set, clear } = useDescription();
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
