/* eslint-disable react-refresh/only-export-components -- provider modules co-locate their hooks/helpers (fast-refresh DX only). */
/**
 * Spatial input engine: keyboard arrows + Gamepad API drive a single semantic
 * input stream (up/down/left/right/confirm/back/...). Focus moves between any
 * elements marked with `data-nav` inside the topmost `data-nav-scope`.
 *
 * Number rows set `data-nav-adjust`: left/right then dispatches a `game-adjust`
 * CustomEvent ({ detail: { delta, heldMs } }) on the focused element instead of
 * moving focus. Everything else changes on confirm only.
 *
 * Back (Esc / pad B) dispatches a cancelable `game-back` CustomEvent on the
 * topmost scope so dialogs/pages can close themselves. Where there is nothing to
 * focus, up/down scroll the page, so long read-only pages can be read too.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { playSfx } from "../sfx";
import { PAD_BUTTONS, padStyleFromId, type PadButtonAction, type PadStyle } from "./padButtons";
import { canScroll, scrollTarget, sharedScroller } from "./scroll";

export type InputDevice = "pointer" | "keyboard" | "gamepad";

export type GameAction = PadButtonAction | "pageUp" | "pageDown";

interface InputContextValue {
  device: InputDevice;
  gamepadConnected: boolean;
  /** Decides which button symbols the hints show. */
  padStyle: PadStyle;
}

const InputContext = createContext<InputContextValue>({ device: "pointer", gamepadConnected: false, padStyle: "xbox" });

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

/** True for elements that are really on the page (position: fixed layers included). */
function isShown(el: HTMLElement): boolean {
  if (el.closest("[inert]")) return false;
  if (typeof el.checkVisibility === "function") return el.checkVisibility({ visibilityProperty: true });
  const style = getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden";
}

/** Topmost navigation scope: last mounted [data-nav-scope] wins (dialogs portal later in DOM). */
function activeScope(): HTMLElement {
  const scopes = Array.from(document.querySelectorAll<HTMLElement>("[data-nav-scope]"));
  return scopes.reverse().find(isShown) ?? document.body;
}

/** True while a dialog, dropdown or the open menu lies on top of the page. */
export function isLayerOpen(): boolean {
  return activeScope() !== document.body;
}

function navCandidates(scope: HTMLElement): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>("[data-nav]")).filter((el) => {
    if (el.getAttribute("aria-disabled") === "true" || (el as HTMLButtonElement).disabled) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && isShown(el);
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

/** The focused element, also when it is only a place to start from, such as a page title. */
function startElement(scope: HTMLElement): HTMLElement | null {
  const el = document.activeElement as HTMLElement | null;
  return focusedNavElement(scope) ?? (el && el !== document.body && el !== scope && scope.contains(el) ? el : null);
}

type Direction = "up" | "down" | "left" | "right";

const REGIONS = ".rb-topbar, .rb-nav, .rb-main, .rb-dialog__head, .rb-dialog__body, .rb-dialog__actions";

function regionOf(el: Element): Element | null {
  return el.closest(REGIONS);
}

function overlapsX(a: DOMRect, b: DOMRect): boolean {
  return a.right > b.left && a.left < b.right;
}

/** Best candidate in `dir`, by distance plus a penalty for being out of line. */
function nearest(from: DOMRect, dir: Direction, candidates: HTMLElement[]): HTMLElement | null {
  const vertical = dir === "up" || dir === "down";
  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    const dx = rect.left + rect.width / 2 - fromCx;
    const dy = rect.top + rect.height / 2 - fromCy;
    const main = vertical ? (dir === "down" ? dy : -dy) : (dir === "right" ? dx : -dx);
    const cross = Math.abs(vertical ? dx : dy);
    if (main <= 4) continue; // must actually be in that direction

    // Strongly prefer aligned elements (overlapping on the cross axis).
    const overlaps = vertical ? overlapsX(rect, from) : rect.bottom > from.top && rect.top < from.bottom;
    const score = main + cross * (overlaps ? 0.15 : 2.5);
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

const SCROLL_STEP = 0.4;
const PAGE_STEP = 0.9;

function scrollLayer(scope: HTMLElement, direction: 1 | -1, amount: number): boolean {
  const target = scrollTarget(scope, startElement(scope), direction);
  if (!target) return false;
  target.scrollBy({ top: direction * target.clientHeight * amount });
  return true;
}

/** True when `el` lies so far outside the visible part that jumping there would skip text. */
function isFarAway(el: HTMLElement, from: HTMLElement, direction: 1 | -1): boolean {
  const view = sharedScroller(el, from)?.getBoundingClientRect();
  if (!view) return false;
  const rect = el.getBoundingClientRect();
  const distance = direction > 0 ? rect.top - view.bottom : view.top - rect.bottom;
  return distance > view.height * SCROLL_STEP;
}

/** Where a vertical move starts: the focused control, or the edge of the view when it is scrolled away. */
function verticalOrigin(current: HTMLElement, scroller: Element | null): DOMRect {
  const rect = current.getBoundingClientRect();
  const view = scroller?.getBoundingClientRect();
  if (!view || (rect.bottom > view.top && rect.top < view.bottom)) return rect;
  return new DOMRect(rect.left, rect.bottom <= view.top ? view.top - rect.height : view.bottom, rect.width, rect.height);
}

function moveVertical(scope: HTMLElement, current: HTMLElement, dir: "up" | "down", candidates: HTMLElement[]): boolean {
  const direction = dir === "down" ? 1 : -1;
  // A focused text block (a list of changes) scrolls first.
  if (canScroll(current, direction)) return scrollLayer(scope, direction, SCROLL_STEP);

  const region = regionOf(current);
  const scroller = scrollTarget(scope, current, direction) ?? scrollTarget(scope, current, -direction);
  const holdsCurrent = scroller?.contains(current) ? scroller : null;
  const from = verticalOrigin(current, holdsCurrent);
  const inRegion = nearest(from, dir, candidates.filter((el) => regionOf(el) === region));
  if (inRegion && !isFarAway(inRegion, current, direction)) {
    focusNav(inRegion);
    return true;
  }

  if (holdsCurrent && canScroll(holdsCurrent, direction)) return scrollLayer(scope, direction, SCROLL_STEP);

  // Leave the column only for something above or below it, never for the column next to it.
  const column = region?.getBoundingClientRect();
  const outside = nearest(from, dir, candidates.filter((el) => {
    const other = regionOf(el);
    return other !== region && (!column || !other || overlapsX(other.getBoundingClientRect(), column));
  }));
  if (outside) {
    focusNav(outside);
    return true;
  }
  return scrollLayer(scope, direction, SCROLL_STEP);
}

function spatialMove(dir: Direction): boolean {
  const scope = activeScope();
  const start = startElement(scope);
  const candidates = navCandidates(scope).filter((el) => el !== start);

  if (!start) {
    // Nothing is focused yet: start on the page itself, on something that can be seen.
    const inMain = candidates.filter((el) => el.closest(".rb-main, .rb-load"));
    const first = inMain.find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= window.innerHeight;
    });
    const target = first ?? (inMain.length ? undefined : candidates[0]);
    if (target) {
      focusNav(target);
      return true;
    }
    return dir === "up" || dir === "down" ? scrollLayer(scope, dir === "down" ? 1 : -1, SCROLL_STEP) : false;
  }

  if (dir === "up" || dir === "down") return moveVertical(scope, start, dir, candidates);

  const from = start.getBoundingClientRect();
  const region = regionOf(start);
  const beside = candidates.filter((el) => {
    const rect = el.getBoundingClientRect();
    return regionOf(el) === region && rect.bottom > from.top && rect.top < from.bottom;
  });
  const best = nearest(from, dir, beside) ?? nearest(from, dir, candidates);
  if (!best) return false;
  focusNav(best);
  return true;
}

function focusNav(el: HTMLElement): void {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
  playSfx("nav");
}

/** Runs a semantic action. Returns true when it did something (so key events may be swallowed). */
function handleAction(action: GameAction, heldMs = 0): boolean {
  const scope = activeScope();
  const focused = focusedNavElement(scope);

  switch (action) {
    case "up":
    case "down":
      return spatialMove(action);
    case "left":
    case "right": {
      if (focused?.hasAttribute("data-nav-adjust")) {
        focused.dispatchEvent(new CustomEvent("game-adjust", { bubbles: false, detail: { delta: action === "right" ? 1 : -1, heldMs } }));
        return true;
      }
      return spatialMove(action);
    }
    case "pageUp":
      return scrollLayer(scope, -1, PAGE_STEP);
    case "pageDown":
      return scrollLayer(scope, 1, PAGE_STEP);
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
    // The rest belongs to the page and must not reach it through an open dialog.
    case "tabPrev":
    case "tabNext":
      if (scope !== document.body) return false;
      window.dispatchEvent(new CustomEvent(action === "tabNext" ? "game-tab-next" : "game-tab-prev"));
      return true;
    case "menu":
    case "search":
      if (scope !== document.body) return false;
      window.dispatchEvent(new CustomEvent("game-menu"));
      return true;
    case "save":
      if (scope !== document.body) return false;
      window.dispatchEvent(new CustomEvent("game-save"));
      return true;
  }
}

const KEY_ACTIONS: Record<string, GameAction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  Escape: "back",
  PageUp: "pageUp",
  PageDown: "pageDown",
};

/** Alt + Page Up/Down switches sections; without Alt these keys scroll, as everywhere else. */
const ALT_KEY_ACTIONS: Record<string, GameAction> = {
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

const REPEATABLE: ReadonlySet<GameAction> = new Set(["up", "down", "left", "right"]);
const REPEAT_DELAY_MS = 340;
const REPEAT_INTERVAL_MS = 110;
const STICK_THRESHOLD = 0.55;
const SCROLL_STICK_THRESHOLD = 0.2;
const SCROLL_STICK_SPEED = 1.4; // pixels per millisecond at full tilt

export function InputProvider({ children }: { children: ReactNode }) {
  const [device, setDevice] = useState<InputDevice>("pointer");
  const [gamepadConnected, setGamepadConnected] = useState(false);
  const [padStyle, setPadStyle] = useState<PadStyle>("xbox");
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

    /** When the current key went down; key repeat keeps it. */
    let keyDownSince = 0;

    // A held Enter or Space must not press the same button again and again.
    function onKeyRepeat(event: KeyboardEvent): void {
      if (!event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
      const target = event.target as Element | null;
      if (event.key === " " ? isTextEntry(target) : target?.tagName === "TEXTAREA") return;
      if (!target?.closest("button, a, input, [data-nav], [role='button'], [role='switch']")) return;
      event.preventDefault();
      event.stopPropagation();
    }

    function onKeyDown(event: KeyboardEvent): void {
      markDevice("keyboard");
      if (!event.repeat) keyDownSince = event.timeStamp;
      if (event.altKey && !event.ctrlKey && !event.metaKey && ALT_KEY_ACTIONS[event.key] && !event.defaultPrevented) {
        if (handleAction(ALT_KEY_ACTIONS[event.key])) event.preventDefault();
        return;
      }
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
        // Up and down leave a one-line field; it keeps every other key.
        if ((action === "up" || action === "down") && (event.target as Element | null)?.tagName === "INPUT") {
          if (handleAction(action, 0)) event.preventDefault();
          return;
        }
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
      if (handleAction(action, event.repeat ? event.timeStamp - keyDownSince : 0)) event.preventDefault();
    }

    function onPointer(): void {
      markDevice("pointer");
    }

    window.addEventListener("keydown", onKeyRepeat, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointer, { passive: true });

    // --- Gamepad polling -------------------------------------------------
    let rafId = 0;
    const held = new Map<GameAction, { since: number; lastRepeat: number }>();

    let previousFrame = 0;
    // Buttons that were already down when the window got the focus belong to the
    // game (or another window); they count again after one full release.
    let waitForRelease = false;

    function pollPads(now: number): void {
      rafId = requestAnimationFrame(pollPads);
      const frameMs = Math.min(50, now - previousFrame);
      previousFrame = now;

      if (!document.hasFocus()) {
        held.clear();
        waitForRelease = true;
        return;
      }

      const pads = Array.from(navigator.getGamepads?.() ?? []).filter((pad): pad is Gamepad => pad !== null);
      const active = new Set<GameAction>();
      let scroll = 0;

      for (const pad of pads) {
        for (const { index, action } of PAD_BUTTONS) {
          if (pad.buttons[index]?.pressed) active.add(action);
        }
        const [lx = 0, ly = 0, , ry = 0] = pad.axes;
        if (ly < -STICK_THRESHOLD) active.add("up");
        if (ly > STICK_THRESHOLD) active.add("down");
        if (lx < -STICK_THRESHOLD) active.add("left");
        if (lx > STICK_THRESHOLD) active.add("right");
        if (Math.abs(ry) > SCROLL_STICK_THRESHOLD) scroll = ry;
      }

      setGamepadConnected(pads.length > 0);

      if (waitForRelease) {
        if (active.size > 0) return;
        waitForRelease = false;
      }

      if (active.size > 0 || scroll) {
        markDevice("gamepad");
        const inUse = pads.find((pad) => pad.buttons.some((button) => button?.pressed)) ?? pads[0];
        setPadStyle(padStyleFromId(inUse.id ?? ""));
      }

      if (scroll) {
        const scope = activeScope();
        scrollTarget(scope, startElement(scope), Math.sign(scroll))?.scrollBy({ top: scroll * frameMs * SCROLL_STICK_SPEED });
      }

      for (const action of active) {
        const state = held.get(action);
        if (!state) {
          held.set(action, { since: now, lastRepeat: now });
          handleAction(action);
        } else if (REPEATABLE.has(action)) {
          const elapsed = now - state.since;
          if (elapsed > REPEAT_DELAY_MS && now - state.lastRepeat > REPEAT_INTERVAL_MS) {
            state.lastRepeat = now;
            handleAction(action, elapsed);
          }
        }
      }
      for (const action of [...held.keys()]) {
        if (!active.has(action)) held.delete(action);
      }
    }
    rafId = requestAnimationFrame(pollPads);

    return () => {
      window.removeEventListener("keydown", onKeyRepeat, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointer);
      cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.inputDevice = device;
  }, [device]);

  const value = useMemo(() => ({ device, gamepadConnected, padStyle }), [device, gamepadConnected, padStyle]);
  return <InputContext.Provider value={value}>{children}</InputContext.Provider>;
}
