import { describe, expect, it } from "vitest";

import { APP_ROUTES, fieldsPath, MENU_ROUTES, NAV_GROUPS, pageForPath } from "./routes";

describe("routes", () => {
  it("lists every page once, in the order of the menu groups", () => {
    expect(MENU_ROUTES[0].path).toBe("/home");
    expect([...MENU_ROUTES].sort((a, b) => a.path.localeCompare(b.path))).toEqual([...APP_ROUTES].sort((a, b) => a.path.localeCompare(b.path)));
    const order = MENU_ROUTES.slice(1).map((route) => NAV_GROUPS.findIndex((group) => group.id === route.group));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("knows which page a raw fields page belongs to", () => {
    expect(pageForPath("/section/challenges")).toMatchObject({ rawFields: true, route: { path: "/challenges" } });
    expect(pageForPath("/weapons")).toMatchObject({ rawFields: false, route: { path: "/weapons" } });
  });

  it("finds a page with single fields for every section", () => {
    expect(fieldsPath("party")).toBe("/characters");
    expect(fieldsPath("challenges")).toBe("/section/challenges");
  });
});
