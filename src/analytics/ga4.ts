/**
 * Google Analytics 4 adapter (WEB build only; index.ts never constructs it for
 * the desktop build, so it is tree-shaken out of that bundle).
 *
 * Consent Mode v2, "basic" implementation: gtag.js is not loaded at all until
 * the user allows analytics. This module has no import-time side effects.
 *
 *  enable()   consent default (all denied) -> update analytics_storage granted
 *             -> config (no automatic page view, no ad features) -> load gtag.js
 *  disable()  window["ga-disable-<ID>"] = true, consent back to denied, delete
 *             the _ga* cookies, and stop accepting events.
 *
 * Every hit carries an explicit, sanitised `page_location` (origin + route
 * template + utm_* only), so the real URL, its dialog parameters and hash are
 * never reported.
 */
import type { AnalyticsAdapter, AnalyticsContext } from "./adapter";
import { isValidGaMeasurementId } from "./config";
import { buildPageLocation, sanitizeReferrer } from "./routes";

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

export const GTAG_SCRIPT_URL = "https://www.googletagmanager.com/gtag/js";
export const GA4_SCRIPT_MARKER = "ga4";

/** 395 days: the 13 months stated in the privacy text. */
export const GA_COOKIE_MAX_AGE_SECONDS = 34_128_000;

export const GA_CONSENT_DENIED = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
} as const;

export const GA_CONFIG = {
  send_page_view: false,
  allow_google_signals: false,
  allow_ad_personalization_signals: false,
  cookie_expires: GA_COOKIE_MAX_AGE_SECONDS,
  // Otherwise every visit would start the 13 months again.
  cookie_update: false,
  cookie_flags: "SameSite=Lax;Secure",
} as const;

const GA_COOKIE_NAME = /^(_ga|_gid$)/;

function disableFlag(measurementId: string): string {
  return `ga-disable-${measurementId}`;
}

/** Removes Google Analytics cookies for this host and every parent domain they could be set on. */
export function deleteGaCookies(doc: Document, hostname: string): void {
  let names: string[];
  try {
    names = doc.cookie
      .split(";")
      .map((entry) => entry.split("=")[0].trim())
      .filter((name) => GA_COOKIE_NAME.test(name));
  } catch {
    return;
  }
  if (names.length === 0) return;

  const labels = hostname.split(".").filter(Boolean);
  const domains: Array<string | undefined> = [undefined];
  // a.b.example.com -> a.b.example.com, b.example.com, example.com (never the bare TLD).
  for (let index = 0; index < Math.max(labels.length - 1, 1); index += 1) {
    const domain = labels.slice(index).join(".");
    if (domain) domains.push(domain, `.${domain}`);
  }

  for (const name of names) {
    for (const domain of domains) {
      try {
        doc.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=/${domain ? `; domain=${domain}` : ""}`;
      } catch {
        // Cookies unavailable: nothing to delete.
      }
    }
  }
}

export function createGa4Adapter(measurementId: string): AnalyticsAdapter {
  const valid = isValidGaMeasurementId(measurementId);
  /** gtag has been configured and gtag.js requested (once per page load). */
  let configured = false;
  /** Consent is currently granted. */
  let active = false;

  function setDisabledFlag(disabled: boolean): void {
    (window as unknown as Record<string, unknown>)[disableFlag(measurementId)] = disabled;
  }

  function ensureGtag(): Gtag {
    const dataLayer = (window.dataLayer ??= []);
    if (typeof window.gtag !== "function") {
      window.gtag = function gtag() {
        // gtag.js only understands the Arguments object itself, not an array copy.
        // eslint-disable-next-line prefer-rest-params
        dataLayer.push(arguments);
      };
    }
    return window.gtag;
  }

  function injectScript(): void {
    if (document.querySelector(`script[data-analytics="${GA4_SCRIPT_MARKER}"]`)) return;
    const script = document.createElement("script");
    script.async = true;
    script.src = `${GTAG_SCRIPT_URL}?id=${encodeURIComponent(measurementId)}`;
    script.dataset.analytics = GA4_SCRIPT_MARKER;
    document.head.appendChild(script);
  }

  /**
   * Sets the page for everything gtag sends on its own (engagement pings) and
   * returns it so each event can also carry it explicitly.
   */
  function setPage(gtag: Gtag, context: AnalyticsContext): string {
    const pageLocation = buildPageLocation(window.location.origin, context.route, window.location.search);
    const referrer = sanitizeReferrer(document.referrer);
    gtag("set", { page_location: pageLocation, ...(referrer ? { page_referrer: referrer } : {}) });
    return pageLocation;
  }

  return {
    id: "ga4",

    enable() {
      if (!valid || active) return;
      active = true;
      setDisabledFlag(false);
      const gtag = ensureGtag();

      if (configured) {
        gtag("consent", "update", { analytics_storage: "granted" });
        return;
      }

      configured = true;
      gtag("consent", "default", { ...GA_CONSENT_DENIED });
      gtag("consent", "update", { analytics_storage: "granted" });
      gtag("js", new Date());
      gtag("config", measurementId, { ...GA_CONFIG });
      injectScript();
    },

    disable() {
      if (!valid) return;
      active = false;
      // First the kill switch, so nothing is sent while consent is being withdrawn.
      setDisabledFlag(true);
      if (configured && typeof window.gtag === "function") {
        window.gtag("consent", "update", { analytics_storage: "denied" });
      }
      deleteGaCookies(document, window.location.hostname);
    },

    event(name, params, context) {
      if (!active) return;
      const gtag = ensureGtag();
      const pageLocation = setPage(gtag, context);
      gtag("event", name, { ...params, ...context.common, page_location: pageLocation });
    },

    pageView(context) {
      if (!active) return;
      const gtag = ensureGtag();
      const pageLocation = setPage(gtag, context);
      gtag("event", "page_view", { ...context.common, page_location: pageLocation });
    },
  };
}
