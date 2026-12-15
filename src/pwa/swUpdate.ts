/**
 * Manual service-worker registration with a prompt-style update flow.
 *
 * The old setup used registerType "autoUpdate", which silently swapped
 * caches and left users on stale HTML until a hard refresh. Now the new
 * worker WAITS (workbox prompt mode) and we surface a notistack toast with
 * a Reload action; accepting messages SKIP_WAITING and reloads once the
 * new worker takes control.
 */
import i18next from "i18next";
import { closeSnackbar, enqueueSnackbar } from "notistack";
import { createElement } from "react";

import { hasDesktopBridge } from "../adapters/fileAdapter";
import { track } from "../analytics";
import { playSfx } from "../sfx";

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const UPDATE_TOAST_KEY = "pwa-update";

/**
 * Registers the service worker and starts the hourly update check.
 * Returns a cleanup that stops the check; it also runs automatically when
 * the page is hidden for unload (and re-arms if the page is restored from
 * the back/forward cache).
 */
export function initPwaUpdates(): () => void {
  if (hasDesktopBridge()) return noop;
  if (!import.meta.env.PROD) return noop;
  if (!("serviceWorker" in navigator)) return noop;
  if (window.location.protocol === "file:") return noop;

  let intervalId: number | undefined;
  let registrationRef: ServiceWorkerRegistration | undefined;
  let promptedOnce = false;

  const checkForUpdate = (): void => {
    const registration = registrationRef;
    if (!registration) return;

    void registration.update().catch(() => {
      // Offline or transient network failure — try again next interval.
    });

    // Still waiting from an earlier check and the toast was dismissed or
    // dropped: bring it back (preventDuplicate keeps a visible one single).
    if (registration.waiting) {
      promptForUpdate(() => registration.waiting, promptedOnce);
      promptedOnce = true;
    }
  };

  const start = (): void => {
    if (intervalId !== undefined) return;
    intervalId = window.setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
  };

  const stop = (): void => {
    if (intervalId === undefined) return;
    window.clearInterval(intervalId);
    intervalId = undefined;
  };

  const onPageHide = (): void => stop();
  const onPageShow = (event: PageTransitionEvent): void => {
    if (event.persisted && registrationRef) start();
  };

  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("pageshow", onPageShow);

  void navigator.serviceWorker.register("/sw.js").then((registration) => {
    registrationRef = registration;

    // A waiting worker already exists (update found on a previous visit).
    if (registration.waiting) {
      promptForUpdate(() => registration.waiting, promptedOnce);
      promptedOnce = true;
    }

    registration.addEventListener("updatefound", () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          promptForUpdate(() => registration.waiting ?? installing, promptedOnce);
          promptedOnce = true;
        }
      });
    });

    // Re-check for updates periodically while the tab stays open.
    start();
  }).catch(() => {
    // Service worker unavailable (unsupported browser/private mode) — the app
    // still works, just without offline caching.
  });

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  return () => {
    stop();
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("pageshow", onPageShow);
  };
}

function noop(): void {
  // Nothing was started, so there is nothing to clean up.
}

function promptForUpdate(getWorker: () => ServiceWorker | null | undefined, quiet = false): void {
  if (!quiet) {
    playSfx("achievement");
    track("update_prompt", { action: "shown" });
  }

  enqueueSnackbar(i18next.t("pwa.updateAvailable", { defaultValue: "A new version is available." }), {
    key: UPDATE_TOAST_KEY,
    variant: "rebirth",
    rebirthVariant: "achievement",
    persist: true,
    preventDuplicate: true,
    action: (id) => createElement(
      "button",
      {
        type: "button",
        className: "rb-btn rb-btn--primary rb-btn--sm",
        onClick: () => {
          closeSnackbar(id);
          track("update_prompt", { action: "reload" });
          getWorker()?.postMessage({ type: "SKIP_WAITING" });
        },
      },
      i18next.t("pwa.reload", { defaultValue: "Reload" }),
    ),
  });
}
