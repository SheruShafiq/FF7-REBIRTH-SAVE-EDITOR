import { describe, expect, it } from "vitest";

import { desktopUpdateReducer, initialUpdateState } from "./desktopUpdateState";

describe("desktopUpdateReducer", () => {
  it("returns the same reference when dismissing an already-closed state", () => {
    // Idempotent dismiss: a redundant dismiss (e.g. notistack firing onClose on a
    // programmatic close) must not churn state identity, or the show/hide effect
    // loops until React throws error #185 (max update depth).
    const next = desktopUpdateReducer(initialUpdateState, { type: "dismiss" });

    expect(next).toBe(initialUpdateState);
  });

  it("closes an open state on dismiss and returns a new reference", () => {
    const open = desktopUpdateReducer(initialUpdateState, { type: "available", installable: true });
    expect(open.open).toBe(true);

    const dismissed = desktopUpdateReducer(open, { type: "dismiss" });

    expect(dismissed).not.toBe(open);
    expect(dismissed.open).toBe(false);
  });

  it("stays open and persistent while download progress ticks in", () => {
    let state = desktopUpdateReducer(initialUpdateState, { type: "available", installable: true });

    for (const percent of [5, 40, 95]) {
      state = desktopUpdateReducer(state, { type: "downloading", progress: { percent } });
      expect(state.status).toBe("downloading");
      expect(state.open).toBe(true);
      expect(state.progress).toBe(percent);
    }
  });
});
