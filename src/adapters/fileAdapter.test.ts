import { afterEach, describe, expect, it, vi } from "vitest";

import { hasDesktopBridge, openDesktopSaveFile, saveEditedFile } from "./fileAdapter";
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

  it("opens desktop files through the preload bridge", async () => {
    window.ff7Desktop = createDesktopBridge({
      openSaveFile: vi.fn().mockResolvedValue({
        bytes: new Uint8Array([1, 2, 3]).buffer,
        canceled: false,
        filename: "ff7rebirth001.sav",
      }),
    });

    const file = await openDesktopSaveFile();

    expect(file?.name).toBe("ff7rebirth001.sav");
    expect(await file?.arrayBuffer()).toEqual(new Uint8Array([1, 2, 3]).buffer);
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
