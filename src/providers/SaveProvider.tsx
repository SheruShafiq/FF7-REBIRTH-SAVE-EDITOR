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

import { hasDesktopBridge, openBrowserFile, openDesktopSaveFile, saveEditedFile } from "../adapters/fileAdapter";
import type { FeatureSection, InventorySafetyIssue, SaveFile } from "../core/model";
import { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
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
  loadFile: (file: File | undefined) => Promise<void>;
  exportSave: (forceSaveAs?: boolean, skipSafety?: boolean) => Promise<void>;
  createBackup: () => Promise<void>;
  setSnapshotBytes: (bytes: ArrayBuffer | null) => void;
  resolveSafetyExport: (proceed: boolean) => void;
  ejectSave: () => void;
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
  const editor = useMemo(() => new RebirthSaveEditor(), []);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saveFile, setSaveFile] = useState<SaveFile | undefined>();
  const [sections, setSections] = useState<FeatureSection[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [snapshotBytes, setSnapshotBytes] = useState<ArrayBuffer | null>(null);
  const [pendingSafetyExport, setPendingSafetyExport] = useState<PendingSafetyExport | null>(null);
  const [revision, setRevision] = useState(0);
  const desktopRuntime = hasDesktopBridge();

  const isValidSave = Boolean(saveFile?.validation.isValid);
  const gil = isValidSave ? Number(editor.read("gil") || 0) : 0;
  const playtimeSeconds = isValidSave ? saveFile!.dataView.getUint32(0x3c30, true) : 0;
  const playtime = formatDuration(playtimeSeconds);

  const notifyChange = useCallback(() => {
    setRevision((value) => value + 1);
    setSaveFile(editor.getSaveFile());
  }, [editor]);

  const loadFile = useCallback(async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setIsLoading(true);
    try {
      const browserFile = await openBrowserFile(file);
      const loaded = await editor.load(browserFile);
      setSaveFile(loaded);
      if (!loaded.validation.isValid) {
        toast.error(localizeValidationMessage(loaded.validation.message, t));
        setSections([]);
        return;
      }
      setSections(editor.getFeatureSections());
      setSnapshotBytes(null);
      playSfx("file_load");
      toast.success(t("app.saveLoaded", { defaultValue: "Save loaded: {{filename}}", filename: loaded.filename }));
      navigate("/home");
    } catch (loadError) {
      toast.error(localizeKnownError(loadError, t, "validation.invalidSave"));
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [editor, navigate, t, toast]);

  const openFile = useCallback(async (): Promise<void> => {
    if (desktopRuntime) {
      try {
        await loadFile(await openDesktopSaveFile());
      } catch (openError) {
        toast.error(localizeKnownError(openError, t, "validation.openFailed"));
      }
      return;
    }
    fileInputRef.current?.click();
  }, [desktopRuntime, loadFile, t, toast]);

  const exportSave = useCallback(async (forceSaveAs = false, skipSafety = false): Promise<void> => {
    const current = editor.getSaveFile();
    if (!current) return;
    try {
      if (!skipSafety) {
        const safety = editor.validateInventorySafety();
        if (safety.errors.length > 0) {
          toast.error(safety.errors.map((issue) => formatInventorySafetyIssue(issue, t)).join(" "));
          return;
        }
        if (safety.warnings.length > 0) {
          setPendingSafetyExport({ forceSaveAs, warnings: safety.warnings });
          playSfx("modal_open");
          return;
        }
      }
      const result = await saveEditedFile(current.filename, editor.export({ markClean: false }), forceSaveAs);
      if (result.error) {
        toast.error(localizeKnownMessage(result.error, t, "validation.saveWriteFailed"));
        return;
      }
      if (!result.canceled && result.saved) {
        playSfx("file_save");
        toast.success(t("app.saveFileWritten", { filename: result.filename ?? current.filename }));
        setSaveFile(editor.markClean(result.filename));
      }
    } catch (saveError) {
      toast.error(localizeKnownError(saveError, t, "validation.saveWriteFailed"));
    }
  }, [editor, t, toast]);

  const createBackup = useCallback(async (): Promise<void> => {
    const current = editor.getSaveFile();
    if (!current) return;
    try {
      const filename = backupFilename(current.filename);
      const result = await saveEditedFile(filename, editor.export({ markClean: false }), true);
      if (result.error) {
        toast.error(localizeKnownMessage(result.error, t, "validation.saveWriteFailed"));
        return;
      }
      if (!result.canceled && result.saved) {
        toast.success(t("app.backupWritten", { defaultValue: "Backup written: {{filename}}", filename: result.filename ?? filename }));
      }
    } catch (backupError) {
      toast.error(localizeKnownError(backupError, t, "validation.saveWriteFailed"));
    }
  }, [editor, t, toast]);

  const resolveSafetyExport = useCallback((proceed: boolean): void => {
    const pending = pendingSafetyExport;
    setPendingSafetyExport(null);
    if (proceed && pending) {
      void exportSave(pending.forceSaveAs, true);
    } else {
      playSfx("cancel");
    }
  }, [exportSave, pendingSafetyExport]);

  const ejectSave = useCallback((): void => {
    playSfx("eject");
    setSaveFile(undefined);
    setSections([]);
    setSnapshotBytes(null);
    navigate("/");
  }, [navigate]);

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
    ejectSave,
  }), [
    editor, saveFile, sections, isValidSave, isLoading, desktopRuntime, gil, playtime,
    snapshotBytes, pendingSafetyExport, revision, notifyChange, openFile, loadFile, exportSave,
    createBackup, resolveSafetyExport, ejectSave,
  ]);

  return (
    <SaveContext.Provider value={value}>
      <input
        ref={fileInputRef}
        hidden
        type="file"
        accept=".sav"
        onChange={(event) => void loadFile(event.target.files?.[0])}
      />
      {children}
    </SaveContext.Provider>
  );
}

/* --- helpers (moved from App.tsx) ------------------------------------------- */

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(3, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function backupFilename(filename: string): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "").replace("T", "-");
  return filename.replace(/\.sav$/i, `.backup-${stamp}.sav`);
}

export function localizeValidationMessage(message: string | undefined, t: TFunction): string {
  if (message === 'Works with "ff7rebirth{xxx}.sav" files.') return t("validation.wrongFilename");
  if (message === "The save file is empty.") return t("validation.saveEmpty");
  return message || t("validation.invalidSave");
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
    case "zero-quantity":
      return t("app.inventorySafety.zeroQuantity", { item: issue.details?.[0] ?? fallbackItem, slot });
    default:
      return issue.message;
  }
}
