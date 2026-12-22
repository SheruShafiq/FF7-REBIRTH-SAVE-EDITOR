/** Scrolling for the arrow keys, Page Up/Down and the controller. */

/** Nearest ancestor (or the element itself) that scrolls up and down. */
export function isScroller(el: Element): boolean {
  if (el.scrollHeight <= el.clientHeight + 1) return false;
  const overflow = getComputedStyle(el).overflowY;
  return overflow === "auto" || overflow === "scroll";
}

export function canScroll(el: Element, direction: number): boolean {
  if (!isScroller(el)) return false;
  return direction > 0
    ? el.scrollTop + el.clientHeight < el.scrollHeight - 1
    : el.scrollTop > 1;
}

/** Nearest scrolling ancestor of `el` that also contains `other`. */
export function sharedScroller(el: Element, other: Element): Element | null {
  for (let parent = el.parentElement; parent; parent = parent.parentElement) {
    if (isScroller(parent) && parent.contains(other)) return parent;
  }
  return null;
}

/** What should scroll for the focused element: something around it, or the main area of the layer. */
export function scrollTarget(scope: HTMLElement, from: Element | null, direction: number): Element | null {
  for (let el = from; el && scope.contains(el); el = el.parentElement) {
    if (canScroll(el, direction)) return el;
  }
  const main = scope.querySelectorAll(".rb-dialog__body, .rb-main, .rb-load, .rb-nav__scroll");
  return Array.from(main).find((el) => canScroll(el, direction)) ?? null;
}
