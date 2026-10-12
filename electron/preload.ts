import { contextBridge, ipcRenderer } from "electron";

import { isDesktopUpdateEvent, type DesktopBridge, type DesktopUpdateEvent } from "../src/desktop/desktopBridge";

const bridge: DesktopBridge = {
  checkForUpdates: (manual = false) => ipcRenderer.invoke("desktop:check-for-updates", manual),
  downloadUpdate: () => ipcRenderer.invoke("desktop:download-update"),
  getAppVersion: () => ipcRenderer.invoke("desktop:get-app-version"),
  installUpdate: () => ipcRenderer.invoke("desktop:install-update"),
  loadMateriaLoadoutProfiles: () => ipcRenderer.invoke("desktop:load-materia-loadout-profiles"),
  openUpdatePage: () => ipcRenderer.invoke("desktop:open-update-page"),
  onOpenRequest: (callback: () => void) => {
    const listener = (): void => callback();

    ipcRenderer.on("desktop:request-open", listener);

    return () => {
      ipcRenderer.removeListener("desktop:request-open", listener);
    };
  },
  onSaveRequest: (callback: () => void) => {
    const listener = (): void => callback();

    ipcRenderer.on("desktop:request-save", listener);

    return () => {
      ipcRenderer.removeListener("desktop:request-save", listener);
    };
  },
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
  openSaveFile: () => ipcRenderer.invoke("desktop:open-save-file"),
  saveMateriaLoadoutProfiles: (contents: string) => ipcRenderer.invoke("desktop:save-materia-loadout-profiles", contents),
  saveSaveFile: (bytes: ArrayBuffer, suggestedName: string) => ipcRenderer.invoke("desktop:save-save-file", bytes, suggestedName),
  saveSaveFileAs: (bytes: ArrayBuffer, suggestedName: string) => ipcRenderer.invoke("desktop:save-save-file-as", bytes, suggestedName),
  saveBackupFile: (bytes: ArrayBuffer, suggestedName: string) => ipcRenderer.invoke("desktop:save-backup-file", bytes, suggestedName),
};

contextBridge.exposeInMainWorld("ff7Desktop", bridge);
