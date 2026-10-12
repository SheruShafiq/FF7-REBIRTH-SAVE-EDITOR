import { describe, expect, it } from "vitest";

import { isDesktopUpdateEvent, isValidDesktopBackupFilename, isValidDesktopSaveFilename } from "./desktopBridge";

describe("desktopBridge", () => {
  it("validates Rebirth save filenames for native dialogs", () => {
    expect(isValidDesktopSaveFilename("ff7rebirth001.sav")).toBe(true);
    expect(isValidDesktopSaveFilename("FF7REBIRTH029.SAV")).toBe(true);
    expect(isValidDesktopSaveFilename("ff7remake001.sav")).toBe(false);
    expect(isValidDesktopSaveFilename("ff7rebirth.sav")).toBe(false);
  });

  it("guards desktop update IPC events", () => {
    expect(isDesktopUpdateEvent({ type: "available" })).toBe(true);
    expect(isDesktopUpdateEvent({ type: "downloaded" })).toBe(true);
    expect(isDesktopUpdateEvent({ type: "surprise" })).toBe(false);
    expect(isDesktopUpdateEvent(null)).toBe(false);
  });
});

describe("desktop backup filenames", () => {
  it("accepts backup names but never a live slot name", () => {
    expect(isValidDesktopBackupFilename("ff7rebirth001.original-backup-20261012-101500.sav")).toBe(true);
    expect(isValidDesktopBackupFilename("ff7rebirth001.backup.bak")).toBe(true);
    expect(isValidDesktopBackupFilename("ff7rebirth001.sav")).toBe(false);
    expect(isValidDesktopBackupFilename("other.backup.sav")).toBe(false);
  });
});
