/** The desktop save flow as the page sees it, with a stand-in for the bridge to the main process. */
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import type { DesktopBridge, DesktopSaveResult, DesktopUpdateEvent } from "../desktop/desktopBridge";
import { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";

const fixture = readFileSync(path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav"));
const LONG = { timeout: 10_000 };

function gilOf(bytes: ArrayBuffer): number {
  const editor = new RebirthSaveEditor();
  editor.loadArrayBuffer("ff7rebirth001.sav", bytes.slice(0));
  return Number(editor.read("gil"));
}

function createBridge() {
  let opened = 0;
  const events: { save?: () => void; saveAndClose?: () => void; update?: (event: DesktopUpdateEvent) => void } = {};
  const open = () => {
    opened += 1;
    return { bytes: new Uint8Array(fixture).buffer, canceled: false, filename: "ff7rebirth001.sav", target: `target-${opened}` };
  };
  const bridge = {
    checkForUpdates: vi.fn(async () => ({ type: "not-available" }) as DesktopUpdateEvent),
    closeWindow: vi.fn(async () => undefined),
    downloadUpdate: vi.fn(async () => ({ type: "downloading" }) as DesktopUpdateEvent),
    findSaves: vi.fn(async () => []),
    getAppVersion: vi.fn(async () => "1.4.0"),
    installUpdate: vi.fn(async () => true),
    listBackups: vi.fn(async () => []),
    loadMateriaLoadoutProfiles: vi.fn(async () => undefined),
    oldSettings: {},
    onOpenRequest: () => () => undefined,
    onSaveAndCloseRequest: (callback: () => void) => { events.saveAndClose = callback; return () => undefined; },
    onSaveRequest: (callback: () => void) => { events.save = callback; return () => undefined; },
    onUpdateEvent: (callback: (event: DesktopUpdateEvent) => void) => { events.update = callback; return () => undefined; },
    openDroppedFile: vi.fn(async () => open()),
    openSaveFile: vi.fn(async () => open()),
    openTarget: vi.fn(async () => open()),
    openUpdatePage: vi.fn(async () => undefined),
    releaseTarget: vi.fn(async () => undefined),
    restoreBackup: vi.fn(async () => open()),
    saveBackupFile: vi.fn(async (): Promise<DesktopSaveResult> => ({ canceled: false, saved: true })),
    saveMateriaLoadoutProfiles: vi.fn(async () => undefined),
    saveSaveFile: vi.fn<DesktopBridge["saveSaveFile"]>(async (_bytes, filename, target) => ({ canceled: false, filename, saved: true, target })),
    saveSaveFileAs: vi.fn<DesktopBridge["saveSaveFileAs"]>(async () => ({ canceled: false, filename: "ff7rebirth009.sav", saved: true, target: "target-as" })),
    setNativeTexts: vi.fn(async () => undefined),
    setUnsavedEdits: vi.fn(async () => undefined),
  } satisfies DesktopBridge;

  return { bridge, events };
}

let desktop: ReturnType<typeof createBridge>;

beforeEach(() => {
  desktop = createBridge();
  window.ff7Desktop = desktop.bridge;
  window.location.hash = "";
});

afterEach(() => {
  cleanup();
  window.ff7Desktop = undefined;
  window.location.hash = "";
});

async function openSave() {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: /select save file/i }));
  await screen.findAllByText("Party & Builds", {}, LONG);
  await user.click(screen.getAllByRole("link", { name: /^general$/i })[0]);
  const gil = await screen.findByRole<HTMLInputElement>("textbox", { name: "Gil" }, LONG);
  const type = async (value: string, commit = true) => {
    await user.clear(gil);
    await user.type(gil, commit ? `${value}{Enter}` : value);
  };

  return { gil, type, user };
}

const saveButton = () => screen.getByRole("button", { name: "Save" });
const lastSave = () => desktop.bridge.saveSaveFile.mock.lastCall!;

describe("saving on desktop", () => {
  it("writes the number that is still being typed, to the opened file", async () => {
    const { gil, type } = await openSave();

    await type("654321", false);
    act(() => desktop.events.save!());
    await waitFor(() => expect(desktop.bridge.saveSaveFile).toHaveBeenCalledTimes(1), LONG);

    expect(gilOf(lastSave()[0])).toBe(654321);
    expect(lastSave().slice(1)).toEqual(["ff7rebirth001.sav", "target-1", false]);
    expect(gil).toHaveValue("654321");
    await waitFor(() => expect(desktop.bridge.setUnsavedEdits).toHaveBeenLastCalledWith(false));
  }, 30_000);

  it("keeps an edit made during the write unsaved, and ignores a second Save meanwhile", async () => {
    const { type, user } = await openSave();
    let finish: (() => void) | undefined;

    desktop.bridge.saveSaveFile.mockImplementationOnce((_bytes, filename, target) => new Promise((resolve) => {
      finish = () => resolve({ canceled: false, filename, saved: true, target });
    }));
    await type("111");
    await user.click(saveButton());
    await waitFor(() => expect(finish).toBeDefined(), LONG);
    await type("222");
    act(() => desktop.events.save!());
    await act(async () => finish!());

    expect(desktop.bridge.saveSaveFile).toHaveBeenCalledTimes(1);
    expect((await screen.findAllByText("Unsaved changes")).length).toBeGreaterThan(0);
    expect(desktop.bridge.setUnsavedEdits).toHaveBeenLastCalledWith(true);
  }, 30_000);

  it("asks when the file changed on disk, and only overwrites after that answer", async () => {
    const { type, user } = await openSave();
    const conflict: DesktopSaveResult = { canceled: false, changedAt: "2026-12-22T18:00:00.000Z", conflict: true, saved: false };

    desktop.bridge.saveSaveFile.mockResolvedValueOnce(conflict).mockResolvedValueOnce(conflict);
    await type("111");
    await user.click(saveButton());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getAllByText("Unsaved changes").length).toBeGreaterThan(0);

    await user.click(saveButton());
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Replace anyway" }));
    await waitFor(() => expect(desktop.bridge.saveSaveFile).toHaveBeenCalledTimes(3));
    expect(desktop.bridge.saveSaveFile.mock.calls.map((call) => call[3])).toEqual([false, false, true]);
  }, 30_000);

  it("saves and then closes when the close question was answered with Save, but stays open if that fails", async () => {
    const { type } = await openSave();

    await type("111");
    desktop.bridge.saveSaveFile.mockResolvedValueOnce({ canceled: false, error: "EPERM", errorCode: "locked", saved: false });
    act(() => desktop.events.saveAndClose!());
    expect(await screen.findByText(/another program is using this file/i, {}, LONG)).toBeInTheDocument();
    expect(desktop.bridge.closeWindow).not.toHaveBeenCalled();

    act(() => desktop.events.saveAndClose!());
    await waitFor(() => expect(desktop.bridge.closeWindow).toHaveBeenCalledTimes(1), LONG);
  }, 30_000);

  it("gives the file back when the save is ejected", async () => {
    const { user } = await openSave();

    await user.click(screen.getByRole("button", { name: /^eject/i }));
    expect(desktop.bridge.releaseTarget).toHaveBeenCalledWith("target-1");
  }, 30_000);
});

describe("Update Ready", () => {
  const downloaded = () => act(() => desktop.events.update!({ info: { version: "9.9.9" }, type: "downloaded" }));
  const updateDialog = () => screen.findByRole("dialog", { name: "Update Ready" }, LONG);

  it("shows on the start screen, also when the download ended before the page listened", async () => {
    desktop.bridge.checkForUpdates.mockResolvedValueOnce({ type: "downloaded" });
    render(<App />);
    expect(await updateDialog()).toBeInTheDocument();
  });

  it("closes with Later, stays closed, and comes back from the top bar", async () => {
    const { user } = await openSave();

    downloaded();
    await user.click(within(await updateDialog()).getByRole("button", { name: "Later" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    downloaded();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Restart to update" }));
    expect(await updateDialog()).toBeInTheDocument();
    expect(desktop.bridge.installUpdate).not.toHaveBeenCalled();
  }, 30_000);

  it("does not start the installer when the unsaved edits could not be saved", async () => {
    const { type, user } = await openSave();

    await type("111");
    downloaded();
    desktop.bridge.saveSaveFile.mockResolvedValueOnce({ canceled: false, errorCode: "locked", saved: false });
    await user.click(within(await updateDialog()).getByRole("button", { name: "Save and restart" }));
    await screen.findByText(/another program is using this file/i, {}, LONG);
    expect(desktop.bridge.installUpdate).not.toHaveBeenCalled();

    await user.click(within(await updateDialog()).getByRole("button", { name: "Save and restart" }));
    await waitFor(() => expect(desktop.bridge.installUpdate).toHaveBeenCalledTimes(1), LONG);
  }, 30_000);
});
