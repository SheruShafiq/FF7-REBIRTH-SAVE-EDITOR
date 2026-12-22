import { useEffect } from "react";

import { isLayerOpen } from "../input/InputProvider";

const WAIT_MS = 3000;

/**
 * Moves the focus to the title of a page that was just opened, so a screen
 * reader says where you are and the arrow keys start on the new page.
 */
export function usePageFocus(pathname: string): void {
  useEffect(() => {
    const main = document.getElementById("main");
    if (!main) return undefined;

    function focusTitle(): boolean {
      const title = main!.querySelector<HTMLElement>("h1");
      if (!title) return false;
      // The page may already have put the focus on the field that was asked for.
      if (!isLayerOpen() && !main!.contains(document.activeElement)) {
        main!.scrollTop = 0;
        title.focus({ preventScroll: true });
      }
      return true;
    }

    if (focusTitle()) return undefined;
    const observer = new MutationObserver(() => { if (focusTitle()) observer.disconnect(); });
    observer.observe(main, { childList: true, subtree: true });
    const timer = window.setTimeout(() => observer.disconnect(), WAIT_MS);
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [pathname]);
}
