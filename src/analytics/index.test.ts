/**
 * The real analytics singleton as the app imports it. Under vitest the build
 * mode is "test", which stands in for every non-web build: the adapter list
 * is empty, so nothing can be injected or sent whatever is in storage.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMemoryStorage } from "../test/memoryStorage";
import { GA_MEASUREMENT_ID, isValidGaMeasurementId } from "./config";
import { CONSENT_STORAGE_KEY, CONSENT_VERSION } from "./consent";
import {
  currentRouteTemplate,
  gaPropertyCookieName,
  getConsent,
  initAnalytics,
  isAnalyticsAvailable,
  pageView,
  routeTemplate,
  setConsent,
  subscribeConsent,
  track,
} from "./index";

function analyticsScripts(): Element[] {
  return Array.from(document.querySelectorAll("script")).filter(
    (script) => script.src.includes("google") || script.dataset.analytics !== undefined,
  );
}

beforeEach(() => {
  vi.stubGlobal("localStorage", createMemoryStorage());
  window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ v: CONSENT_VERSION, choice: "granted", ts: Date.now() }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("analytics singleton outside the web production build", () => {
  it("is unavailable, so the consent banner never shows", () => {
    expect(import.meta.env.MODE).not.toBe("web");
    expect(isAnalyticsAvailable()).toBe(false);
  });

  it("never injects or sends, even with consent stored as granted", () => {
    initAnalytics();
    setConsent("granted");
    track("app_open");
    track("feature_used", { feature: "bulk_add" });
    track("save_export", { mode: "save", warned: false });
    pageView(routeTemplate("/home"));
    window.dispatchEvent(new Event("error"));

    expect(getConsent()).toBe("granted");
    expect(analyticsScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(window.gtag).toBeUndefined();
    expect(document.cookie).toBe("");
  });

  it("never throws, whatever it is given", () => {
    expect(() => {
      initAnalytics();
      initAnalytics();
      // @ts-expect-error deliberately wrong shapes
      track("not_an_event", { anything: 1 });
      // @ts-expect-error deliberately wrong shapes
      track(null);
      // @ts-expect-error deliberately wrong shapes
      pageView(undefined);
      // @ts-expect-error deliberately wrong shapes
      setConsent("maybe");
      currentRouteTemplate();
    }).not.toThrow();
  });

  it("exposes the consent choice to subscribers", () => {
    const seen: string[] = [];
    const unsubscribe = subscribeConsent((state) => seen.push(state));

    setConsent("denied");
    setConsent("granted");
    unsubscribe();
    setConsent("denied");

    expect(seen).toEqual(["denied", "granted"]);
  });
});

describe("analytics configuration", () => {
  it("has a measurement id that is either empty (inert) or a real GA4 id", () => {
    expect(GA_MEASUREMENT_ID === "" || isValidGaMeasurementId(GA_MEASUREMENT_ID)).toBe(true);
  });

  it("only accepts the GA4 id shape", () => {
    expect(isValidGaMeasurementId("G-ABC123DEF4")).toBe(true);
    expect(isValidGaMeasurementId("")).toBe(false);
    expect(isValidGaMeasurementId("UA-12345-1")).toBe(false);
    expect(isValidGaMeasurementId("G-abc")).toBe(false);
    expect(isValidGaMeasurementId("G-ABC123&l=x")).toBe(false);
    expect(isValidGaMeasurementId("G-ABC123\"><script>")).toBe(false);
    expect(isValidGaMeasurementId(undefined)).toBe(false);
  });

  it("names the property cookie for the privacy text", () => {
    expect(gaPropertyCookieName()).toBe(GA_MEASUREMENT_ID ? `_ga_${GA_MEASUREMENT_ID.slice(2)}` : "_ga_<ID>");
  });

  it("injects the package.json version at build time", () => {
    const pkg = JSON.parse(readFileSync(path.resolve(process.cwd(), "package.json"), "utf8")) as { version: string };
    expect(__APP_VERSION__).toBe(pkg.version);
  });
});
