/* eslint-disable react-refresh/only-export-components -- provider modules co-locate their hooks/helpers (fast-refresh DX only). */
/**
 * Owns the RebirthSaveEditor instance and the loaded save lifecycle:
 * open (browser picker / desktop bridge / drag-drop), export with inventory
 * safety rails, backups, dirty tracking, and the diff snapshot.
 * On desktop the save keeps the target id of the file it was opened from, and
 * only that file is ever written to.
 * Extracted from the old monolithic App.tsx.
 */
import type { TFunction } from "i18next";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { clearRequestedPath, requestedPath } from "../app/requestedPath";
import { hasDesktopBridge, openBrowserFile, saveBackupFile, saveEditedFile } from "../adapters/fileAdapter";
import { toSaveLoadFailureCode, track, type SaveLoadInput } from "../analytics";
import { offerPutBackHelp } from "../components/putBackStore";
import type { FeatureSection, InventorySafetyIssue, SaveFile } from "../core/model";
import type { DesktopOpenSaveResult, DesktopSaveErrorCode } from "../desktop/desktopBridge";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { localizeCharacterNameByEnglishName } from "../i18nUtils";
import { playSfx } from "../sfx";
import { useToast } from "./toastContext";

export interface PendingSafetyExport {
  forceSaveAs: boolean;
  warnings: InventorySafetyIssue[];
}

/** Desktop: what to do when the file on disk changed since it was opened or last saved. */
export type ConflictChoice = "cancel" | "overwrite" | "reload" | "save-as";

export interface PendingConflict {
  changedAt?: string;
  filename: string;
}

/** Desktop: the slot whose backups are shown in the restore dialog. */
export interface BackupSlot {
  filename: string;
  target: string;
}

interface SaveContextValue {
  editor: RebirthSaveEditor;
  saveFile: SaveFile | undefined;
  sections: FeatureSection[];
  isValidSave: boolean;
  isLoading: boolean;
  desktopRuntime: boolean;
  gil: number;
  playtime: string;
  snapshotBytes: ArrayBuffer | null;
  pendingSafetyExport: PendingSafetyExport | null;
  /** Increments on every editor mutation so memoized rows re-read the save. */
  revision: number;
  /** Re-render after any editor mutation. */
  notifyChange: () => void;
  openFile: () => Promise<void>;
  /** `input` only says how the file was chosen (file picker by default, or drag-and-drop). */
  loadFile: (file: File | undefined, input?: SaveLoadInput) => Promise<void>;
  /** Desktop: opens a slot from the found-saves list. */
  openTarget: (target: string) => Promise<void>;
  /** Resolves true once the save is written and nothing is left unsaved. */
  exportSave: (forceSaveAs?: boolean) => Promise<boolean>;
  createBackup: () => Promise<void>;
  setSnapshotBytes: (bytes: ArrayBuffer | null) => void;
  resolveSafetyExport: (proceed: boolean) => void;
  /** Problems that stopped the last save. */
  blockingIssues: InventorySafetyIssue[];
  clearBlockingIssues: () => void;
  /** True while the player is asked whether unsaved edits may be thrown away. */
  pendingDiscard: boolean;
  resolveDiscard: (discard: boolean) => void;
  pendingConflict: PendingConflict | null;
  resolveConflict: (choice: ConflictChoice) => void;
  /** Desktop: the open save as a backup slot; undefined when it was not opened from a file. */
  currentSlot: BackupSlot | undefined;
  backupSlot: BackupSlot | null;
  showBackups: (slot: BackupSlot | null) => void;
  restoreBackup: (slot: BackupSlot, backupFilename: string) => Promise<boolean>;
  ejectSave: () => Promise<void>;
  /**
   * The in-memory edited save as bytes, for crash recovery. Never throws;
   * returns null when no valid save is loaded.
   */
  getRecoverySave: () => RecoverySave | null;
}

export interface RecoverySave {
  bytes: ArrayBuffer;
  filename: string;
}

type EditorModule = typeof import("../domain/rebirth/RebirthSaveEditor");

/**
 * The editor (and the 300KB+ save template it pulls in) is only needed once a
 * file is chosen, so it is loaded on demand instead of with the first route.
 */
let editorModulePromise: Promise<EditorModule> | undefined;
function loadEditorModule(): Promise<EditorModule> {
  editorModulePromise ??= import("../domain/rebirth/RebirthSaveEditor").catch((error: unknown) => {
    editorModulePromise = undefined;
    throw error;
  });
  return editorModulePromise;
}

/** Stand-in used before the first save is loaded; every call reports "no save loaded". */
const UNLOADED_EDITOR = new Proxy({}, {
  get(_target, property) {
    if (property === "then" || typeof property === "symbol") return undefined;
    return () => { throw new Error("No save file is loaded."); };
  },
}) as RebirthSaveEditor;

/**
 * Number fields keep a draft until they lose focus. Commit it before the save
 * is written or compared, then give the field its focus back.
 */
function commitActiveField(): void {
  const field = document.activeElement;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
  flushSync(() => field.blur());
  if (field.isConnected && document.activeElement === document.body) {
    field.focus({ preventScroll: true });
    try {
      field.setSelectionRange(field.value.length, field.value.length);
    } catch {
      // Not a text field (checkbox, range, ...).
    }
  }
}

const SaveContext = createContext<SaveContextValue | null>(null);

export function useSave(): SaveContextValue {
  const ctx = useContext(SaveContext);
  if (!ctx) throw new Error("useSave must be used within SaveProvider");
  return ctx;
}

export function SaveProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const editorRef = useRef<RebirthSaveEditor | null>(null);
  const [loadedEditor, setLoadedEditor] = useState<RebirthSaveEditor | null>(null);
  const editor = loadedEditor ?? UNLOADED_EDITOR;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadingRef = useRef(false);
  /** Untouched bytes of the file as it was opened, used by "Backup". */
  const originalRef = useRef<{ bytes: ArrayBuffer; filename: string } | null>(null);
  /** The opened file is a backup or a renamed copy, so Save asks where to write. */
  const forceSaveAsRef = useRef(false);
  /** Desktop only: id of the file this save was opened from; the only file Save writes to. */
  const targetRef = useRef<string | undefined>(undefined);
  /** Goes up when another save is loaded or this one is closed, so a finished write can tell. */
  const documentRef = useRef(0);
  const savingRef = useRef(false);
  const safetyAnswerRef = useRef<((proceed: boolean) => void) | null>(null);
  const conflictAnswerRef = useRef<((choice: ConflictChoice) => void) | null>(null);
  const [saveFile, setSaveFile] = useState<SaveFile | undefined>();
  const [sections, setSections] = useState<FeatureSection[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [snapshotBytes, setSnapshotBytes] = useState<ArrayBuffer | null>(null);
  const [pendingSafetyExport, setPendingSafetyExport] = useState<PendingSafetyExport | null>(null);
  const [blockingIssues, setBlockingIssues] = useState<InventorySafetyIssue[]>([]);
  const [pendingDiscard, setPendingDiscard] = useState(false);
  const discardAnswerRef = useRef<((discard: boolean) => void) | null>(null);
  const [pendingConflict, setPendingConflict] = useState<PendingConflict | null>(null);
  const [currentTarget, setCurrentTarget] = useState<string | undefined>();
  const [backupSlot, showBackups] = useState<BackupSlot | null>(null);
  const [revision, setRevision] = useState(0);
  const desktopRuntime = hasDesktopBridge();

  const isValidSave = Boolean(saveFile?.validation.isValid);
  const gil = isValidSave ? readGil(editor) : 0;
  const playtimeSeconds = isValidSave ? readPlaytimeSeconds(saveFile!.dataView) : 0;
  const playtime = formatDuration(playtimeSeconds);

  const notifyChange = useCallback(() => {
    setRevision((value) => value + 1);
    try {
      const current = editorRef.current?.getSaveFile();
      if (current) setSaveFile(current);
    } catch {
      // Nothing loaded (e.g. ejected while an async operation finished).
    }
  }, []);

  const hasUnsavedEdits = useCallback((): boolean => {
    try {
      return editorRef.current?.getSaveFile().dirty === true;
    } catch {
      return false;
    }
  }, []);

  const resolveDiscard = useCallback((discard: boolean): void => {
    setPendingDiscard(false);
    discardAnswerRef.current?.(discard);
    discardAnswerRef.current = null;
  }, []);

  /** Asks in a dialog, because a controller cannot answer the browser's own question. */
  const confirmDiscardUnsaved = useCallback(async (): Promise<boolean> => {
    commitActiveField();
    if (!hasUnsavedEdits()) return true;
    discardAnswerRef.current?.(false);
    return new Promise((resolve) => {
      discardAnswerRef.current = resolve;
      setPendingDiscard(true);
    });
  }, [hasUnsavedEdits]);

  const clearBlockingIssues = useCallback((): void => setBlockingIssues([]), []);

  const getRecoverySave = useCallback((): RecoverySave | null => {
    try {
      const current = editorRef.current;
      if (!current) return null;
      return { bytes: current.export({ markClean: false }), filename: current.getSaveFile().filename };
    } catch {
      return null;
    }
  }, []);

  const setTarget = useCallback((target: string | undefined): void => {
    const previous = targetRef.current;
    if (previous && previous !== target) void window.ff7Desktop?.releaseTarget(previous);
    targetRef.current = target;
    setCurrentTarget(target);
  }, []);

  const resolveSafetyExport = useCallback((proceed: boolean): void => {
    setPendingSafetyExport(null);
    if (!proceed && safetyAnswerRef.current) playSfx("cancel");
    safetyAnswerRef.current?.(proceed);
    safetyAnswerRef.current = null;
  }, []);

  const resolveConflict = useCallback((choice: ConflictChoice): void => {
    setPendingConflict(null);
    conflictAnswerRef.current?.(choice);
    conflictAnswerRef.current = null;
  }, []);

  /** Called whenever the open save is replaced or closed: questions about the old one are void. */
  const startNewDocument = useCallback((target: string | undefined): void => {
    documentRef.current += 1;
    resolveSafetyExport(false);
    resolveConflict("cancel");
    resolveDiscard(false);
    setBlockingIssues([]);
    showBackups(null);
    setTarget(target);
  }, [resolveConflict, resolveDiscard, resolveSafetyExport, setTarget]);

  /** Returns true when the file replaced the current save. */
  const loadFileInternal = useCallback(async (file: File | undefined, confirmed: boolean, input: SaveLoadInput, saveTarget?: string): Promise<boolean> => {
    if (!file || loadingRef.current) return false;
    loadingRef.current = true;
    setIsLoading(true);
    try {
      const browserFile = await openBrowserFile(file);
      const buffer = await browserFile.arrayBuffer();
      const editorModule = await loadEditorModule();

      // Validate before touching the editor: a bad file must leave the
      // currently open save (and its unsaved edits) exactly as it was.
      const validation = editorModule.validateRebirthSave(browserFile.name, buffer);
      if (!validation.isValid) {
        // Analytics gets the fixed validation code only, never the message or the file name.
        track("save_load_failed", { code: toSaveLoadFailureCode(validation.code) });
        toast.error(localizeValidationMessage(validation, t));
        return false;
      }
      if (!confirmed && !(await confirmDiscardUnsaved())) {
        playSfx("cancel");
        return false;
      }

      const target = editorRef.current ?? new editorModule.RebirthSaveEditor();
      const previous = editorRef.current ? getRecoverySave() : null;
      const previousOriginal = originalRef.current;
      const wasDirty = hasUnsavedEdits();
      try {
        const loaded = target.loadArrayBuffer(browserFile.name, buffer);
        if (!loaded.validation.isValid) {
          throw new Error(loaded.validation.message || "Not a valid save file.");
        }
        const nextSections = target.getFeatureSections();
        editorRef.current = target;
        // The editor keeps an untouched copy of the opened bytes; share it (read-only)
        // for "Backup" and the diff baseline instead of cloning a ~23 MB buffer again.
        originalRef.current = { bytes: loaded.originalBytes, filename: browserFile.name };
        startNewDocument(saveTarget);
        // A backup or renamed copy is never saved over; Save asks for a place instead.
        forceSaveAsRef.current = loaded.filename.toLowerCase() !== browserFile.name.toLowerCase();
        setLoadedEditor(target);
        setSaveFile(loaded);
        setSections(nextSections);
        setSnapshotBytes(loaded.originalBytes);
      } catch (swapError) {
        // The editor already dropped the previous save; put it back with its original baseline and dirty flag.
        if (previous) {
          try {
            target.restoreSnapshot(previous.filename, previous.bytes, previousOriginal?.bytes ?? previous.bytes, wasDirty);
          } catch {
            // Nothing more we can do; the error below is still reported.
          }
        }
        throw swapError;
      }

      playSfx("file_load");
      track("save_load_ok", { input });
      toast.success(t("app.saveLoaded", { defaultValue: "Save loaded: {{filename}}", filename: browserFile.name }));
      navigate(requestedPath());
      return true;
    } catch (loadError) {
      track("save_load_failed", { code: "other" });
      toast.error(localizeKnownError(loadError, t, "validation.invalidSave"));
      return false;
    } finally {
      loadingRef.current = false;
      setIsLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [confirmDiscardUnsaved, getRecoverySave, hasUnsavedEdits, navigate, startNewDocument, t, toast]);

  /** Loads what the desktop bridge opened. An id that ends up unused is given back. */
  const loadDesktopResult = useCallback(async (result: DesktopOpenSaveResult, confirmed: boolean, input: SaveLoadInput): Promise<boolean> => {
    if (result.canceled) return false;
    if (!result.bytes || !result.filename) {
      track("save_load_failed", { code: "other" });
      toast.error(localizeDesktopError(result.errorCode, t, "validation.openFailed"));
      return false;
    }
    const loaded = await loadFileInternal(new File([result.bytes], result.filename), confirmed, input, result.target);
    if (!loaded && result.target) void window.ff7Desktop!.releaseTarget(result.target);
    return loaded;
  }, [loadFileInternal, t, toast]);

  const loadFile = useCallback(async (file: File | undefined, input: SaveLoadInput = "picker"): Promise<void> => {
    if (file && desktopRuntime) {
      // Only the desktop app knows where a dropped file is, and Save has to write back there.
      const result = await window.ff7Desktop!.openDroppedFile(file).catch((): DesktopOpenSaveResult => ({ canceled: true }));
      if (!result.canceled) {
        await loadDesktopResult(result, false, input);
        return;
      }
    }
    await loadFileInternal(file, false, input);
  }, [desktopRuntime, loadDesktopResult, loadFileInternal]);

  const openFile = useCallback(async (): Promise<void> => {
    if (desktopRuntime) {
      if (!(await confirmDiscardUnsaved())) return;
      try {
        await loadDesktopResult(await window.ff7Desktop!.openSaveFile(), true, "native");
      } catch (openError) {
        track("save_load_failed", { code: "other" });
        toast.error(localizeKnownError(openError, t, "validation.openFailed"));
      }
      return;
    }
    fileInputRef.current?.click();
  }, [confirmDiscardUnsaved, desktopRuntime, loadDesktopResult, t, toast]);

  const openTarget = useCallback(async (target: string): Promise<void> => {
    if (!(await confirmDiscardUnsaved())) return;
    try {
      await loadDesktopResult(await window.ff7Desktop!.openTarget(target), true, "native");
    } catch (openError) {
      track("save_load_failed", { code: "other" });
      toast.error(localizeKnownError(openError, t, "validation.openFailed"));
    }
  }, [confirmDiscardUnsaved, loadDesktopResult, t, toast]);

  const restoreBackup = useCallback(async (slot: BackupSlot, backupFilename: string): Promise<boolean> => {
    if (!(await confirmDiscardUnsaved())) return false;
    try {
      const result = await window.ff7Desktop!.restoreBackup(slot.target, backupFilename);
      if (!(await loadDesktopResult(result, true, "native"))) return false;
      toast.success(t("backups.restored", { filename: slot.filename }));
      return true;
    } catch (restoreError) {
      toast.error(localizeKnownError(restoreError, t, "validation.selectedSaveReadFailed"));
      return false;
    }
  }, [confirmDiscardUnsaved, loadDesktopResult, t, toast]);

  /** Desktop: the file on disk is newer than the open save. Returns what a chosen save did, or undefined. */
  const settleConflict = useCallback(async (filename: string, bytes: ArrayBuffer, changedAt: string | undefined) => {
    const target = targetRef.current;
    const choice = await new Promise<ConflictChoice>((resolve) => {
      conflictAnswerRef.current = resolve;
      setPendingConflict({ changedAt, filename });
      playSfx("modal_open");
    });
    if (choice === "save-as") return saveEditedFile(filename, bytes, true, { target });
    if (choice === "overwrite") return saveEditedFile(filename, bytes, false, { overwriteChanged: true, target });
    if (choice === "reload" && target) await loadDesktopResult(await window.ff7Desktop!.openTarget(target), true, "native");
    return undefined;
  }, [loadDesktopResult]);

  const exportSave = useCallback(async (forceSaveAs = false): Promise<boolean> => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try {
      commitActiveField();
      const active = editorRef.current;
      let current: SaveFile;
      try {
        if (!active) throw new Error("No save file is loaded.");
        current = active.getSaveFile();
      } catch {
        toast.info(t("app.nothingToSave", { defaultValue: "Open a save file before saving." }));
        return false;
      }
      const savedDocument = documentRef.current;
      const safety = active.validateInventorySafety();
      if (safety.errors.length > 0) {
        playSfx("cancel");
        setBlockingIssues(safety.errors);
        return false;
      }
      const warned = safety.warnings.length > 0;
      if (warned) {
        const proceed = await new Promise<boolean>((resolve) => {
          safetyAnswerRef.current = resolve;
          setPendingSafetyExport({ forceSaveAs, warnings: safety.warnings });
          playSfx("modal_open");
        });
        if (!proceed || documentRef.current !== savedDocument) return false;
      }
      const bytes = active.export({ markClean: false });
      const saveAs = forceSaveAs || forceSaveAsRef.current;
      let result = await saveEditedFile(current.filename, bytes, saveAs, { target: targetRef.current });
      if (result.conflict) {
        const settled = await settleConflict(current.filename, bytes, result.changedAt);
        if (!settled) return false;
        result = settled;
      }
      if (result.error || result.errorCode) {
        toast.error(localizeDesktopError(result.errorCode, t, "validation.saveWriteFailed"));
        return false;
      }
      if (result.canceled || !result.saved) return false;
      playSfx("file_save");
      if (!desktopRuntime) offerPutBackHelp();
      // `warned`: the inventory-safety dialog was shown and the user chose to save anyway.
      track("save_export", { mode: saveAs ? "save_as" : "save", warned });
      toast.success(t("app.saveFileWritten", { filename: result.filename ?? current.filename }));
      if (result.backupPath) {
        toast.info(t("app.previousSaveBackedUp", { defaultValue: "The previous file was backed up to {{path}}", path: result.backupPath }));
      }
      if (documentRef.current !== savedDocument) {
        // Another save was opened while this one was being written; leave that one alone.
        if (result.target) void window.ff7Desktop?.releaseTarget(result.target);
        return false;
      }
      forceSaveAsRef.current = false;
      if (result.target) setTarget(result.target);
      const written = active.markClean(result.filename, bytes);
      setSaveFile(written);
      return !written.dirty;
    } catch (saveError) {
      toast.error(localizeKnownError(saveError, t, "validation.saveWriteFailed"));
      return false;
    } finally {
      savingRef.current = false;
    }
  }, [desktopRuntime, setTarget, settleConflict, t, toast]);

  /** Writes the file exactly as it was opened (not the edited bytes). */
  const createBackup = useCallback(async (): Promise<void> => {
    try {
      const original = originalRef.current;
      if (!original) {
        toast.info(t("app.nothingToSave", { defaultValue: "Open a save file before saving." }));
        return;
      }
      const filename = backupFilename(original.filename);
      const result = await saveBackupFile(filename, original.bytes.slice(0), targetRef.current);
      if (result.error || result.errorCode) {
        toast.error(localizeDesktopError(result.errorCode, t, "validation.saveWriteFailed"));
        return;
      }
      if (!result.canceled && result.saved) {
        track("backup_made");
        toast.success(t("app.backupWritten", { defaultValue: "Backup written: {{filename}}", filename: result.filename ?? filename }));
      }
    } catch (backupError) {
      toast.error(localizeKnownError(backupError, t, "validation.saveWriteFailed"));
    }
  }, [t, toast]);

  const ejectSave = useCallback(async (): Promise<void> => {
    if (!(await confirmDiscardUnsaved())) return;
    playSfx("eject");
    track("save_closed");
    // Reset the editor too, otherwise desktop File > Save would still export the ejected save.
    editorRef.current?.reset();
    originalRef.current = null;
    forceSaveAsRef.current = false;
    startNewDocument(undefined);
    setSaveFile(undefined);
    setSections([]);
    setSnapshotBytes(null);
    clearRequestedPath();
    navigate("/");
  }, [confirmDiscardUnsaved, navigate, startNewDocument]);

  // Fetch the editor chunk right after first paint (never blocks the initial
  // render or bundle) so choosing a file does not wait on the network.
  useEffect(() => {
    const prefetch = () => { void loadEditorModule().catch(() => undefined); };
    const idle = (window as { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) {
      const handle = idle.call(window, prefetch, { timeout: 2000 });
      return () => (window as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(handle);
    }
    const timer = window.setTimeout(prefetch, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Desktop menu integration (File > Open / Save)
  useEffect(() => {
    if (!desktopRuntime) return undefined;
    const unsubOpen = window.ff7Desktop!.onOpenRequest(() => { void openFile(); });
    const unsubSave = window.ff7Desktop!.onSaveRequest(() => { void exportSave(false); });
    const unsubSaveAndClose = window.ff7Desktop!.onSaveAndCloseRequest(() => {
      void exportSave(false).then((clean) => { if (clean) void window.ff7Desktop!.closeWindow(); });
    });
    return () => { unsubOpen(); unsubSave(); unsubSaveAndClose(); };
  }, [desktopRuntime, openFile, exportSave]);

  // The desktop shell asks before closing, signing out or updating while edits are unsaved.
  const unsaved = saveFile?.dirty === true;
  useEffect(() => {
    if (desktopRuntime) void window.ff7Desktop!.setUnsavedEdits(unsaved);
  }, [desktopRuntime, unsaved]);

  // Warn before losing unsaved edits on tab close / refresh, including a number still being typed.
  const saveOpen = saveFile !== undefined;
  useEffect(() => {
    if (!saveOpen) return undefined;
    const handler = (event: BeforeUnloadEvent) => {
      commitActiveField();
      if (hasUnsavedEdits()) event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsavedEdits, saveOpen]);

  const currentFilename = saveFile?.filename;
  const currentSlot = useMemo<BackupSlot | undefined>(
    () => (currentTarget && currentFilename ? { filename: currentFilename, target: currentTarget } : undefined),
    [currentFilename, currentTarget],
  );

  const value = useMemo<SaveContextValue>(() => ({
    editor,
    saveFile,
    sections,
    isValidSave,
    isLoading,
    desktopRuntime,
    gil,
    playtime,
    snapshotBytes,
    pendingSafetyExport,
    revision,
    notifyChange,
    openFile,
    loadFile,
    openTarget,
    exportSave,
    createBackup,
    setSnapshotBytes,
    resolveSafetyExport,
    blockingIssues,
    clearBlockingIssues,
    pendingDiscard,
    resolveDiscard,
    pendingConflict,
    resolveConflict,
    currentSlot,
    backupSlot,
    showBackups,
    restoreBackup,
    ejectSave,
    getRecoverySave,
  }), [
    editor, saveFile, sections, isValidSave, isLoading, desktopRuntime, gil, playtime,
    snapshotBytes, pendingSafetyExport, revision, notifyChange, openFile, loadFile, openTarget, exportSave,
    createBackup, resolveSafetyExport, pendingConflict, resolveConflict, currentSlot, backupSlot, restoreBackup,
    blockingIssues, clearBlockingIssues, pendingDiscard, resolveDiscard, ejectSave, getRecoverySave,
  ]);

  return (
    <SaveContext.Provider value={value}>
      <input
        ref={fileInputRef}
        hidden
        type="file"
        accept=".sav,.bak"
        onChange={(event) => void loadFile(event.target.files?.[0])}
      />
      {children}
    </SaveContext.Provider>
  );
}

/* --- helpers (moved from App.tsx) ------------------------------------------- */

/** Header stats must never crash the whole app (this component sits above every error boundary). */
function readGil(editor: RebirthSaveEditor): number {
  try {
    return Number(editor.read("gil") || 0);
  } catch {
    return 0;
  }
}

function readPlaytimeSeconds(dataView: DataView): number {
  return dataView.byteLength >= 0x3c30 + 4 ? dataView.getUint32(0x3c30, true) : 0;
}

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(3, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function backupFilename(filename: string): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const now = new Date();
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return filename.replace(/\.sav$/i, `.original-backup-${stamp}.sav`);
}

/** i18n key for each `validation.code` the domain can return. */
export const VALIDATION_CODE_KEYS = {
  empty: "validation.saveEmpty",
  invalidFilename: "validation.wrongFilename",
  invalidHeader: "validation.invalidHeader",
  oversized: "validation.saveOversized",
  truncated: "validation.saveTruncated",
} as const;

type ValidationLike = Pick<SaveFile["validation"], "code" | "message">;

/**
 * Localizes a save validation result. Maps by `code` (stable) and falls back to
 * the raw message, then to a generic "not a valid save" text.
 */
export function localizeValidationMessage(validation: ValidationLike | undefined, t: TFunction): string {
  if (validation?.code) return t(VALIDATION_CODE_KEYS[validation.code]);
  return validation?.message || t("validation.invalidSave");
}

export function localizeKnownError(error: unknown, t: TFunction, fallbackKey: string): string {
  return localizeKnownMessage(error instanceof Error ? error.message : undefined, t, fallbackKey);
}

export function localizeKnownMessage(message: string | undefined, t: TFunction, fallbackKey: string): string {
  return message || t(fallbackKey);
}

const DESKTOP_ERROR_KEYS: Record<DesktopSaveErrorCode, string> = {
  "backup-failed": "saveErrors.backupFailed",
  "invalid-backup-name": "saveErrors.invalidBackupName",
  "invalid-name": "validation.saveNameRequired",
  locked: "saveErrors.locked",
  "read-failed": "validation.selectedSaveReadFailed",
  "too-large": "validation.saveOversized",
  "write-failed": "saveErrors.writeFailed",
};

export function localizeDesktopError(code: DesktopSaveErrorCode | undefined, t: TFunction, fallbackKey: string): string {
  return t(code ? DESKTOP_ERROR_KEYS[code] : fallbackKey);
}

export function formatInventorySafetyIssue(issue: InventorySafetyIssue, t: TFunction): string {
  if (issue.messageKey) return t(issue.messageKey, issue.messageParams);

  const slot = issue.slot === undefined ? t("common.unknown") : issue.slot + 1;
  const fallbackItem = issue.itemIndex === undefined ? t("common.unknown") : `0x${issue.itemIndex.toString(16)}`;

  switch (issue.type) {
    case "capacity":
      return t("app.inventorySafety.capacity");
    case "invalid-entry":
      if (issue.details?.length === 1) {
        return t("app.inventorySafety.unknownItem", { slot, index: issue.details[0] });
      }
      if (issue.details?.length === 3) {
        return t("app.inventorySafety.wrongType", {
          actual: issue.details[1],
          expected: issue.details[2],
          item: issue.details[0],
          slot,
        });
      }
      return issue.message || t("app.inventorySafety.invalidEntry", { slot });
    case "qb-booster":
      return t("app.inventorySafety.qbBooster", { item: issue.details?.[0] ?? fallbackItem });
    case "treasure-trove":
      return t("app.inventorySafety.treasureTrove", { item: issue.details?.[0] ?? fallbackItem });
    case "dangling-equipment":
      if (issue.details?.length === 3) {
        return t("app.inventorySafety.danglingEquipment", {
          character: localizeCharacterNameByEnglishName(t, issue.details[0]),
          item: issue.details[2],
          where: localizeEquipmentReference(t, issue.details[1]),
        });
      }
      return issue.message;
    case "zero-quantity":
      return t("app.inventorySafety.zeroQuantity", { item: issue.details?.[0] ?? fallbackItem, slot });
    default:
      return issue.message;
  }
}

const EQUIPMENT_FIELD_KEYS: Record<string, [key: string, fallback: string]> = {
  accessory: ["materiaLoadouts.accessory", "Accessory"],
  armor: ["materiaLoadouts.armor", "Armor"],
  "armor materia": ["materiaLoadouts.armorMateria", "Armor Materia"],
  summon: ["materiaLoadouts.summon", "Summon"],
  weapon: ["materiaLoadouts.weapon", "Weapon"],
  "weapon materia": ["materiaLoadouts.weaponMateria", "Weapon Materia"],
};

/** Turns the domain's "weapon materia slot 3" description into localized words. */
function localizeEquipmentReference(t: TFunction, where: string): string {
  const match = /^(.+?)(?: slot (\d+))?$/u.exec(where);
  const entry = match ? EQUIPMENT_FIELD_KEYS[match[1]] : undefined;
  if (!match || !entry) return where;
  const field = t(entry[0], { defaultValue: entry[1] });
  return match[2] ? t("app.inventorySafety.danglingSlot", { field, slot: match[2] }) : field;
}
