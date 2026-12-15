import { describe, expect, it } from "vitest";

import { APP_ROUTES } from "../app/routes";
import { buildPageLocation, isRouteTemplate, routeTemplate, sanitizeReferrer } from "./routes";

const ORIGIN = "https://ff-7-rebirth-save-editor.vercel.app";

describe("routeTemplate", () => {
  it("keeps the app's own static routes", () => {
    expect(routeTemplate("/")).toBe("/");
    for (const route of APP_ROUTES) expect(routeTemplate(route.path)).toBe(route.path);
    expect(routeTemplate("/materia/loadouts")).toBe("/materia/loadouts");
  });

  it("normalises case, trailing slashes, query and hash", () => {
    expect(routeTemplate("/Inventory/")).toBe("/inventory");
    expect(routeTemplate("/inventory?bulk=items")).toBe("/inventory");
    expect(routeTemplate("/operations#x")).toBe("/operations");
    expect(routeTemplate("")).toBe("/");
  });

  it("reports a section id only when it is one of the fixed ids", () => {
    expect(routeTemplate("/section/general")).toBe("/section/general");
    expect(routeTemplate("/section/enemy-intel")).toBe("/section/enemy-intel");
    expect(routeTemplate("/section/whatever-the-user-typed")).toBe("/section/:sectionId");
    expect(routeTemplate("/section/C%3A%5CUsers%5Csomeone")).toBe("/section/:sectionId");
  });

  it("collapses anything else to a placeholder", () => {
    expect(routeTemplate("/C:/Users/someone/AppData/save")).toBe("/:unknown");
    expect(routeTemplate("/section/a/b")).toBe("/:unknown");
    expect(routeTemplate(undefined)).toBe("/:unknown");
  });

  it("recognises its own output and nothing else", () => {
    expect(isRouteTemplate(routeTemplate("/weapons"))).toBe(true);
    expect(isRouteTemplate(routeTemplate("/section/nope"))).toBe(true);
    expect(isRouteTemplate(routeTemplate("/nope"))).toBe(true);
    expect(isRouteTemplate("/section/nope")).toBe(false);
    expect(isRouteTemplate("/inventory?bulk=items")).toBe(false);
    expect(isRouteTemplate(42)).toBe(false);
  });
});

describe("buildPageLocation", () => {
  it("is origin + route template", () => {
    expect(buildPageLocation(ORIGIN, routeTemplate("/home"))).toBe(`${ORIGIN}/home`);
    expect(buildPageLocation(ORIGIN, routeTemplate("/section/typed-by-user"))).toBe(`${ORIGIN}/section/:sectionId`);
  });

  it("never includes the dialog parameters", () => {
    expect(buildPageLocation(ORIGIN, routeTemplate("/inventory"), "?bulk=items")).toBe(`${ORIGIN}/inventory`);
    expect(buildPageLocation(ORIGIN, routeTemplate("/operations"), "?import=1")).toBe(`${ORIGIN}/operations`);
    expect(buildPageLocation(ORIGIN, routeTemplate("/operations"), "?diff=1&bulk=materia")).toBe(`${ORIGIN}/operations`);
  });

  it("keeps utm_* parameters only", () => {
    const location = buildPageLocation(
      ORIGIN,
      routeTemplate("/"),
      "?utm_source=reddit&bulk=items&utm_medium=social&token=abc&import=1&utm_campaign=v1.3&file=C%3A%5Csave.sav",
    );
    expect(location).toBe(`${ORIGIN}/?utm_source=reddit&utm_medium=social&utm_campaign=v1.3`);
  });

  it("ignores look-alike keys, duplicates and oversized values", () => {
    expect(buildPageLocation(ORIGIN, routeTemplate("/"), "?utm_secret=1&UTM_SOURCE=x&xutm_source=y")).toBe(`${ORIGIN}/`);
    expect(buildPageLocation(ORIGIN, routeTemplate("/"), "?utm_source=a&utm_source=b")).toBe(`${ORIGIN}/?utm_source=a`);
    const long = buildPageLocation(ORIGIN, routeTemplate("/"), `?utm_source=${"x".repeat(500)}`);
    expect(long).toBe(`${ORIGIN}/?utm_source=${"x".repeat(100)}`);
  });

  it("falls back to the placeholder for a value that is not a template", () => {
    // @ts-expect-error a raw string is not a RouteTemplate
    expect(buildPageLocation(ORIGIN, "/section/typed-by-user")).toBe(`${ORIGIN}/:unknown`);
  });
});

describe("sanitizeReferrer", () => {
  it("keeps only the referring origin", () => {
    expect(sanitizeReferrer("https://www.reddit.com/r/FFVIIRemake/comments/abc/?q=1")).toBe("https://www.reddit.com/");
    expect(sanitizeReferrer(`${ORIGIN}/inventory?bulk=items`)).toBe(`${ORIGIN}/`);
    expect(sanitizeReferrer("")).toBe("");
    expect(sanitizeReferrer("not a url")).toBe("");
    expect(sanitizeReferrer("file:///C:/Users/someone/page.html")).toBe("");
  });
});
