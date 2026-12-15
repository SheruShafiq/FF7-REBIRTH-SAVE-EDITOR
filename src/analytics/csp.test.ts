import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "../desktop/desktopSecurity";
import { buildWebContentSecurityPolicy } from "./csp";

const GA_ID = "G-TEST12345";

/** The policy the desktop app has always shipped with. Changing it must be a deliberate edit here. */
const STRICT_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "font-src 'self' data:; connect-src 'self'; media-src 'self' blob: data:; worker-src 'self' blob:; " +
  "object-src 'none'; base-uri 'self'; form-action 'none'; frame-src 'none'";

function parse(policy: string): Map<string, string[]> {
  return new Map(
    policy.split(";").map((directive) => {
      const [name, ...sources] = directive.trim().split(/\s+/);
      return [name, sources] as const;
    }),
  );
}

describe("desktop Content-Security-Policy", () => {
  it("is exactly the strict policy", () => {
    expect(buildContentSecurityPolicy()).toBe(STRICT_POLICY);
  });

  it("allows no remote origin anywhere", () => {
    const policy = buildContentSecurityPolicy();
    expect(policy).not.toMatch(/https?:|\*|google/i);
    expect(parse(policy).get("script-src")).toEqual(["'self'"]);
    expect(parse(policy).get("connect-src")).toEqual(["'self'"]);
  });

  it("takes no arguments, so no caller can loosen it", () => {
    expect(buildContentSecurityPolicy.length).toBe(0);
  });
});

describe("web Content-Security-Policy", () => {
  it("is the strict policy while no measurement id is set", () => {
    expect(buildWebContentSecurityPolicy("")).toBe(STRICT_POLICY);
  });

  it("is the strict policy for anything that is not a GA4 id", () => {
    expect(buildWebContentSecurityPolicy("UA-12345-1")).toBe(STRICT_POLICY);
    expect(buildWebContentSecurityPolicy("G-X; script-src *")).toBe(STRICT_POLICY);
    expect(buildWebContentSecurityPolicy("https://evil.example")).toBe(STRICT_POLICY);
  });

  it("adds exactly the Google Analytics origins when an id is set, and nothing else", () => {
    expect(buildWebContentSecurityPolicy(GA_ID)).toBe(
      "default-src 'self'; " +
        "script-src 'self' https://www.googletagmanager.com; " +
        "style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: blob: https://*.google-analytics.com https://www.googletagmanager.com; " +
        "font-src 'self' data:; " +
        "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com; " +
        "media-src 'self' blob: data:; worker-src 'self' blob:; " +
        "object-src 'none'; base-uri 'self'; form-action 'none'; frame-src 'none'",
    );
  });

  it("differs from the desktop policy only in script-src, connect-src and img-src", () => {
    const strict = parse(STRICT_POLICY);
    const web = parse(buildWebContentSecurityPolicy(GA_ID));

    expect([...web.keys()]).toEqual([...strict.keys()]);
    const changed = [...web.keys()].filter((name) => web.get(name)!.join(" ") !== strict.get(name)!.join(" "));
    expect(changed.sort()).toEqual(["connect-src", "img-src", "script-src"]);

    // Every strict source is still there; the additions come after it.
    for (const name of changed) {
      expect(web.get(name)!.slice(0, strict.get(name)!.length)).toEqual(strict.get(name));
    }
    expect(web.get("script-src")!.slice(1)).toEqual(["https://www.googletagmanager.com"]);
    expect(web.get("connect-src")!.slice(1)).toEqual([
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://www.googletagmanager.com",
    ]);
    expect(web.get("img-src")!.slice(3)).toEqual(["https://*.google-analytics.com", "https://www.googletagmanager.com"]);
  });

  it("never allows inline or eval scripts", () => {
    for (const policy of [buildContentSecurityPolicy(), buildWebContentSecurityPolicy(""), buildWebContentSecurityPolicy(GA_ID)]) {
      const scriptSrc = parse(policy).get("script-src")!;
      expect(scriptSrc.join(" ")).not.toMatch(/unsafe|data:|blob:|\*/);
      expect(policy).not.toMatch(/script-src[^;]*unsafe/);
      expect(parse(policy).get("object-src")).toEqual(["'none'"]);
    }
  });
});
