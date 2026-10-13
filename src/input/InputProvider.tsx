/* eslint-disable react-refresh/only-export-components -- provider modules co-locate their hooks/helpers (fast-refresh DX only). */
/**
 * Spatial input engine: keyboard arrows + Gamepad API drive a single semantic
 * input stream (up/down/left/right/confirm/back/...). Focus moves between any
 * elements marked with `data-nav` inside the topmost `data-nav-scope`.
 *
 * Components with horizontal value semantics (steppers, toggles, selects) set
 * `data-nav-adjust` — left/right then dispatches a `game-adjust` CustomEvent
 * ({ detail: { delta } }) on the focused element instead of moving focus.
 *
 * Back (Esc / pad B) dispatches a cancelable `game-back` CustomEvent on the
 * topmost scope so dialogs/pages can close themselves.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { playSfx } from "../sfx";

export type InputDevice = "pointer" | "keyboard" | "gamepad";

export type GameAction =
  | "up"
  | "down"
  | "left"
  | "right"
  | "confirm"
  | "back"
  | "tabPrev"
  | "tabNext"
  | "menu";

interface InputContextValue {
  device: InputDevice;
  gamepadConnected: boolean;
}

const InputContext = createContext<InputContextValue>({ device: "pointer", gamepadConnected: false });

export function useInputDevice(): InputContextValue {
  return useContext(InputContext);
}

export function dispatchGameAction(action: GameAction): void {
  handleAction(action);
}

/** Exported for tests: true when `el` is a control that owns typing/caret keys. */
export function isTextEntryElement(el: EventTarget | Element | null): boolean {
  return isTextEntry(el as Element | null);
}

/** Topmost navigation scope: last mounted [data-nav-scope] wins (dialogs portal later in DOM). */
function activeScope(): HTMLElement {
  const scopes = document.querySelectorAll<HTMLElement>("[data-nav-scope]");
  for (let i = scopes.length - 1; i >= 0; i--) {
    const scope = scopes[i];
    if (scope.offsetParent !== null || scope === document.body) return scope;
  }
  return document.body;
}

function navCandidates(scope: HTMLElement): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>("[data-nav]")).filter((el) => {
    if (el.getAttribute("aria-disabled") === "true" || (el as HTMLButtonElement).disabled) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

function focusedNavElement(scope: HTMLElement): HTMLElement | null {
  const el = document.activeElement as HTMLElement | null;
  if (el && scope.contains(el)) {
    const nav = el.closest<HTMLElement>("[data-nav]");
    if (nav) return nav;
  }
  return null;
}

/** Pick best candidate in `dir` using axis distance + orthogonal misalignment penalty. */
function spatialMove(dir: "up" | "down" | "left" | "right"): boolean {
  const scope = activeScope();
  const candidates = navCandidates(scope);
  if (!candidates.length) return false;

  const current = focusedNavElement(scope);
  if (!current) {
    focusNav(candidates[0]);
    return true;
  }

  const from = current.getBoundingClientRect();
  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    if (el === current) continue;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = cx - fromCx;
    const dy = cy - fromCy;

    let main: number;
    let cross: number;
    switch (dir) {
      case "up": main = -dy; cross = Math.abs(dx); break;
      case "down": main = dy; cross = Math.abs(dx); break;
      case "left": main = -dx; cross = Math.abs(dy); break;
      case "right": main = dx; cross = Math.abs(dy); break;
    }
    if (main <= 4) continue; // must actually be in that direction

    // Strongly prefer aligned elements (overlapping on the cross axis).
    const overlaps = dir === "up" || dir === "down"
      ? rect.right > from.left && rect.left < from.right
      : rect.bottom > from.top && rect.top < from.bottom;
    const score = main + cross * (overlaps ? 0.15 : 2.5);
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    focusNav(best);
    return true;
  }
  return false;
}

function focusNav(el: HTMLElement): void {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
  playSfx("nav");
}

function dispatchAdjust(el: HTMLElement, delta: number): void {
  el.dispatchEvent(new CustomEvent("game-adjust", { bubbles: false, detail: { delta } }));
}

/** Runs a semantic action. Returns true when it did something (so key events may be swallowed). */
function handleAction(action: GameAction): boolean {
  const scope = activeScope();
  const focused = focusedNavElement(scope);

  switch (action) {
    case "up":
    case "down":
      return spatialMove(action);
    case "left":
    case "right": {
      if (focused?.hasAttribute("data-nav-adjust")) {
        dispatchAdjust(focused, action === "right" ? 1 : -1);
        return true;
      }
      return spatialMove(action);
    }
    case "confirm": {
      if (focused) {
        focused.dispatchEvent(new CustomEvent("game-confirm", { bubbles: false }));
        focused.click();
        return true;
      }
      return false;
    }
    case "back": {
      const event = new CustomEvent("game-back", { bubbles: true, cancelable: true });
      (focused ?? scope).dispatchEvent(event);
      return true;
    }
    case "tabPrev":
    case "tabNext": {
      const event = new CustomEvent(action === "tabNext" ? "game-tab-next" : "game-tab-prev", { bubbles: true, cancelable: true });
      (focused ?? scope).dispatchEvent(event);
      return true;
    }
    case "menu":
      window.dispatchEvent(new CustomEvent("game-menu"));
      return true;
  }
}

const KEY_ACTIONS: Record<string, GameAction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  Escape: "back",
  PageUp: "tabPrev",
  PageDown: "tabNext",
};

function isTextEntry(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return type !== "checkbox" && type !== "radio" && type !== "button" && type !== "range";
  }
  return (el as HTMLElement).isContentEditable;
}

// Gamepad button indices (standard mapping)
const PAD_BUTTONS: Array<{ index: number; action: GameAction }> = [
  { index: 0, action: "confirm" },
  { index: 1, action: "back" },
  { index: 4, action: "tabPrev" },
  { index: 5, action: "tabNext" },
  { index: 9, action: "menu" },
  { index: 12, action: "up" },
  { index: 13, action: "down" },
  { index: 14, action: "left" },
  { index: 15, action: "right" },
];

const REPEATABLE: ReadonlySet<GameAction> = new Set(["up", "down", "left", "right"]);
const REPEAT_DELAY_MS = 340;
const REPEAT_INTERVAL_MS = 110;
const STICK_THRESHOLD = 0.55;

export function InputProvider({ children }: { children: ReactNode }) {
  const [device, setDevice] = useState<InputDevice>("pointer");
  const [gamepadConnected, setGamepadConnected] = useState(false);
  // Mirror of `device` for the long-lived listeners below; updated only inside
  // markDevice (never during render) so it stays in sync without a stale closure.
  const deviceRef = useRef<InputDevice>("pointer");

  useEffect(() => {
    function markDevice(next: InputDevice): void {
      if (deviceRef.current !== next) {
        deviceRef.current = next;
        setDevice(next);
      }
    }

    function onKeyDown(event: KeyboardEvent): void {
      markDevice("keyboard");
      // Leave browser/OS shortcuts alone (Alt+Left = back, Ctrl+arrows, Cmd+..., etc.).
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const action = KEY_ACTIONS[event.key];
      if (!action) return;
      // A handler (e.g. a field that already consumed Esc) may have claimed the key.
      if (event.defaultPrevented) return;
      // Check the event target as well as activeElement: a field may blur itself
      // while handling the key, leaving <body> focused by the time we run.
      const typing = isTextEntry(event.target as Element | null) || isTextEntry(document.activeElement);
      if (typing) {
        // Let inputs keep caret/scroll behavior for arrows and Page keys.
        if (action !== "back") return;
        const field = (event.target as HTMLInputElement | null) ?? (document.activeElement as HTMLInputElement | null);
        const hasText = typeof field?.value === "string" && field.value.length > 0;
        field?.blur?.();
        // Esc in a field with text just leaves the field; in an empty field it
        // also acts as Back, so a dialog with a search box closes in one press.
        if (hasText) return;
        if (handleAction(action)) event.preventDefault();
        return;
      }
      if (handleAction(action)) event.preventDefault();
    }

    function onPointer(): void {
      markDevice("pointer");
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointer, { passive: true });

    // --- Gamepad polling -------------------------------------------------
    let rafId = 0;
    const held = new Map<GameAction, { since: number; lastRepeat: number }>();

    function pollPads(now: number): void {
      const pads = navigator.getGamepads?.() ?? [];
      let connected = false;
      const active = new Set<GameAction>();

      for (const pad of pads) {
        if (!pad) continue;
        connected = true;
        for (const { index, action } of PAD_BUTTONS) {
          if (pad.buttons[index]?.pressed) active.add(action);
        }
        const [lx, ly] = [pad.axes[0] ?? 0, pad.axes[1] ?? 0];
        if (ly < -STICK_THRESHOLD) active.add("up");
        if (ly > STICK_THRESHOLD) active.add("down");
        if (lx < -STICK_THRESHOLD) active.add("left");
        if (lx > STICK_THRESHOLD) active.add("right");
      }

      setGamepadConnected((prev) => (prev === connected ? prev : connected));

      for (const action of active) {
        const state = held.get(action);
        if (!state) {
          held.set(action, { since: now, lastRepeat: now });
          markDevice("gamepad");
          handleAction(action);
        } else if (REPEATABLE.has(action)) {
          const elapsed = now - state.since;
          if (elapsed > REPEAT_DELAY_MS && now - state.lastRepeat > REPEAT_INTERVAL_MS) {
            state.lastRepeat = now;
            handleAction(action);
          }
        }
      }
      for (const action of [...held.keys()]) {
        if (!active.has(action)) held.delete(action);
      }

      rafId = requestAnimationFrame(pollPads);
    }
    rafId = requestAnimationFrame(pollPads);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointer);
      cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.inputDevice = device;
  }, [device]);

  return <InputContext.Provider value={{ device, gamepadConnected }}>{children}</InputContext.Provider>;
}
