import { describe, expect, it } from "vitest";

import { desktopUpdateReducer } from "./desktopUpdateState";

describe("desktopUpdateReducer", () => {
  it("shows update availability without starting a download", () => {
    const state = desktopUpdateReducer(
      {
        installable: false,
        manual: false,
        open: false,
        progress: 0,
        status: "idle",
      },
      {
        installable: true,
        info: { version: "1.2.3" },
        type: "available",
      },
    );

    expect(state).toMatchObject({
      installable: true,
      open: true,
      status: "available",
    });
    expect(state.info?.version).toBe("1.2.3");
  });

  it("tracks download progress and downloaded state", () => {
    const downloading = desktopUpdateReducer(
      {
        installable: false,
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
      installable: true,
      progress: 100,
      status: "downloaded",
    });
  });

  it("shows GitHub-only release checks without enabling in-app installation", () => {
    const state = desktopUpdateReducer(
      {
        installable: false,
        manual: false,
        open: false,
        progress: 0,
        status: "checking",
      },
      {
        info: {
          releaseUrl: "https://github.com/SheruShafiq/FF7-REBIRTH-SAVE-EDITOR/releases/latest",
          version: "1.3.0",
        },
        installable: false,
        type: "available",
      },
    );

    expect(state).toMatchObject({
      installable: false,
      open: true,
      status: "available",
    });
  });

  it("keeps silent background not-available checks hidden", () => {
    const state = desktopUpdateReducer(
      {
        installable: false,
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

  it("keeps silent background errors hidden", () => {
    const state = desktopUpdateReducer(
      {
        installable: false,
        manual: false,
        open: false,
        progress: 0,
        status: "checking",
      },
      {
        error: "Cannot find latest.yml",
        manual: false,
        type: "error",
      },
    );

    expect(state).toMatchObject({
      error: "Cannot find latest.yml",
      open: false,
      status: "error",
    });
  });

  it("shows manual update errors", () => {
    const state = desktopUpdateReducer(
      {
        installable: false,
        manual: false,
        open: false,
        progress: 0,
        status: "checking",
      },
      {
        error: "Cannot find latest.yml",
        manual: true,
        type: "error",
      },
    );

    expect(state).toMatchObject({
      error: "Cannot find latest.yml",
      manual: true,
      open: true,
      status: "error",
    });
  });
});
