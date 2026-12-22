/**
 * End-to-end behaviour of the analytics gate (core.ts) with the real Google
 * Analytics adapter (ga4.ts) under jsdom. jsdom never fetches the injected
 * script, so "sent" is observed as what lands in window.dataLayer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMemoryStorage } from "../test/memoryStorage";
import type { AnalyticsAdapter } from "./adapter";
import { CONSENT_STORAGE_KEY, CONSENT_VERSION, createConsentStore, type ConsentStore } from "./consent";
import { createAnalytics, type AnalyticsEnv } from "./core";
import { GA_CONFIG, GA_CONSENT_DENIED, createGa4Adapter } from "./ga4";
import { createAdapters } from "./index";
import { routeTemplate } from "./routes";

const GA_ID = "G-TEST12345";
const DISABLE_FLAG = `ga-disable-${GA_ID}`;

function env(overrides: Partial<AnalyticsEnv> = {}): AnalyticsEnv {
  return {
    mode: "web",
    prod: true,
    appVersion: "1.3.0",
    hasDesktopBridge: () => false,
    protocol: () => "https:",
    hostname: () => "ff-7-rebirth-save-editor.vercel.app",
    isAutomated: () => false,
    locale: () => "en",
    initialPath: () => "/",
    ...overrides,
  };
}

function storeConsent(choice: "granted" | "denied"): void {
  window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ v: CONSENT_VERSION, choice, ts: Date.now() }));
}

function gaScripts(): HTMLScriptElement[] {
  return Array.from(document.querySelectorAll<HTMLScriptElement>("script")).filter(
    (script) => script.src.includes("googletagmanager") || script.dataset.analytics !== undefined,
  );
}

/** Everything pushed through gtag(), as plain arrays. */
function sent(): unknown[][] {
  return (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
}

function sentEvents(): Array<{ name: string; params: Record<string, unknown> }> {
  return sent()
    .filter((entry) => entry[0] === "event")
    .map((entry) => ({ name: entry[1] as string, params: entry[2] as Record<string, unknown> }));
}

function disableFlag(): unknown {
  return (window as unknown as Record<string, unknown>)[DISABLE_FLAG];
}

function cookieNames(): string[] {
  return document.cookie
    .split(";")
    .map((entry) => entry.split("=")[0].trim())
    .filter(Boolean);
}

function spyAdapter(): AnalyticsAdapter & { calls: string[] } {
  const calls: string[] = [];
  return {
    id: "spy",
    calls,
    enable: () => void calls.push("enable"),
    disable: () => void calls.push("disable"),
    event: (name) => void calls.push(`event:${name}`),
    pageView: (context) => void calls.push(`pageView:${context.route}`),
  };
}

function resetBrowser(): void {
  for (const script of gaScripts()) script.remove();
  delete window.dataLayer;
  delete window.gtag;
  delete (window as unknown as Record<string, unknown>)[DISABLE_FLAG];
  window.localStorage.clear();
  for (const name of cookieNames()) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  window.history.replaceState(null, "", "/");
}

beforeEach(() => {
  vi.stubGlobal("localStorage", createMemoryStorage());
  resetBrowser();
});

afterEach(() => {
  resetBrowser();
  vi.unstubAllGlobals();
});

describe("web build, the first page of a load", () => {
  const pageViews = (calls: string[]) => calls.filter((call) => call.startsWith("pageView:"));

  it("is counted once for a returning visitor who already accepted", () => {
    const consent = createConsentStore();
    consent.set("granted");
    const spy = spyAdapter();
    const analytics = createAnalytics({ env: env(), adapters: [spy], consent });

    analytics.init();
    const first = analytics.currentRoute();
    // The router's first report is the page that start-up already counted.
    analytics.pageView(first);
    expect(pageViews(spy.calls)).toEqual([`pageView:${first}`]);

    analytics.pageView(routeTemplate("/inventory"));
    analytics.pageView(first);
    expect(pageViews(spy.calls)).toEqual([`pageView:${first}`, "pageView:/inventory", `pageView:${first}`]);
  });

  it("is counted once when consent comes after the router", () => {
    const consent = createConsentStore();
    const spy = spyAdapter();
    const analytics = createAnalytics({ env: env(), adapters: [spy], consent });

    analytics.init();
    analytics.pageView(routeTemplate("/home"));
    consent.set("granted");

    expect(pageViews(spy.calls)).toEqual(["pageView:/home"]);
  });
});

describe("web build, before the user has chosen", () => {
  it("injects nothing and sends nothing", () => {
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent: createConsentStore() });

    analytics.init();
    analytics.track("feature_used", { feature: "bulk_add" });
    analytics.pageView(routeTemplate("/inventory"));
    analytics.track("app_error", { kind: "global", route: analytics.currentRoute() });

    expect(analytics.isAvailable()).toBe(true);
    expect(gaScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(window.gtag).toBeUndefined();
    expect(cookieNames()).toEqual([]);
  });

  it("stays silent after an explicit decline too", () => {
    const consent = createConsentStore();
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent });

    analytics.init();
    consent.set("denied");
    analytics.track("save_load_ok", { input: "picker" });
    analytics.pageView(routeTemplate("/home"));

    expect(gaScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(disableFlag()).toBe(true);
  });

  it("does not replay what happened before consent", () => {
    const consent = createConsentStore();
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent });

    analytics.init();
    analytics.track("save_load_ok", { input: "drop" });
    analytics.track("feature_used", { feature: "preset_apply" });
    consent.set("granted");

    // Only the app open and the page the user is on now; the earlier events are gone.
    expect(sentEvents().map((event) => event.name)).toEqual(["app_open", "page_view"]);
  });
});

describe("web build, after the user allows analytics", () => {
  it("sets consent defaults before config, then loads gtag.js once", () => {
    const consent = createConsentStore();
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent });

    analytics.init();
    consent.set("granted");

    const commands = sent();
    expect(commands[0]).toEqual(["consent", "default", GA_CONSENT_DENIED]);
    expect(commands[0][2]).toEqual({
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "denied",
    });
    expect(commands[1]).toEqual(["consent", "update", { analytics_storage: "granted" }]);
    expect(commands[2][0]).toBe("js");
    expect(commands[3]).toEqual(["config", GA_ID, GA_CONFIG]);
    expect(commands[3][2]).toEqual({
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: 34128000,
      cookie_update: false,
      cookie_flags: "SameSite=Lax;Secure",
    });

    const scripts = gaScripts();
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe(`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`);
    expect(scripts[0].async).toBe(true);
    expect(disableFlag()).toBe(false);
    // gtag.js needs the Arguments object itself in the data layer.
    expect(Object.prototype.toString.call(window.dataLayer![0])).toBe("[object Arguments]");
  });

  it("starts straight away when consent was given on an earlier visit", () => {
    storeConsent("granted");
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent: createConsentStore() });

    analytics.init();

    expect(gaScripts()).toHaveLength(1);
    expect(sentEvents().map((event) => event.name)).toEqual(["app_open", "page_view"]);
  });

  it("sends app_open once and adds platform, app_version and locale to every event", () => {
    storeConsent("granted");
    const analytics = createAnalytics({
      env: env({ locale: () => "ja" }),
      adapters: [createGa4Adapter(GA_ID)],
      consent: createConsentStore(),
    });

    analytics.init();
    analytics.init();
    analytics.track("feature_used", { feature: "loadout_apply" });
    analytics.track("save_export", { mode: "save", warned: false });

    const events = sentEvents();
    expect(events.filter((event) => event.name === "app_open")).toHaveLength(1);
    for (const event of events) {
      expect(event.params).toMatchObject({ platform: "web", app_version: "1.3.0", locale: "ja" });
    }
    expect(events.find((event) => event.name === "feature_used")!.params).toEqual({
      feature: "loadout_apply",
      platform: "web",
      app_version: "1.3.0",
      locale: "ja",
      page_location: `${window.location.origin}/`,
    });
    expect(events.find((event) => event.name === "save_export")!.params).toMatchObject({ mode: "save", warned: false });
  });

  it("reports page views by route template with a sanitised page_location", () => {
    storeConsent("granted");
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent: createConsentStore() });
    analytics.init();

    window.history.replaceState(null, "", "/inventory?bulk=items&utm_source=reddit&import=1#frag");
    analytics.pageView(routeTemplate("/inventory"));
    analytics.track("dialog_open", { dialog: "bulk" });
    window.history.replaceState(null, "", "/section/something-typed-in?diff=1");
    analytics.pageView(routeTemplate("/section/something-typed-in"));

    const origin = window.location.origin;
    const pageViews = sentEvents().filter((event) => event.name === "page_view");
    expect(pageViews.map((event) => event.params.page_location)).toEqual([
      `${origin}/`,
      `${origin}/inventory?utm_source=reddit`,
      `${origin}/section/:sectionId`,
    ]);

    // Non-page events carry the sanitised location too, so gtag never falls back to the real URL.
    expect(sentEvents().find((event) => event.name === "dialog_open")!.params.page_location).toBe(
      `${origin}/inventory?utm_source=reddit`,
    );

    // Nothing that went through gtag mentions a dialog parameter, the typed id or the hash.
    const everything = JSON.stringify(sent());
    expect(everything).not.toMatch(/bulk=|import=|diff=|something-typed-in|frag/);
  });

  it("drops events that are not in the schema or carry values outside it", () => {
    storeConsent("granted");
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent: createConsentStore() });
    analytics.init();
    const before = sent().length;

    // @ts-expect-error not a defined event
    analytics.track("save_contents", { gil: 9999999 });
    // @ts-expect-error not an allowed value
    analytics.track("feature_used", { feature: "C:\\Users\\someone\\ff7rebirth001.sav" });
    // @ts-expect-error raw error text is never a valid code
    analytics.track("save_load_failed", { code: "EPERM: operation not permitted, open 'C:\\Users\\someone'" });

    expect(sent().length).toBe(before);
  });

  it("caps app_error events per page load", () => {
    storeConsent("granted");
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent: createConsentStore() });
    analytics.init();

    for (let index = 0; index < 50; index += 1) {
      analytics.track("app_error", { kind: "global", route: analytics.currentRoute() });
    }

    const errors = sentEvents().filter((event) => event.name === "app_error");
    expect(errors).toHaveLength(5);
    expect(errors[0].params).toMatchObject({ kind: "global", route: "/" });
  });
});

describe("withdrawing consent", () => {
  it("stops sending, flags GA as disabled, denies storage and deletes the _ga cookies", () => {
    storeConsent("granted");
    const consent = createConsentStore();
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent });
    analytics.init();
    analytics.track("feature_used", { feature: "bulk_add" });

    document.cookie = "_ga=GA1.1.1234567890.1700000000; path=/";
    document.cookie = "_ga_TEST12345=GS1.1.1700000000.1.0.1700000000.0.0.0; path=/";
    document.cookie = "unrelated=keep-me; path=/";
    expect(cookieNames()).toEqual(expect.arrayContaining(["_ga", "_ga_TEST12345", "unrelated"]));

    consent.set("denied");

    expect(disableFlag()).toBe(true);
    expect(sent().at(-1)).toEqual(["consent", "update", { analytics_storage: "denied" }]);
    expect(cookieNames()).toEqual(["unrelated"]);
    expect(JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY)!).choice).toBe("denied");

    const afterWithdrawal = sent().length;
    analytics.track("feature_used", { feature: "inventory_add" });
    analytics.track("save_export", { mode: "save", warned: false });
    analytics.pageView(routeTemplate("/weapons"));
    expect(sent().length).toBe(afterWithdrawal);
  });

  it("also applies when the choice is withdrawn in another tab", () => {
    storeConsent("granted");
    const consent = createConsentStore();
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent });
    analytics.init();

    storeConsent("denied");
    consent.refresh();
    const afterWithdrawal = sent().length;
    analytics.track("feature_used", { feature: "bulk_add" });

    expect(disableFlag()).toBe(true);
    expect(sent().length).toBe(afterWithdrawal);
  });

  it("resumes without loading the script twice when the user allows it again", () => {
    storeConsent("granted");
    const consent = createConsentStore();
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent });
    analytics.init();

    consent.set("denied");
    consent.set("granted");
    analytics.track("feature_used", { feature: "weapon_slot" });

    expect(gaScripts()).toHaveLength(1);
    expect(disableFlag()).toBe(false);
    expect(sent().filter((entry) => entry[0] === "config")).toHaveLength(1);
    expect(sentEvents().filter((event) => event.name === "app_open")).toHaveLength(1);
    expect(sentEvents().at(-1)!.name).toBe("feature_used");
  });

  it("clears leftover analytics cookies on a visit without consent", () => {
    document.cookie = "_ga=GA1.1.1.1; path=/";
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent: createConsentStore() });

    analytics.init();

    expect(cookieNames()).toEqual([]);
    expect(gaScripts()).toEqual([]);
  });
});

describe("desktop build", () => {
  const desktopEnv = () => env({ mode: "desktop", hasDesktopBridge: () => true, protocol: () => "file:" });

  it("has an empty adapter list, whatever the measurement id", () => {
    expect(createAdapters("desktop", GA_ID)).toEqual([]);
    expect(createAdapters("desktop", "")).toEqual([]);
    expect(createAdapters("development", GA_ID)).toEqual([]);
    expect(createAdapters("test", GA_ID)).toEqual([]);
    expect(createAdapters("production", GA_ID)).toEqual([]);
    // Only the web build can get an adapter, and only with a real id.
    expect(createAdapters("web", "")).toEqual([]);
    expect(createAdapters("web", "UA-12345-1")).toEqual([]);
    expect(createAdapters("web", GA_ID)).toHaveLength(1);
  });

  it("never injects or sends, even if consent is somehow stored and an adapter is somehow present", () => {
    storeConsent("granted");
    const spy = spyAdapter();
    const consent = createConsentStore();
    // Worst case on purpose: the real GA adapter handed to a desktop environment.
    const analytics = createAnalytics({ env: desktopEnv(), adapters: [createGa4Adapter(GA_ID), spy], consent });

    analytics.init();
    analytics.track("app_open");
    analytics.track("feature_used", { feature: "bulk_add" });
    analytics.track("update_prompt", { action: "download" });
    analytics.pageView(routeTemplate("/home"));
    consent.set("granted");
    consent.set("denied");
    consent.set("granted");
    analytics.track("save_export", { mode: "save_as", warned: true });

    expect(analytics.isAvailable()).toBe(false);
    expect(spy.calls).toEqual([]);
    expect(gaScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(window.gtag).toBeUndefined();
    expect(disableFlag()).toBeUndefined();
  });

  it("is inert when a web bundle is loaded by the desktop shell or from file://", () => {
    storeConsent("granted");
    for (const overrides of [{ hasDesktopBridge: () => true }, { protocol: () => "file:" }] satisfies Array<Partial<AnalyticsEnv>>) {
      const spy = spyAdapter();
      const analytics = createAnalytics({ env: env(overrides), adapters: [createGa4Adapter(GA_ID), spy], consent: createConsentStore() });

      analytics.init();
      analytics.track("feature_used", { feature: "bulk_add" });
      analytics.pageView(routeTemplate("/home"));

      expect(spy.calls).toEqual([]);
      expect(gaScripts()).toEqual([]);
      expect(window.dataLayer).toBeUndefined();
    }
  });
});

describe("other environments where analytics must be silent", () => {
  it.each([
    ["vite dev", { mode: "development", prod: false }],
    ["the test runner", { mode: "test", prod: false }],
    ["a non-production web build", { prod: false }],
    ["an automated browser (navigator.webdriver)", { isAutomated: () => true }],
    ["a preview deployment", { hostname: () => "ff-7-rebirth-save-editor-git-test.vercel.app" }],
    ["plain http", { protocol: () => "http:" }],
  ] satisfies Array<[string, Partial<AnalyticsEnv>]>)("%s", (_label, overrides) => {
    storeConsent("granted");
    const spy = spyAdapter();
    const analytics = createAnalytics({ env: env(overrides), adapters: [createGa4Adapter(GA_ID), spy], consent: createConsentStore() });

    analytics.init();
    analytics.track("feature_used", { feature: "bulk_add" });
    analytics.pageView(routeTemplate("/home"));

    expect(analytics.isAvailable()).toBe(false);
    expect(spy.calls).toEqual([]);
    expect(gaScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
  });

  it("is unavailable without an adapter (web build with no measurement id): no banner, nothing sent", () => {
    storeConsent("granted");
    const analytics = createAnalytics({ env: env(), adapters: createAdapters("web", ""), consent: createConsentStore() });

    analytics.init();
    analytics.track("feature_used", { feature: "bulk_add" });

    expect(analytics.isAvailable()).toBe(false);
    expect(gaScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
  });
});

describe("track never throws", () => {
  const throwing = (): never => {
    throw new Error("boom");
  };

  it("survives an adapter that throws everywhere", () => {
    storeConsent("granted");
    const broken: AnalyticsAdapter = { id: "broken", enable: throwing, disable: throwing, event: throwing, pageView: throwing };
    const spy = spyAdapter();
    const consent = createConsentStore();
    const analytics = createAnalytics({ env: env(), adapters: [broken, spy], consent });

    expect(() => {
      analytics.init();
      analytics.track("feature_used", { feature: "bulk_add" });
      analytics.pageView(routeTemplate("/home"));
      consent.set("denied");
      consent.set("granted");
    }).not.toThrow();
    // The healthy adapter still got everything.
    expect(spy.calls).toContain("event:feature_used");
    expect(spy.calls).toContain("pageView:/home");
  });

  it("survives a broken environment, blocked storage and garbage input", () => {
    const brokenConsent: ConsentStore = { get: throwing, set: throwing, refresh: throwing, subscribe: throwing };
    const brokenEnv = env({ hasDesktopBridge: throwing, protocol: throwing, isAutomated: throwing, locale: throwing, initialPath: throwing });
    const blockedStorage = createConsentStore(throwing);

    for (const analytics of [
      createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent: brokenConsent }),
      createAnalytics({ env: brokenEnv, adapters: [createGa4Adapter(GA_ID)], consent: createConsentStore() }),
      createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent: blockedStorage }),
    ]) {
      expect(() => {
        analytics.init();
        analytics.track("app_open");
        // @ts-expect-error deliberately wrong shapes
        analytics.track(undefined, null);
        // @ts-expect-error deliberately wrong shapes
        analytics.track("feature_used", "not an object");
        // @ts-expect-error deliberately wrong shapes
        analytics.pageView({ toString: throwing });
        analytics.currentRoute();
        analytics.isAvailable();
      }).not.toThrow();
    }

    expect(gaScripts()).toEqual([]);
  });

  it("does not let a blocked document.cookie or a failing script injection escape", () => {
    storeConsent("granted");
    const consent = createConsentStore();
    const analytics = createAnalytics({ env: env(), adapters: [createGa4Adapter(GA_ID)], consent });
    const append = vi.spyOn(document.head, "appendChild").mockImplementation(throwing);
    const cookie = vi.spyOn(document, "cookie", "get").mockImplementation(throwing);

    try {
      expect(() => {
        analytics.init();
        analytics.track("feature_used", { feature: "bulk_add" });
        consent.set("denied");
      }).not.toThrow();
    } finally {
      append.mockRestore();
      cookie.mockRestore();
    }
  });
});
