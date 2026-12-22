import { contextBridge, ipcRenderer, webUtils } from "electron";

import { isDesktopUpdateEvent, type DesktopBridge, type DesktopUpdateEvent } from "../src/desktop/desktopBridge";

// Settings that version 1.3 and older kept under the page's previous address.
for (const [key, value] of Object.entries(ipcRenderer.sendSync("desktop:take-legacy-storage") as Record<string, string>)) {
  if (window.localStorage.getItem(key) === null) {
    window.localStorage.setItem(key, value);
  }
}

function subscribe(channel: string, callback: () => void): () => void {
  const listener = (): void => callback();

  ipcRenderer.on(channel, listener);

  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const bridge: DesktopBridge = {
  checkForUpdates: (manual = false) => ipcRenderer.invoke("desktop:check-for-updates", manual),
  closeWindow: () => ipcRenderer.invoke("desktop:close-window"),
  downloadUpdate: () => ipcRenderer.invoke("desktop:download-update"),
  findSaves: () => ipcRenderer.invoke("desktop:find-saves"),
  getAppVersion: () => ipcRenderer.invoke("desktop:get-app-version"),
  installUpdate: (discardUnsaved = false) => ipcRenderer.invoke("desktop:install-update", discardUnsaved),
  listBackups: (target) => ipcRenderer.invoke("desktop:list-backups", target),
  loadMateriaLoadoutProfiles: () => ipcRenderer.invoke("desktop:load-materia-loadout-profiles"),
  openUpdatePage: () => ipcRenderer.invoke("desktop:open-update-page"),
  onOpenRequest: (callback) => subscribe("desktop:request-open", callback),
  onSaveAndCloseRequest: (callback) => subscribe("desktop:request-save-and-close", callback),
  onSaveRequest: (callback) => subscribe("desktop:request-save", callback),
  onUpdateEvent: (callback: (event: DesktopUpdateEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: unknown): void => {
      if (isDesktopUpdateEvent(payload)) {
        callback(payload);
      }
    };

    ipcRenderer.on("desktop:update", listener);

    return () => {
      ipcRenderer.removeListener("desktop:update", listener);
    };
  },
  openDroppedFile: (file) => ipcRenderer.invoke("desktop:open-dropped-file", webUtils.getPathForFile(file)),
  openSaveFile: () => ipcRenderer.invoke("desktop:open-save-file"),
  openTarget: (target) => ipcRenderer.invoke("desktop:open-target", target),
  releaseTarget: (target) => ipcRenderer.invoke("desktop:release-target", target),
  restoreBackup: (target, backupFilename) => ipcRenderer.invoke("desktop:restore-backup", target, backupFilename),
  saveBackupFile: (bytes, suggestedName, target) => ipcRenderer.invoke("desktop:save-backup-file", bytes, suggestedName, target),
  saveMateriaLoadoutProfiles: (contents) => ipcRenderer.invoke("desktop:save-materia-loadout-profiles", contents),
  saveSaveFile: (bytes, suggestedName, target, overwriteChanged = false) =>
    ipcRenderer.invoke("desktop:save-save-file", bytes, suggestedName, target, overwriteChanged),
  saveSaveFileAs: (bytes, suggestedName, target) => ipcRenderer.invoke("desktop:save-save-file-as", bytes, suggestedName, target),
  setNativeTexts: (texts) => ipcRenderer.invoke("desktop:set-native-texts", texts),
  setUnsavedEdits: (unsaved) => ipcRenderer.invoke("desktop:set-unsaved-edits", unsaved),
};

contextBridge.exposeInMainWorld("ff7Desktop", bridge);
