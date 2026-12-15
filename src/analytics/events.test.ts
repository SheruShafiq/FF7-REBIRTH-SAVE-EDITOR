import { describe, expect, it } from "vitest";

import { EVENT_SCHEMA, sanitizeEvent, toSaveLoadFailureCode } from "./events";
import { routeTemplate } from "./routes";

/**
 * Parameter names that would invite save contents, file names/paths, error
 * text or contact details into analytics. A key merely CONTAINING one of
 * these (e.g. "filename") is rejected too.
 */
const DENIED_KEY_PARTS = ["name", "path", "file", "message", "stack", "email"];

const schema: Record<string, Record<string, unknown>> = EVENT_SCHEMA;

describe("analytics event schema", () => {
  it("has no parameter key on the deny-list", () => {
    const offenders: string[] = [];
    for (const [event, params] of Object.entries(schema)) {
      for (const key of Object.keys(params)) {
        if (DENIED_KEY_PARTS.some((part) => key.toLowerCase().includes(part))) offenders.push(`${event}.${key}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("only allows fixed enums, booleans and route templates (no free-form strings or numbers)", () => {
    for (const [event, params] of Object.entries(schema)) {
      for (const [key, spec] of Object.entries(params)) {
        const label = `${event}.${key}`;
        if (Array.isArray(spec)) {
          expect(spec.length, label).toBeGreaterThan(0);
          for (const value of spec) {
            expect(typeof value, label).toBe("string");
            // Enum values are short identifiers, never sentences, paths or ids from a save.
            expect(value, label).toMatch(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/);
          }
        } else {
          expect(["boolean", "route"], label).toContain(spec);
        }
      }
    }
  });

  it("uses GA4-safe event and parameter names", () => {
    for (const [event, params] of Object.entries(schema)) {
      expect(event).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
      for (const key of Object.keys(params)) expect(key).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
    }
  });
});

describe("sanitizeEvent", () => {
  it("passes valid events through with exactly the schema's keys", () => {
    expect(sanitizeEvent("app_open", undefined)).toEqual({});
    expect(sanitizeEvent("save_export", { mode: "save_as", warned: true })).toEqual({ mode: "save_as", warned: true });
    expect(sanitizeEvent("app_error", { kind: "render", route: routeTemplate("/inventory") })).toEqual({
      kind: "render",
      route: "/inventory",
    });
  });

  it("drops extra keys instead of forwarding them", () => {
    expect(
      sanitizeEvent("save_load_ok", { input: "drop", filename: "ff7rebirth001.sav", path: "C:\\Users\\someone\\save" }),
    ).toEqual({ input: "drop" });
    expect(sanitizeEvent("app_open", { message: "ENOENT: C:\\Users\\someone" })).toEqual({});
  });

  it("rejects unknown events and values outside the enum", () => {
    expect(sanitizeEvent("made_up_event", {})).toBeNull();
    expect(sanitizeEvent("toString", {})).toBeNull();
    expect(sanitizeEvent("feature_used", { feature: "Cloud Strife" })).toBeNull();
    expect(sanitizeEvent("feature_used", {})).toBeNull();
    expect(sanitizeEvent("save_export", { mode: "save", warned: "yes" })).toBeNull();
    expect(sanitizeEvent("save_load_failed", { code: "EACCES: C:\\Users\\someone\\ff7rebirth001.sav" })).toBeNull();
    expect(sanitizeEvent("language_switch", { to: 42 })).toBeNull();
  });

  it("only accepts a route template for app_error, never a real path", () => {
    expect(sanitizeEvent("app_error", { kind: "global", route: "/section/secret-id-123" })).toBeNull();
    expect(sanitizeEvent("app_error", { kind: "global", route: "C:\\Users\\someone\\app.asar\\index.html" })).toBeNull();
    expect(sanitizeEvent("app_error", { kind: "global", route: "/section/:sectionId" })).not.toBeNull();
  });
});

describe("toSaveLoadFailureCode", () => {
  it("keeps known validation codes and maps everything else to other", () => {
    expect(toSaveLoadFailureCode("truncated")).toBe("truncated");
    expect(toSaveLoadFailureCode("invalidFilename")).toBe("invalidFilename");
    expect(toSaveLoadFailureCode(undefined)).toBe("other");
    expect(toSaveLoadFailureCode("Save files must be named like ...")).toBe("other");
    expect(toSaveLoadFailureCode(new Error("boom"))).toBe("other");
  });
});
