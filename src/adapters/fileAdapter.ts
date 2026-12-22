import { saveAs } from "file-saver";

import type { DesktopSaveResult } from "../desktop/desktopBridge";

export type SaveAdapterResult = DesktopSaveResult;

export async function openBrowserFile(file: File): Promise<File> {
  return file;
}

export function hasDesktopBridge(): boolean {
  return typeof window !== "undefined" && Boolean(window.ff7Desktop);
}

export async function saveEditedFile(
  filename: string,
  buffer: ArrayBuffer,
  forceSaveAs = false,
  { overwriteChanged = false, target }: { overwriteChanged?: boolean; target?: string } = {},
): Promise<SaveAdapterResult> {
  if (hasDesktopBridge()) {
    return forceSaveAs
      ? window.ff7Desktop!.saveSaveFileAs(buffer, filename, target)
      : window.ff7Desktop!.saveSaveFile(buffer, filename, target, overwriteChanged);
  }

  downloadSave(filename, buffer);

  return {
    canceled: false,
    filename,
    saved: true,
  };
}

/** Writes a backup copy. On desktop this never changes which file Save overwrites. */
export async function saveBackupFile(filename: string, buffer: ArrayBuffer, target?: string): Promise<SaveAdapterResult> {
  if (hasDesktopBridge()) {
    return window.ff7Desktop!.saveBackupFile(buffer, filename, target);
  }

  downloadSave(filename, buffer);

  return {
    canceled: false,
    filename,
    saved: true,
  };
}

export function downloadSave(filename: string, buffer: ArrayBuffer): void {
  const blob = new Blob([buffer], {
    type: "application/octet-stream",
  });

  saveAs(blob, filename);
}
