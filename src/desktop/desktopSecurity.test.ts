import { describe, expect, it } from "vitest";

import {
  MAX_LOADOUT_PROFILES_BYTES,
  MAX_SAVE_BYTES,
  backupFilename,
  backupsToPrune,
  buildContentSecurityPolicy,
  isAllowedExternalUrl,
  isAppUrl,
  isValidLoadoutContents,
  validateSaveBytes,
  validateSuggestedName,
} from "./desktopSecurity";

describe("isAllowedExternalUrl", () => {
  it("allows https links to known hosts", () => {
    expect(isAllowedExternalUrl("https://github.com/SheruShafiq")).toBe(true);
    expect(isAllowedExternalUrl("https://x.com/home")).toBe(true);
    expect(isAllowedExternalUrl("https://www.paypal.com/qrcodes/managed/1")).toBe(true);
  });

  it("denies other schemes, hosts and credentials", () => {
    expect(isAllowedExternalUrl("http://github.com/")).toBe(false);
    expect(isAllowedExternalUrl("file:///C:/Windows/System32/calc.exe")).toBe(false);
    expect(isAllowedExternalUrl("smb://evil/share")).toBe(false);
    expect(isAllowedExternalUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedExternalUrl("https://github.com.evil.example/")).toBe(false);
    expect(isAllowedExternalUrl("https://user:pw@github.com/")).toBe(false);
    expect(isAllowedExternalUrl("not a url")).toBe(false);
    expect(isAllowedExternalUrl(undefined)).toBe(false);
  });
});

describe("isAppUrl", () => {
  it("matches only the packaged index file for file:// apps", () => {
    const app = "file:///C:/Program%20Files/App/resources/app.asar/dist/index.html";

    expect(isAppUrl(app, app)).toBe(true);
    expect(isAppUrl(`${app}#/page`, app)).toBe(true);
    expect(isAppUrl("file:///c:/program%20files/app/resources/app.asar/dist/index.html", app)).toBe(true);
    expect(isAppUrl("file:///C:/Users/me/evil.html", app)).toBe(false);
    expect(isAppUrl("https://github.com/", app)).toBe(false);
  });

  it("matches the dev server origin", () => {
    const app = "http://127.0.0.1:5173";

    expect(isAppUrl("http://127.0.0.1:5173/src/main.tsx", app)).toBe(true);
    expect(isAppUrl("http://127.0.0.1:5174/", app)).toBe(false);
    expect(isAppUrl("http://localhost:5173/", app)).toBe(false);
    expect(isAppUrl("", app)).toBe(false);
  });
});

describe("validateSaveBytes", () => {
  it("accepts ArrayBuffers and views of plausible size", () => {
    expect("bytes" in validateSaveBytes(new ArrayBuffer(4096))).toBe(true);
    expect("bytes" in validateSaveBytes(new Uint8Array(4096))).toBe(true);
  });

  it("rejects wrong types and implausible sizes", () => {
    expect("error" in validateSaveBytes("nope")).toBe(true);
    expect("error" in validateSaveBytes([1, 2, 3])).toBe(true);
    expect("error" in validateSaveBytes(null)).toBe(true);
    expect("error" in validateSaveBytes(new ArrayBuffer(0))).toBe(true);
    expect("error" in validateSaveBytes(new ArrayBuffer(MAX_SAVE_BYTES + 1))).toBe(true);
  });
});

describe("misc validators", () => {
  it("validates suggested names", () => {
    expect(validateSuggestedName("ff7rebirth001.sav")).toBe("ff7rebirth001.sav");
    expect(validateSuggestedName(42)).toBeUndefined();
    expect(validateSuggestedName("x".repeat(300))).toBeUndefined();
  });

  it("caps loadout profile contents", () => {
    expect(isValidLoadoutContents("{}")).toBe(true);
    expect(isValidLoadoutContents({})).toBe(false);
    expect(isValidLoadoutContents("x".repeat(MAX_LOADOUT_PROFILES_BYTES + 1))).toBe(false);
  });

  it("builds a CSP without inline scripts", () => {
    const csp = buildContentSecurityPolicy();

    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    expect(csp).toContain("object-src 'none'");
  });

  it("keeps the desktop CSP free of remote origins (scripts and connections stay 'self' only)", () => {
    const csp = buildContentSecurityPolicy();

    expect(csp).toContain("script-src 'self';");
    expect(csp).toContain("connect-src 'self';");
    expect(csp).not.toMatch(/https?:/);
    // The exact policy string is pinned in src/analytics/csp.test.ts.
  });
});

describe("backups", () => {
  it("names backups with a UTC timestamp", () => {
    expect(backupFilename("ff7rebirth001.sav", new Date(Date.UTC(2026, 9, 12, 10, 15, 30)))).toBe(
      "ff7rebirth001.sav.20261012-101530.bak",
    );
  });

  it("keeps the newest five backups of the given save only", () => {
    const entries = [
      "ff7rebirth001.sav",
      "ff7rebirth001.sav.20260101-000000.bak",
      "ff7rebirth001.sav.20260102-000000.bak",
      "ff7rebirth001.sav.20260103-000000.bak",
      "ff7rebirth001.sav.20260104-000000.bak",
      "ff7rebirth001.sav.20260105-000000.bak",
      "ff7rebirth001.sav.20260106-000000.bak",
      "ff7rebirth001.sav.20260107-000000.bak",
      "ff7rebirth002.sav.20250101-000000.bak",
      "ff7rebirth001.sav.bak",
    ];

    expect(backupsToPrune(entries, "ff7rebirth001.sav")).toEqual([
      "ff7rebirth001.sav.20260102-000000.bak",
      "ff7rebirth001.sav.20260101-000000.bak",
    ]);
  });
});
