/**
 * Public analytics API for the app.
 *
 *   track("feature_used", { feature: "bulk_add" })   // typed by events.ts
 *   pageView(routeTemplate(pathname))
 *   getConsent() / setConsent() / subscribeConsent()
 *
 * All calls live in shared code and are silent no-ops unless this is the web
 * production build AND the user allowed analytics. On the desktop build the
 * adapter list is empty (see `createAdapters`), so there is no code path that
 * could send anything, whatever is in storage.
 */
import i18next from "i18next";

import type { AnalyticsAdapter } from "./adapter";
import { GA_MEASUREMENT_ID, isValidGaMeasurementId } from "./config";
import { CONSENT_STORAGE_KEY, createConsentStore, type ConsentChoice, type ConsentState } from "./consent";
import { createAnalytics, type AnalyticsEnv } from "./core";
import type { AnalyticsEventName, TrackArgs } from "./events";
import { createGa4Adapter } from "./ga4";
import type { RouteTemplate } from "./routes";

export type { ConsentChoice, ConsentState } from "./consent";
export type { AnalyticsEventName, CommandPaletteActionId, FeatureId, SaveLoadInput } from "./events";
export { toSaveLoadFailureCode } from "./events";
export { routeTemplate, type RouteTemplate } from "./routes";

/**
 * `import.meta.env.MODE` is replaced at build time, so for `--mode desktop`
 * this is the constant `false`: the GA adapter below is dead code there and
 * the bundler drops ga4.ts from the desktop bundle entirely (a build-time
 * check in vite.config.ts fails the desktop build if it ever is not).
 */
const IS_WEB_BUILD = import.meta.env.MODE === "web";

/** Adapters for a build mode. Exported for tests; only "web" can ever get one. */
export function createAdapters(mode: string, gaMeasurementId: string): AnalyticsAdapter[] {
  if (mode !== "web") return [];
  return isValidGaMeasurementId(gaMeasurementId) ? [createGa4Adapter(gaMeasurementId)] : [];
}

const adapters: AnalyticsAdapter[] = IS_WEB_BUILD ? createAdapters("web", GA_MEASUREMENT_ID) : [];

/** Running inside the Electron shell (the preload bridge is present). */
function hasDesktopBridge(): boolean {
  return typeof window !== "undefined" && Boolean(window.ff7Desktop);
}

/** True for the desktop app, however it was built or loaded. Used by the privacy text. */
export function isDesktopApp(): boolean {
  try {
    return import.meta.env.MODE === "desktop" || hasDesktopBridge() || window.location.protocol === "file:";
  } catch {
    return false;
  }
}

const env: AnalyticsEnv = {
  mode: import.meta.env.MODE,
  prod: import.meta.env.PROD,
  appVersion: typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "unknown",
  hasDesktopBridge,
  protocol: () => window.location.protocol,
  hostname: () => window.location.hostname,
  isAutomated: () => navigator.webdriver === true,
  locale: () => {
    const language = i18next.resolvedLanguage ?? i18next.language ?? "";
    return language.startsWith("ja") ? "ja" : language.startsWith("es") ? "es" : "en";
  },
  initialPath: () => window.location.pathname,
};

const consentStore = createConsentStore();
const analytics = createAnalytics({ env, adapters, consent: consentStore });

let listenersInstalled = false;

/** Call once at start-up, before the first render. Never throws. */
export function initAnalytics(): void {
  try {
    analytics.init();

    if (listenersInstalled || typeof window === "undefined") return;
    listenersInstalled = true;

    // Only the fact that something failed is reported: never the message,
    // the stack or the source URL (they can contain local file paths).
    const reportGlobalError = (): void => {
      analytics.track("app_error", { kind: "global", route: analytics.currentRoute() });
    };
    window.addEventListener("error", reportGlobalError);
    window.addEventListener("unhandledrejection", reportGlobalError);

    // A choice made in another tab applies here too (withdrawal above all).
    window.addEventListener("storage", (event) => {
      if (event.key === null || event.key === CONSENT_STORAGE_KEY) consentStore.refresh();
    });
  } catch {
    // Analytics must never break start-up.
  }
}

export function track<Name extends AnalyticsEventName>(name: Name, ...args: TrackArgs<Name>): void {
  analytics.track(name, ...args);
}

/** Reports the page the user is on, as a route template (see routeTemplate). */
export function pageView(template: RouteTemplate): void {
  analytics.pageView(template);
}

export function currentRouteTemplate(): RouteTemplate {
  return analytics.currentRoute();
}

/**
 * True when analytics could run in this build and browser if the user agrees.
 * The consent banner and the allow/decline controls only exist when it is.
 */
export function isAnalyticsAvailable(): boolean {
  return analytics.isAvailable();
}

export function getConsent(): ConsentState {
  return consentStore.get();
}

export function setConsent(choice: ConsentChoice): void {
  try {
    consentStore.set(choice);
  } catch {
    // Never throws into the UI.
  }
}

export function subscribeConsent(listener: (state: ConsentState) => void): () => void {
  return consentStore.subscribe(listener);
}

/** Name of the per-property Google Analytics cookie, for the privacy text. */
export function gaPropertyCookieName(): string {
  return isValidGaMeasurementId(GA_MEASUREMENT_ID) ? `_ga_${GA_MEASUREMENT_ID.slice(2)}` : "_ga_<ID>";
}
