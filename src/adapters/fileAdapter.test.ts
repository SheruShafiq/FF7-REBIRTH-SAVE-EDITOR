import { afterEach, describe, expect, it, vi } from "vitest";

import { hasDesktopBridge, saveEditedFile } from "./fileAdapter";
import type { DesktopBridge } from "../desktop/desktopBridge";

const originalBridge = window.ff7Desktop;

describe("fileAdapter", () => {
  afterEach(() => {
    window.ff7Desktop = originalBridge;
    vi.restoreAllMocks();
  });

  it("detects the desktop bridge when Electron exposes it", () => {
    window.ff7Desktop = createDesktopBridge();

    expect(hasDesktopBridge()).toBe(true);
  });

  it("saves to the opened file's target and to no other", async () => {
    const bridge = createDesktopBridge();
    window.ff7Desktop = bridge;
    const bytes = new ArrayBuffer(1);

    await saveEditedFile("ff7rebirth001.sav", bytes, false, { target: "slot-1" });
    expect(bridge.saveSaveFile).toHaveBeenLastCalledWith(bytes, "ff7rebirth001.sav", "slot-1", false);

    // A save that was not opened from a file has no target; the main process then asks where to save.
    await saveEditedFile("ff7rebirth002.sav", bytes);
    expect(bridge.saveSaveFile).toHaveBeenLastCalledWith(bytes, "ff7rebirth002.sav", undefined, false);
  });

  it("keeps dirty state available to callers when desktop save is canceled", async () => {
    window.ff7Desktop = createDesktopBridge({
      saveSaveFile: vi.fn().mockResolvedValue({
        canceled: true,
        saved: false,
      }),
    });

    await expect(saveEditedFile("ff7rebirth001.sav", new ArrayBuffer(1))).resolves.toMatchObject({
      canceled: true,
      saved: false,
    });
  });
});

function createDesktopBridge(overrides: Partial<DesktopBridge> = {}): DesktopBridge {
  return {
    checkForUpdates: vi.fn(),
    downloadUpdate: vi.fn(),
    getAppVersion: vi.fn(),
    installUpdate: vi.fn(),
    openUpdatePage: vi.fn(),
    onOpenRequest: vi.fn(),
    onSaveRequest: vi.fn(),
    onUpdateEvent: vi.fn(),
    openSaveFile: vi.fn(),
    saveSaveFile: vi.fn(),
    saveSaveFileAs: vi.fn(),
    saveBackupFile: vi.fn(),
    ...overrides,
  } as DesktopBridge;
}
