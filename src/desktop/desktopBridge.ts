export const DESKTOP_SAVE_FILE_PATTERN = /^ff7rebirth([0-9]+)\.sav$/i;
/** Backup copies keep the slot prefix but never look like a live slot file. */
export const DESKTOP_BACKUP_FILE_PATTERN = /^ff7rebirth[0-9]+\.[A-Za-z0-9._-]+\.(sav|bak)$/i;

export interface DesktopOpenSaveResult {
  bytes?: ArrayBuffer;
  canceled: boolean;
  error?: string;
  filename?: string;
  path?: string;
}

export interface DesktopSaveResult {
  /** Path of the `.bak` copy made of the previous file contents, when one was created this save. */
  backupPath?: string;
  canceled: boolean;
  error?: string;
  filename?: string;
  path?: string;
  saved: boolean;
}

export interface DesktopUpdateInfo {
  files?: unknown[];
  releaseDate?: string;
  releaseName?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  version?: string;
}

export interface DesktopUpdateProgress {
  bytesPerSecond?: number;
  percent?: number;
  total?: number;
  transferred?: number;
}

export type DesktopUpdateEventType =
  | "checking"
  | "available"
  | "not-available"
  | "downloading"
  | "downloaded"
  | "error";

export interface DesktopUpdateEvent {
  error?: string;
  info?: DesktopUpdateInfo;
  installable?: boolean;
  manual?: boolean;
  progress?: DesktopUpdateProgress;
  type: DesktopUpdateEventType;
}

export interface DesktopBridge {
  checkForUpdates: (manual?: boolean) => Promise<DesktopUpdateEvent>;
  downloadUpdate: () => Promise<DesktopUpdateEvent>;
  getAppVersion: () => Promise<string>;
  installUpdate: () => Promise<void>;
  loadMateriaLoadoutProfiles: () => Promise<string | undefined>;
  openUpdatePage: () => Promise<void>;
  onOpenRequest: (callback: () => void) => () => void;
  onSaveRequest: (callback: () => void) => () => void;
  onUpdateEvent: (callback: (event: DesktopUpdateEvent) => void) => () => void;
  openSaveFile: () => Promise<DesktopOpenSaveResult>;
  saveSaveFile: (bytes: ArrayBuffer, suggestedName: string) => Promise<DesktopSaveResult>;
  saveSaveFileAs: (bytes: ArrayBuffer, suggestedName: string) => Promise<DesktopSaveResult>;
  /** Writes a backup copy via a save dialog without changing the file that Save writes to. */
  saveBackupFile: (bytes: ArrayBuffer, suggestedName: string) => Promise<DesktopSaveResult>;
  saveMateriaLoadoutProfiles: (contents: string) => Promise<void>;
}

export function isValidDesktopSaveFilename(filename: string): boolean {
  return DESKTOP_SAVE_FILE_PATTERN.test(filename);
}

export function isValidDesktopBackupFilename(filename: string): boolean {
  return DESKTOP_BACKUP_FILE_PATTERN.test(filename);
}

export function isDesktopUpdateEvent(value: unknown): value is DesktopUpdateEvent {
  if (!value || typeof value !== "object") {
    return false;
  }

  const type = (value as { type?: unknown }).type;

  return (
    type === "checking" ||
    type === "available" ||
    type === "not-available" ||
    type === "downloading" ||
    type === "downloaded" ||
    type === "error"
  );
}
