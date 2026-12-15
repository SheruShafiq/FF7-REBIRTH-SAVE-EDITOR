/**
 * Checks the call sites: that the app reports the save lifecycle and page
 * views through track()/pageView(), and that nothing it passes contains the
 * save's file name or contents. (Whether a call may be SENT is the gate's job,
 * covered by analytics.test.ts.)
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { pageView, track } from "./index";

vi.mock("./index", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./index")>()),
  pageView: vi.fn(),
  track: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
});

function fileInput(): HTMLInputElement {
  return document.querySelector('input[type="file"]') as HTMLInputElement;
}

describe("analytics call sites", () => {
  it("reports failed loads by validation code only", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(pageView).toHaveBeenCalledWith("/");

    await user.upload(fileInput(), new File([new Uint8Array(2048)], "my-private-backup.sav"));
    await waitFor(() => expect(track).toHaveBeenCalledWith("save_load_failed", { code: "invalidFilename" }));

    await user.upload(fileInput(), new File([new Uint8Array(2048)], "ff7rebirth007.sav"));
    await waitFor(() => expect(track).toHaveBeenCalledWith("save_load_failed", { code: "truncated" }));

    expect(JSON.stringify(vi.mocked(track).mock.calls)).not.toMatch(/my-private-backup|ff7rebirth007|\.sav/);
  }, 20_000);

  it("reports a successful load, the page views by route template, and closing the save", async () => {
    const user = userEvent.setup();
    const fixture = readFileSync(path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav"));
    render(<App />);

    await user.upload(fileInput(), new File([fixture], "ff7rebirth001.sav", { type: "application/octet-stream" }));
    expect((await screen.findAllByText("Party & Builds", {}, { timeout: 10_000 })).length).toBeGreaterThan(0);

    expect(track).toHaveBeenCalledWith("save_load_ok", { input: "picker" });
    await waitFor(() => expect(pageView).toHaveBeenCalledWith("/home"));

    await user.click(screen.getAllByRole("link", { name: /^operations/i })[0]);
    await waitFor(() => expect(pageView).toHaveBeenCalledWith("/operations"));

    await user.click(screen.getByRole("button", { name: /mute ui sound effects/i }));
    expect(track).toHaveBeenCalledWith("sfx_toggle", { state: "off" });
    await user.click(screen.getByRole("button", { name: /enable ui sound effects/i }));
    expect(track).toHaveBeenCalledWith("sfx_toggle", { state: "on" });

    await user.click(screen.getByRole("button", { name: /^eject$/i }));
    expect(track).toHaveBeenCalledWith("save_closed");

    // Every argument is a fixed enum / boolean: no file name, no number read from the save.
    for (const [name, params] of vi.mocked(track).mock.calls as Array<[string, Record<string, unknown> | undefined]>) {
      expect(name).toMatch(/^[a-z_]+$/);
      for (const value of Object.values(params ?? {})) {
        expect(["string", "boolean"]).toContain(typeof value);
        expect(String(value)).toMatch(/^[A-Za-z][A-Za-z0-9_:/-]*$/);
      }
    }
    expect(JSON.stringify(vi.mocked(track).mock.calls)).not.toMatch(/ff7rebirth001|\.sav/);
    expect(JSON.stringify(vi.mocked(pageView).mock.calls)).not.toMatch(/\?|#|ff7rebirth/);
  }, 30_000);
});
