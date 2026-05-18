import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from "electron";
import { autoUpdater } from "electron-updater";
import { promises as fs } from "node:fs";
import path from "node:path";

import {
  isValidDesktopSaveFilename,
  type DesktopOpenSaveResult,
  type DesktopSaveResult,
  type DesktopUpdateEvent,
} from "../src/desktop/desktopBridge";

let mainWindow: BrowserWindow | undefined;
let currentSavePath: string | undefined;

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;

const isDev = !app.isPackaged;

if (process.env.PLAYWRIGHT_ELECTRON) {
  app.setPath("userData", path.join(app.getPath("temp"), "ff7-rebirth-save-editor-playwright"));
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    backgroundColor: "#020b18",
    height: 900,
    icon: path.join(__dirname, "../build/icon.ico"),
    minHeight: 720,
    minWidth: 1180,
    show: false,
    title: "FF7 Rebirth Save Editor",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.cjs"),
      sandbox: true,
    },
    width: 1440,
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);

    return { action: "deny" };
  });

  if (isDev) {
    void mainWindow.loadURL("http://127.0.0.1:5173");

    if (!process.env.PLAYWRIGHT_ELECTRON) {
      mainWindow.webContents.openDevTools({ mode: "detach" });
    }
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

function emitUpdate(event: DesktopUpdateEvent): void {
  mainWindow?.webContents.send("desktop:update", event);
}

function toUpdateInfo(info: Record<string, unknown> | undefined): DesktopUpdateEvent["info"] {
  if (!info) {
    return undefined;
  }

  return {
    files: Array.isArray(info.files) ? info.files : undefined,
    releaseDate: typeof info.releaseDate === "string" ? info.releaseDate : undefined,
    releaseName: typeof info.releaseName === "string" ? info.releaseName : undefined,
    releaseNotes: typeof info.releaseNotes === "string" ? info.releaseNotes : undefined,
    version: typeof info.version === "string" ? info.version : undefined,
  };
}

function updateError(error: unknown, manual = false): DesktopUpdateEvent {
  return {
    error: error instanceof Error ? error.message : "Unable to check for updates.",
    manual,
    type: "error",
  };
}

async function checkForUpdates(manual = false): Promise<DesktopUpdateEvent> {
  const checking: DesktopUpdateEvent = { manual, type: "checking" };
  emitUpdate(checking);

  if (isDev) {
    const result: DesktopUpdateEvent = {
      manual,
      type: "not-available",
    };

    if (manual) {
      emitUpdate(result);
    }

    return result;
  }

  try {
    const result = await autoUpdater.checkForUpdates();
    const event: DesktopUpdateEvent = {
      info: toUpdateInfo(result?.updateInfo as Record<string, unknown> | undefined),
      manual,
      type: result?.updateInfo ? "available" : "not-available",
    };

    if (event.type === "not-available" && manual) {
      emitUpdate(event);
    }

    return event;
  } catch (error) {
    const event = updateError(error, manual);
    emitUpdate(event);

    return event;
  }
}

function buildApplicationMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: "File",
      submenu: [
        {
          accelerator: "CmdOrCtrl+O",
          click: () => {
            mainWindow?.webContents.send("desktop:request-open");
          },
          label: "Open Save",
        },
        {
          accelerator: "CmdOrCtrl+S",
          click: () => {
            mainWindow?.webContents.send("desktop:request-save");
          },
          label: "Save",
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Help",
      submenu: [
        {
          click: () => {
            void checkForUpdates(true);
          },
          label: "Check for Updates",
        },
        { role: "toggleDevTools" },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function saveFilters(): Electron.FileFilter[] {
  return [{ extensions: ["sav"], name: "FF7 Rebirth Steam Save" }];
}

function bytesToBuffer(bytes: ArrayBuffer | ArrayBufferView | number[]): Buffer {
  if (bytes instanceof ArrayBuffer) {
    return Buffer.from(bytes);
  }

  if (ArrayBuffer.isView(bytes)) {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  return Buffer.from(bytes);
}

async function saveBytes(bytes: ArrayBuffer | ArrayBufferView | number[], targetPath: string): Promise<DesktopSaveResult> {
  const filename = path.basename(targetPath);

  if (!isValidDesktopSaveFilename(filename)) {
    return {
      canceled: false,
      error: 'Save files must be named like "ff7rebirth001.sav".',
      saved: false,
    };
  }

  await fs.writeFile(targetPath, bytesToBuffer(bytes));
  currentSavePath = targetPath;

  return {
    canceled: false,
    filename,
    path: targetPath,
    saved: true,
  };
}

async function saveAs(bytes: ArrayBuffer | ArrayBufferView | number[], suggestedName: string): Promise<DesktopSaveResult> {
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: isValidDesktopSaveFilename(suggestedName) ? suggestedName : "ff7rebirth001.sav",
    filters: saveFilters(),
    title: "Save FF7 Rebirth Save",
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true, saved: false };
  }

  return saveBytes(bytes, result.filePath);
}

ipcMain.handle("desktop:open-save-file", async (): Promise<DesktopOpenSaveResult> => {
  const result = await dialog.showOpenDialog(mainWindow, {
    filters: saveFilters(),
    properties: ["openFile"],
    title: "Open FF7 Rebirth Save",
  });

  if (result.canceled || !result.filePaths[0]) {
    return { canceled: true };
  }

  const filePath = result.filePaths[0];
  const filename = path.basename(filePath);

  if (!isValidDesktopSaveFilename(filename)) {
    return {
      canceled: false,
      error: 'Works with "ff7rebirth{xxx}.sav" files.',
    };
  }

  const bytes = await fs.readFile(filePath);
  currentSavePath = filePath;

  return {
    bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    canceled: false,
    filename,
    path: filePath,
  };
});

ipcMain.handle("desktop:save-save-file", async (_event, bytes: ArrayBuffer | ArrayBufferView | number[], suggestedName: string): Promise<DesktopSaveResult> => {
  if (currentSavePath) {
    return saveBytes(bytes, currentSavePath);
  }

  return saveAs(bytes, suggestedName);
});

ipcMain.handle("desktop:save-save-file-as", async (_event, bytes: ArrayBuffer | ArrayBufferView | number[], suggestedName: string): Promise<DesktopSaveResult> => {
  return saveAs(bytes, suggestedName);
});

ipcMain.handle("desktop:get-app-version", () => app.getVersion());

ipcMain.handle("desktop:check-for-updates", async (_event, manual?: boolean) => checkForUpdates(Boolean(manual)));

ipcMain.handle("desktop:download-update", async (): Promise<DesktopUpdateEvent> => {
  const event: DesktopUpdateEvent = { type: "downloading" };
  emitUpdate(event);

  try {
    await autoUpdater.downloadUpdate();

    return event;
  } catch (error) {
    const failed = updateError(error, true);
    emitUpdate(failed);

    return failed;
  }
});

ipcMain.handle("desktop:install-update", () => {
  autoUpdater.quitAndInstall(false, true);
});

autoUpdater.on("update-available", (info) => {
  emitUpdate({ info: toUpdateInfo(info as Record<string, unknown>), type: "available" });
});

autoUpdater.on("update-not-available", (info) => {
  emitUpdate({ info: toUpdateInfo(info as Record<string, unknown>), type: "not-available" });
});

autoUpdater.on("download-progress", (progress) => {
  emitUpdate({
    progress: {
      bytesPerSecond: progress.bytesPerSecond,
      percent: progress.percent,
      total: progress.total,
      transferred: progress.transferred,
    },
    type: "downloading",
  });
});

autoUpdater.on("update-downloaded", (info) => {
  emitUpdate({ info: toUpdateInfo(info as Record<string, unknown>), type: "downloaded" });
});

autoUpdater.on("error", (error) => {
  emitUpdate(updateError(error));
});

const hasLock = app.requestSingleInstanceLock();

if (!hasLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }

      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    buildApplicationMenu();
    createWindow();

    if (!isDev) {
      setTimeout(() => {
        void checkForUpdates(false);
      }, 5000);
    }
  });
}

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
