export const DESKTOP_SAVE_FILE_PATTERN = /^ff7rebirth([0-9]+)\.sav$/i;
/** Backup copies keep the slot prefix but never look like a live slot file. */
export const DESKTOP_BACKUP_FILE_PATTERN = /^ff7rebirth[0-9]+\.[A-Za-z0-9._-]+\.(sav|bak)$/i;

export type DesktopSaveErrorCode =
  | "backup-failed"
  | "invalid-backup-name"
  | "invalid-name"
  | "locked"
  | "read-failed"
  | "too-large"
  | "write-failed";

export interface DesktopOpenSaveResult {
  /** Restoring a backup: where the version it replaced was copied to. */
  backupPath?: string;
  bytes?: ArrayBuffer;
  canceled: boolean;
  error?: string;
  errorCode?: DesktopSaveErrorCode;
  filename?: string;
  path?: string;
  /** Opaque id of the opened file. Save writes to this file and no other. */
  target?: string;
}

export interface DesktopSaveResult {
  /** Path of the `.bak` copy of the version this save replaced. */
  backupPath?: string;
  canceled: boolean;
  /** Set with `conflict`: when the file on disk was last changed (ISO time). */
  changedAt?: string;
  /** The file changed on disk since it was opened or last saved. Nothing was written. */
  conflict?: boolean;
  error?: string;
  errorCode?: DesktopSaveErrorCode;
  filename?: string;
  path?: string;
  saved: boolean;
  target?: string;
}

export interface DesktopBackup {
  /** A version this app wrote itself, not one made by the game. */
  edited: boolean;
  filename: string;
  gil: number;
  playtimeSeconds: number;
  /** When the backup was made (ISO time), if its name says so. */
  replacedAt?: string;
  /** When the saved game itself was written (ISO time). */
  savedAt: string;
}

export interface DesktopFoundSave {
  filename: string;
  /** Name of the folder it is in (the Steam or Epic account number). */
  folder: string;
  gil: number;
  playtimeSeconds: number;
  savedAt: string;
  target: string;
}

/** Text the main process shows itself (menu, close question). The page sends it in the user's language. */
export const DEFAULT_NATIVE_TEXTS = {
  actualSize: "Actual Size",
  cancel: "Cancel",
  checkForUpdates: "Check for Updates",
  closeDetail: "Your changes to the open save file have not been written to disk.",
  closeMessage: "Save your changes before closing?",
  crashMessage: "The editor stopped working and has to be reloaded. Changes that were not saved are lost.",
  devTools: "Toggle Developer Tools",
  dontSave: "Don't Save",
  file: "File",
  fullScreen: "Full Screen",
  hangMessage: "The editor is not responding. You can wait, or reload it. Reloading loses changes that were not saved.",
  help: "Help",
  open: "Open Save",
  openLogs: "Open Log Folder",
  openReleases: "Open GitHub Releases",
  quit: "Exit",
  reload: "Reload",
  reloadMessage: "Reload and lose your unsaved changes?",
  save: "Save",
  saveFileType: "FF7 Rebirth Save",
  view: "View",
  wait: "Wait",
  zoomIn: "Zoom In",
  zoomOut: "Zoom Out",
} as const;

export type DesktopNativeTexts = Record<keyof typeof DEFAULT_NATIVE_TEXTS, string>;

const MAX_NATIVE_TEXT_LENGTH = 300;

/** Takes the known texts from an untrusted payload; anything missing or odd stays English. */
export function readNativeTexts(value: unknown): DesktopNativeTexts {
  const texts: DesktopNativeTexts = { ...DEFAULT_NATIVE_TEXTS };

  if (value && typeof value === "object") {
    for (const key of Object.keys(texts) as (keyof DesktopNativeTexts)[]) {
      const text = (value as Record<string, unknown>)[key];

      if (typeof text === "string" && text.trim() && text.length <= MAX_NATIVE_TEXT_LENGTH) {
        texts[key] = text;
      }
    }
  }

  return texts;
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
  /** Closes the window without asking again: the page has just saved. */
  closeWindow: () => Promise<void>;
  downloadUpdate: () => Promise<DesktopUpdateEvent>;
  findSaves: () => Promise<DesktopFoundSave[]>;
  getAppVersion: () => Promise<string>;
  /** Resolves false, without starting the installer, when there are unsaved edits and `discardUnsaved` is not set. */
  installUpdate: (discardUnsaved?: boolean) => Promise<boolean>;
  listBackups: (target: string) => Promise<DesktopBackup[]>;
  loadMateriaLoadoutProfiles: () => Promise<string | undefined>;
  /** Settings that version 1.3 and older kept under the page's previous address. Empty after the first start. */
  oldSettings: Record<string, string>;
  openUpdatePage: () => Promise<void>;
  onOpenRequest: (callback: () => void) => () => void;
  /** The user chose Save in the close question: save, then call closeWindow. */
  onSaveAndCloseRequest: (callback: () => void) => () => void;
  onSaveRequest: (callback: () => void) => () => void;
  onUpdateEvent: (callback: (event: DesktopUpdateEvent) => void) => () => void;
  /** Opens a file that was dropped on the window, so that Save can write back to it. */
  openDroppedFile: (file: File) => Promise<DesktopOpenSaveResult>;
  openSaveFile: () => Promise<DesktopOpenSaveResult>;
  /** Reads the file behind `target` again, as it is on disk now. */
  openTarget: (target: string) => Promise<DesktopOpenSaveResult>;
  /** The save was closed; its target can no longer be written to. */
  releaseTarget: (target: string) => Promise<void>;
  restoreBackup: (target: string, backupFilename: string) => Promise<DesktopOpenSaveResult>;
  /** Without a target (the page only has bytes) this asks where to save. */
  saveSaveFile: (bytes: ArrayBuffer, suggestedName: string, target?: string, overwriteChanged?: boolean) => Promise<DesktopSaveResult>;
  saveSaveFileAs: (bytes: ArrayBuffer, suggestedName: string, target?: string) => Promise<DesktopSaveResult>;
  /** Writes a backup copy via a save dialog without changing the file that Save writes to. */
  saveBackupFile: (bytes: ArrayBuffer, suggestedName: string, target?: string) => Promise<DesktopSaveResult>;
  saveMateriaLoadoutProfiles: (contents: string) => Promise<void>;
  setNativeTexts: (texts: DesktopNativeTexts) => Promise<void>;
  /** Tells the main process whether closing now would lose edits. */
  setUnsavedEdits: (unsaved: boolean) => Promise<void>;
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
