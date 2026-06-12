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

import { hasDesktopBridge } from "../adapters/fileAdapter";
import { showUpdateToast } from "../providers/ToastProvider";

export function initPwaUpdates(): void {
  if (hasDesktopBridge()) return;
  if (!import.meta.env.PROD) return;
  if (!("serviceWorker" in navigator)) return;
  if (window.location.protocol === "file:") return;

  void navigator.serviceWorker.register("/sw.js").then((registration) => {
    // A waiting worker already exists (update found on a previous visit).
    if (registration.waiting) {
      promptForUpdate(registration.waiting);
    }

    registration.addEventListener("updatefound", () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          promptForUpdate(installing);
        }
      });
    });

    // Re-check for updates periodically while the tab stays open.
    window.setInterval(() => {
      void registration.update();
    }, 60 * 60 * 1000);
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
}

function promptForUpdate(worker: ServiceWorker): void {
  showUpdateToast(
    i18next.t("pwa.updateAvailable", { defaultValue: "A new version is available." }),
    i18next.t("pwa.reload", { defaultValue: "Reload" }),
    () => worker.postMessage({ type: "SKIP_WAITING" }),
  );
}
