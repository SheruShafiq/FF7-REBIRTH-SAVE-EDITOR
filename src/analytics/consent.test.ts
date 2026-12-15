import { beforeEach, describe, expect, it, vi } from "vitest";

import { createMemoryStorage } from "../test/memoryStorage";
import {
  CONSENT_MAX_AGE_MS,
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  createConsentStore,
  parseStoredConsent,
} from "./consent";

const NOW = Date.UTC(2026, 11, 15);

let storage: Storage;

beforeEach(() => {
  storage = createMemoryStorage();
});

describe("consent store", () => {
  it("starts unset: nothing is pre-selected", () => {
    expect(createConsentStore(() => storage).get()).toBe("unset");
    // Also when there is no storage at all.
    expect(createConsentStore(() => undefined).get()).toBe("unset");
  });

  it("stores the choice with a version and a timestamp", () => {
    const store = createConsentStore(() => storage, () => NOW);
    store.set("granted");

    expect(store.get()).toBe("granted");
    expect(JSON.parse(storage.getItem(CONSENT_STORAGE_KEY)!)).toEqual({
      v: CONSENT_VERSION,
      choice: "granted",
      ts: NOW,
    });
    // A new page load reads the same choice back.
    expect(createConsentStore(() => storage, () => NOW + 1000).get()).toBe("granted");
  });

  it("notifies subscribers and stops after unsubscribe", () => {
    const store = createConsentStore(() => storage);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.set("denied");
    expect(listener).toHaveBeenLastCalledWith("denied");
    unsubscribe();
    store.set("granted");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("picks up a change made in another tab on refresh", () => {
    const store = createConsentStore(() => storage, () => NOW);
    const listener = vi.fn();
    store.set("granted");
    store.subscribe(listener);

    storage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ v: CONSENT_VERSION, choice: "denied", ts: NOW }));
    store.refresh();

    expect(store.get()).toBe("denied");
    expect(listener).toHaveBeenCalledWith("denied");
  });

  it("never throws when storage is blocked, and keeps the choice for this page load", () => {
    const blocked = () => {
      throw new DOMException("denied", "SecurityError");
    };
    const store = createConsentStore(blocked);

    expect(store.get()).toBe("unset");
    expect(() => store.set("granted")).not.toThrow();
    expect(store.get()).toBe("granted");
    expect(() => store.refresh()).not.toThrow();
  });

  it("survives a listener that throws", () => {
    const store = createConsentStore(() => storage);
    const second = vi.fn();
    store.subscribe(() => {
      throw new Error("listener bug");
    });
    store.subscribe(second);

    expect(() => store.set("granted")).not.toThrow();
    expect(second).toHaveBeenCalledWith("granted");
  });
});

describe("parseStoredConsent", () => {
  const record = (over: Record<string, unknown> = {}) => JSON.stringify({ v: CONSENT_VERSION, choice: "granted", ts: NOW, ...over });

  it("accepts a current record", () => {
    expect(parseStoredConsent(record(), NOW)).toBe("granted");
    expect(parseStoredConsent(record({ choice: "denied" }), NOW)).toBe("denied");
  });

  it("asks again for another version, an expired or a malformed record", () => {
    expect(parseStoredConsent(record({ v: CONSENT_VERSION + 1 }), NOW)).toBe("unset");
    expect(parseStoredConsent(record({ ts: NOW - CONSENT_MAX_AGE_MS - 1 }), NOW)).toBe("unset");
    expect(parseStoredConsent(record({ ts: NOW + 7 * 24 * 60 * 60 * 1000 }), NOW)).toBe("unset");
    expect(parseStoredConsent(record({ choice: "yes" }), NOW)).toBe("unset");
    expect(parseStoredConsent(record({ ts: "today" }), NOW)).toBe("unset");
    expect(parseStoredConsent("granted", NOW)).toBe("unset");
    expect(parseStoredConsent("true", NOW)).toBe("unset");
    expect(parseStoredConsent("{not json", NOW)).toBe("unset");
    expect(parseStoredConsent(null, NOW)).toBe("unset");
  });
});
