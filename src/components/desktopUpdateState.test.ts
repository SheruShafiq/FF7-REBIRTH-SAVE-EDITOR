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

  describe("busy statuses", () => {
    const downloading = desktopUpdateReducer(
      desktopUpdateReducer(initialUpdateState, { type: "available", installable: true }),
      { type: "downloading", progress: { percent: 40 } },
    );
    const downloaded = desktopUpdateReducer(downloading, { type: "downloaded", installable: true });

    it("ignores checking while downloading", () => {
      expect(desktopUpdateReducer(downloading, { type: "checking", manual: false })).toBe(downloading);
      expect(desktopUpdateReducer(downloading, { type: "checking", manual: true })).toBe(downloading);
    });

    it("ignores checking and not-available once downloaded, keeping the dialog open", () => {
      expect(downloaded.status).toBe("downloaded");
      expect(downloaded.open).toBe(true);
      expect(desktopUpdateReducer(downloaded, { type: "checking" })).toBe(downloaded);
      expect(desktopUpdateReducer(downloaded, { type: "not-available" })).toBe(downloaded);
      expect(desktopUpdateReducer(downloaded, { type: "available", installable: true })).toBe(downloaded);
    });

    it("ignores a late progress tick after the download finished", () => {
      expect(desktopUpdateReducer(downloaded, { type: "downloading", progress: { percent: 99 } })).toBe(downloaded);
    });

    it("still reports a failed download", () => {
      const failed = desktopUpdateReducer(downloading, { type: "error", error: "boom", manual: true });

      expect(failed.status).toBe("error");
      expect(failed.error).toBe("boom");
    });

    it("lets a manual re-check reopen the restart dialog after it was dismissed", () => {
      const dismissed = desktopUpdateReducer(downloaded, { type: "dismiss" });
      const reopened = desktopUpdateReducer(dismissed, { type: "downloaded", installable: true, manual: true });

      expect(dismissed.open).toBe(false);
      expect(reopened.open).toBe(true);
    });

    it("allows checking again after an error", () => {
      const failed = desktopUpdateReducer(downloading, { type: "error", error: "boom" });

      expect(desktopUpdateReducer(failed, { type: "checking", manual: true }).status).toBe("checking");
    });
  });
});
