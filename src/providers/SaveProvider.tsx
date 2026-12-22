/* eslint-disable react-refresh/only-export-components -- provider modules co-locate their hooks/helpers (fast-refresh DX only). */
/**
 * Owns the RebirthSaveEditor instance and the loaded save lifecycle:
 * open (browser picker / desktop bridge / drag-drop), export with inventory
 * safety rails, backups, dirty tracking, and the diff snapshot.
 * Extracted from the old monolithic App.tsx.
 */
import type { TFunction } from "i18next";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { clearRequestedPath, requestedPath } from "../app/requestedPath";
import { hasDesktopBridge, openBrowserFile, openDesktopSaveFile, saveBackupFile, saveEditedFile } from "../adapters/fileAdapter";
import { toSaveLoadFailureCode, track, type SaveLoadInput } from "../analytics";
import { offerPutBackHelp } from "../components/putBackStore";
import type { FeatureSection, InventorySafetyIssue, SaveFile } from "../core/model";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { localizeCharacterNameByEnglishName } from "../i18nUtils";
import { playSfx } from "../sfx";
import { useToast } from "./toastContext";

export interface PendingSafetyExport {
  forceSaveAs: boolean;
  warnings: InventorySafetyIssue[];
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
  exportSave: (forceSaveAs?: boolean, skipSafety?: boolean) => Promise<void>;
  createBackup: () => Promise<void>;
  setSnapshotBytes: (bytes: ArrayBuffer | null) => void;
  resolveSafetyExport: (proceed: boolean) => void;
  /** Problems that stopped the last save. */
  blockingIssues: InventorySafetyIssue[];
  clearBlockingIssues: () => void;
  /** True while the player is asked whether unsaved edits may be thrown away. */
  pendingDiscard: boolean;
  resolveDiscard: (discard: boolean) => void;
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
  /** Desktop only: the bridge may now point "Save" at a file we rejected, so force Save As. */
  const forceSaveAsRef = useRef(false);
  const [saveFile, setSaveFile] = useState<SaveFile | undefined>();
  const [sections, setSections] = useState<FeatureSection[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [snapshotBytes, setSnapshotBytes] = useState<ArrayBuffer | null>(null);
  const [pendingSafetyExport, setPendingSafetyExport] = useState<PendingSafetyExport | null>(null);
  const [blockingIssues, setBlockingIssues] = useState<InventorySafetyIssue[]>([]);
  const [pendingDiscard, setPendingDiscard] = useState(false);
  const discardAnswerRef = useRef<((discard: boolean) => void) | null>(null);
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

  /** Returns true when the file replaced the current save. */
  const loadFileInternal = useCallback(async (file: File | undefined, confirmed: boolean, input: SaveLoadInput): Promise<boolean> => {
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
  }, [confirmDiscardUnsaved, getRecoverySave, hasUnsavedEdits, navigate, t, toast]);

  const loadFile = useCallback(async (file: File | undefined, input: SaveLoadInput = "picker"): Promise<void> => {
    await loadFileInternal(file, false, input);
  }, [loadFileInternal]);

  const openFile = useCallback(async (): Promise<void> => {
    if (desktopRuntime) {
      // Ask before the native dialog: picking a file makes the desktop bridge
      // target it for "Save", so a late "no" would be too late.
      if (!(await confirmDiscardUnsaved())) return;
      try {
        const file = await openDesktopSaveFile();
        const hadSave = originalRef.current !== null;
        const replaced = await loadFileInternal(file, true, "native");
        if (file && !replaced && hadSave) forceSaveAsRef.current = true;
      } catch (openError) {
        track("save_load_failed", { code: "other" });
        toast.error(localizeKnownError(openError, t, "validation.openFailed"));
      }
      return;
    }
    fileInputRef.current?.click();
  }, [confirmDiscardUnsaved, desktopRuntime, loadFileInternal, t, toast]);

  const exportSave = useCallback(async (forceSaveAs = false, skipSafety = false): Promise<void> => {
    try {
      const active = editorRef.current;
      let current: SaveFile;
      try {
        if (!active) throw new Error("No save file is loaded.");
        current = active.getSaveFile();
      } catch {
        toast.info(t("app.nothingToSave", { defaultValue: "Open a save file before saving." }));
        return;
      }
      if (!skipSafety) {
        const safety = active.validateInventorySafety();
        if (safety.errors.length > 0) {
          playSfx("cancel");
          setBlockingIssues(safety.errors);
          return;
        }
        if (safety.warnings.length > 0) {
          setPendingSafetyExport({ forceSaveAs, warnings: safety.warnings });
          playSfx("modal_open");
          return;
        }
      }
      const saveAs = forceSaveAs || forceSaveAsRef.current;
      const result = await saveEditedFile(current.filename, active.export({ markClean: false }), saveAs);
      if (result.error) {
        toast.error(localizeKnownMessage(result.error, t, "validation.saveWriteFailed"));
        return;
      }
      if (!result.canceled && result.saved) {
        forceSaveAsRef.current = false;
        playSfx("file_save");
        if (!desktopRuntime) offerPutBackHelp();
        // `warned`: the inventory-safety dialog was shown and the user chose to save anyway.
        track("save_export", { mode: saveAs ? "save_as" : "save", warned: skipSafety });
        toast.success(t("app.saveFileWritten", { filename: result.filename ?? current.filename }));
        if (result.backupPath) {
          toast.info(t("app.previousSaveBackedUp", { defaultValue: "The previous file was backed up to {{path}}", path: result.backupPath }));
        }
        setSaveFile(active.markClean(result.filename));
      }
    } catch (saveError) {
      toast.error(localizeKnownError(saveError, t, "validation.saveWriteFailed"));
    }
  }, [desktopRuntime, t, toast]);

  /** Writes the file exactly as it was opened (not the edited bytes). */
  const createBackup = useCallback(async (): Promise<void> => {
    try {
      const original = originalRef.current;
      if (!original) {
        toast.info(t("app.nothingToSave", { defaultValue: "Open a save file before saving." }));
        return;
      }
      const filename = backupFilename(original.filename);
      const result = await saveBackupFile(filename, original.bytes.slice(0));
      if (result.error) {
        toast.error(localizeKnownMessage(result.error, t, "validation.saveWriteFailed"));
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

  const resolveSafetyExport = useCallback((proceed: boolean): void => {
    const pending = pendingSafetyExport;
    setPendingSafetyExport(null);
    if (proceed && pending) {
      void exportSave(pending.forceSaveAs, true);
    } else {
      playSfx("cancel");
    }
  }, [exportSave, pendingSafetyExport]);

  const ejectSave = useCallback(async (): Promise<void> => {
    if (!(await confirmDiscardUnsaved())) return;
    playSfx("eject");
    track("save_closed");
    // Reset the editor too, otherwise desktop File > Save would still export the ejected save.
    editorRef.current?.reset();
    originalRef.current = null;
    forceSaveAsRef.current = false;
    setSaveFile(undefined);
    setSections([]);
    setSnapshotBytes(null);
    setPendingSafetyExport(null);
    clearRequestedPath();
    navigate("/");
  }, [confirmDiscardUnsaved, navigate]);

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
    return () => { unsubOpen(); unsubSave(); };
  }, [desktopRuntime, openFile, exportSave]);

  // Warn before losing unsaved edits on tab close / refresh.
  useEffect(() => {
    if (!saveFile?.dirty) return undefined;
    const handler = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saveFile?.dirty]);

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
    exportSave,
    createBackup,
    setSnapshotBytes,
    resolveSafetyExport,
    blockingIssues,
    clearBlockingIssues,
    pendingDiscard,
    resolveDiscard,
    ejectSave,
    getRecoverySave,
  }), [
    editor, saveFile, sections, isValidSave, isLoading, desktopRuntime, gil, playtime,
    snapshotBytes, pendingSafetyExport, revision, notifyChange, openFile, loadFile, exportSave,
    createBackup, resolveSafetyExport, blockingIssues, clearBlockingIssues, pendingDiscard, resolveDiscard, ejectSave, getRecoverySave,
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
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "").replace("T", "-");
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
  if (message === 'Works with "ff7rebirth{xxx}.sav" files.') return t("validation.wrongFilename");
  if (message === 'Save files must be named like "ff7rebirth001.sav".') return t("validation.saveNameRequired");
  if (message === "The selected save file could not be read.") return t("validation.selectedSaveReadFailed");
  return message || t(fallbackKey);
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
