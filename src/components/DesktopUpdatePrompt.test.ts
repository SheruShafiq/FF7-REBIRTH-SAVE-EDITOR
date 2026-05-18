import { describe, expect, it } from "vitest";

import { desktopUpdateReducer } from "./desktopUpdateState";

describe("desktopUpdateReducer", () => {
  it("shows update availability without starting a download", () => {
    const state = desktopUpdateReducer(
      {
        manual: false,
        open: false,
        progress: 0,
        status: "idle",
      },
      {
        info: { version: "1.2.3" },
        type: "available",
      },
    );

    expect(state).toMatchObject({
      open: true,
      status: "available",
    });
    expect(state.info?.version).toBe("1.2.3");
  });

  it("tracks download progress and downloaded state", () => {
    const downloading = desktopUpdateReducer(
      {
        manual: false,
        open: true,
        progress: 0,
        status: "available",
      },
      {
        progress: { percent: 54 },
        type: "downloading",
      },
    );

    const downloaded = desktopUpdateReducer(downloading, { type: "downloaded" });

    expect(downloading.progress).toBe(54);
    expect(downloaded).toMatchObject({
      progress: 100,
      status: "downloaded",
    });
  });

  it("keeps silent background not-available checks hidden", () => {
    const state = desktopUpdateReducer(
      {
        manual: false,
        open: false,
        progress: 0,
        status: "checking",
      },
      {
        type: "not-available",
      },
    );

    expect(state.open).toBe(false);
  });
});
