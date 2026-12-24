/**
 * Analytics gatekeeper. Everything the app reports goes through here, and
 * nothing reaches an adapter unless ALL of these hold:
 *
 *  - this is the web production build (`vite build --mode web`), so never the
 *    desktop app, never `vite dev`, never the test runner;
 *  - the page is not running inside the Electron shell or from file://;
 *  - the page is on the public website, not on a preview deployment;
 *  - the browser is not automated (navigator.webdriver);
 *  - at least one adapter is configured;
 *  - the user's stored choice is "granted".
 *
 * Nothing is queued while consent is missing: events that happen before the
 * user allows analytics are simply not recorded. The public functions never
 * throw and do no I/O of their own.
 */
import type { AnalyticsAdapter, AnalyticsContext } from "./adapter";
import { ANALYTICS_HOSTNAME } from "./config";
import type { ConsentState, ConsentStore } from "./consent";
import { sanitizeEvent, type AnalyticsEventName, type CommonParams, type TrackArgs } from "./events";
import { isRouteTemplate, routeTemplate, UNKNOWN_ROUTE, type RouteTemplate } from "./routes";

/** Everything the gate reads from its surroundings, injectable so tests can simulate each build. */
export interface AnalyticsEnv {
  /** `import.meta.env.MODE`: "web" or "desktop" for builds, "development" / "test" otherwise. */
  mode: string;
  /** `import.meta.env.PROD` */
  prod: boolean;
  /** package.json version, injected at build time. */
  appVersion: string;
  hasDesktopBridge(): boolean;
  /** `window.location.protocol` */
  protocol(): string;
  /** `window.location.hostname` */
  hostname(): string;
  /** `navigator.webdriver` */
  isAutomated(): boolean;
  locale(): "en" | "ja" | "es";
  /** Router path at start-up, used until the first page view is reported. */
  initialPath(): string;
}

export interface Analytics {
  /** Starts consent handling and records the app open. Safe to call more than once. */
  init(): void;
  /** True when analytics could run here if the user agrees (drives the consent UI). */
  isAvailable(): boolean;
  track<Name extends AnalyticsEventName>(name: Name, ...args: TrackArgs<Name>): void;
  pageView(template: RouteTemplate): void;
  /** Template of the page the user is on. */
  currentRoute(): RouteTemplate;
}

/** A crash loop must not turn into an event flood. */
const MAX_ERROR_EVENTS_PER_LOAD = 5;
const APP_VERSION_PATTERN = /^[0-9A-Za-z.+-]{1,32}$/;

export function createAnalytics(deps: {
  env: AnalyticsEnv;
  adapters: readonly AnalyticsAdapter[];
  consent: ConsentStore;
}): Analytics {
  const { env, adapters, consent } = deps;

  let initialised = false;
  /** null until the first sync; afterwards whether the adapters are switched on. */
  let sending: boolean | null = null;
  let route: RouteTemplate | undefined;
  let appOpenPending = false;
  let pageViewPending = true;
  /** The router has reported a page. Before that, a page view can only come from start-up. */
  let routeReported = false;
  /** The page counted at start-up, before the router reported: its first report of the same
   * page is that same view, not a second one. */
  let countedAtStart: RouteTemplate | undefined;
  let errorEvents = 0;

  function isAvailable(): boolean {
    try {
      return (
        adapters.length > 0 &&
        env.mode === "web" &&
        env.prod === true &&
        !env.hasDesktopBridge() &&
        env.protocol() === "https:" &&
        env.hostname() === ANALYTICS_HOSTNAME &&
        !env.isAutomated()
      );
    } catch {
      return false;
    }
  }

  function consentState(): ConsentState {
    try {
      return consent.get();
    } catch {
      return "unset";
    }
  }

  function maySend(): boolean {
    return sending === true && isAvailable() && consentState() === "granted";
  }

  function currentRoute(): RouteTemplate {
    if (route === undefined) {
      try {
        route = routeTemplate(env.initialPath());
      } catch {
        route = UNKNOWN_ROUTE;
      }
    }
    return route;
  }

  function common(): CommonParams {
    let desktop = env.mode === "desktop";
    let locale: CommonParams["locale"] = "en";
    try {
      desktop ||= env.hasDesktopBridge() || env.protocol() === "file:";
      const reported = env.locale();
      locale = reported === "ja" || reported === "es" ? reported : "en";
    } catch {
      // Keep the defaults.
    }
    return {
      platform: desktop ? "desktop" : "web",
      app_version: APP_VERSION_PATTERN.test(env.appVersion) ? env.appVersion : "unknown",
      locale,
    };
  }

  function context(): AnalyticsContext {
    return { route: currentRoute(), common: common() };
  }

  function forEachAdapter(run: (adapter: AnalyticsAdapter) => void): void {
    for (const adapter of adapters) {
      try {
        run(adapter);
      } catch {
        // An adapter failure is never the app's problem.
      }
    }
  }

  function sendPageView(): void {
    pageViewPending = false;
    const ctx = context();
    forEachAdapter((adapter) => adapter.pageView(ctx));
  }

  function track<Name extends AnalyticsEventName>(name: Name, ...args: TrackArgs<Name>): void {
    try {
      if (!maySend()) return;
      const params = sanitizeEvent(name, args[0]);
      if (!params) return;
      if (name === "app_error" && ++errorEvents > MAX_ERROR_EVENTS_PER_LOAD) return;
      const ctx = context();
      forEachAdapter((adapter) => adapter.event(name, params, ctx));
    } catch {
      // Analytics must never break the app.
    }
  }

  /** Brings the adapters in line with the current consent. */
  function sync(): void {
    try {
      // Outside the web production build the adapters are never touched at all.
      if (!isAvailable()) {
        sending = false;
        return;
      }

      const granted = consentState() === "granted";
      if (granted && sending !== true) {
        sending = true;
        forEachAdapter((adapter) => adapter.enable());
        if (appOpenPending) {
          appOpenPending = false;
          track("app_open");
        }
        if (pageViewPending) {
          if (!routeReported) countedAtStart = currentRoute();
          sendPageView();
        }
      } else if (!granted && sending !== false) {
        sending = false;
        // The current page counts again if the user allows analytics later.
        pageViewPending = true;
        forEachAdapter((adapter) => adapter.disable());
      }
    } catch {
      sending = false;
    }
  }

  return {
    init() {
      if (initialised) return;
      initialised = true;
      appOpenPending = true;
      try {
        consent.subscribe(() => sync());
      } catch {
        // Without the subscription the choice applies from the next load.
      }
      sync();
    },
    isAvailable,
    track,
    pageView(template) {
      try {
        route = isRouteTemplate(template) ? template : UNKNOWN_ROUTE;
        const alreadyCounted = !routeReported && countedAtStart === route;
        routeReported = true;
        countedAtStart = undefined;
        if (alreadyCounted && !pageViewPending) return;
        if (maySend()) {
          sendPageView();
        } else {
          pageViewPending = true;
        }
      } catch {
        // Analytics must never break the app.
      }
    },
    currentRoute,
  };
}
