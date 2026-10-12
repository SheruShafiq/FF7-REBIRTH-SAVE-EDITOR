import { saveAs } from "file-saver";

import type { DesktopSaveResult } from "../desktop/desktopBridge";

export interface SaveAdapterResult {
  /** Desktop only: where the original was copied before it was overwritten. */
  backupPath?: string;
  canceled: boolean;
  error?: string;
  filename?: string;
  saved: boolean;
}

export async function openBrowserFile(file: File): Promise<File> {
  return file;
}

export function hasDesktopBridge(): boolean {
  return typeof window !== "undefined" && Boolean(window.ff7Desktop);
}

export async function openDesktopSaveFile(): Promise<File | undefined> {
  if (!hasDesktopBridge()) {
    return undefined;
  }

  const result = await window.ff7Desktop!.openSaveFile();

  if (result.canceled) {
    return undefined;
  }

  if (result.error) {
    throw new Error(result.error);
  }

  if (!result.bytes || !result.filename) {
    throw new Error("The selected save file could not be read.");
  }

  return new File([result.bytes], result.filename, {
    type: "application/octet-stream",
  });
}

export async function saveEditedFile(filename: string, buffer: ArrayBuffer, forceSaveAs = false): Promise<SaveAdapterResult> {
  if (hasDesktopBridge()) {
    const result = forceSaveAs
      ? await window.ff7Desktop!.saveSaveFileAs(buffer, filename)
      : await window.ff7Desktop!.saveSaveFile(buffer, filename);

    return toSaveAdapterResult(result);
  }

  downloadSave(filename, buffer);

  return {
    canceled: false,
    filename,
    saved: true,
  };
}

/** Writes a backup copy. On desktop this never changes which file Save overwrites. */
export async function saveBackupFile(filename: string, buffer: ArrayBuffer): Promise<SaveAdapterResult> {
  if (hasDesktopBridge()) {
    return toSaveAdapterResult(await window.ff7Desktop!.saveBackupFile(buffer, filename));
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

function toSaveAdapterResult(result: DesktopSaveResult): SaveAdapterResult {
  return {
    backupPath: result.backupPath,
    canceled: result.canceled,
    error: result.error,
    filename: result.filename,
    saved: result.saved,
  };
}
