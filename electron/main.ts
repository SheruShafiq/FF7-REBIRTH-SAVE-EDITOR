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
const GITHUB_OWNER = "SheruShafiq";
const GITHUB_REPO = "FF7-REBIRTH-SAVE-EDITOR";
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
const GITHUB_LATEST_RELEASE_URL = `${GITHUB_RELEASES_URL}/latest`;
const GITHUB_LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

interface GitHubLatestRelease {
  body?: unknown;
  html_url?: unknown;
  name?: unknown;
  published_at?: unknown;
  tag_name?: unknown;
}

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
    return {
      releaseUrl: GITHUB_LATEST_RELEASE_URL,
    };
  }

  return {
    files: Array.isArray(info.files) ? info.files : undefined,
    releaseDate: typeof info.releaseDate === "string" ? info.releaseDate : undefined,
    releaseName: typeof info.releaseName === "string" ? info.releaseName : undefined,
    releaseNotes: typeof info.releaseNotes === "string" ? info.releaseNotes : undefined,
    releaseUrl: typeof info.releaseUrl === "string" ? info.releaseUrl : GITHUB_LATEST_RELEASE_URL,
    version: typeof info.version === "string" ? info.version : undefined,
  };
}

function updateError(error: unknown, manual = false): DesktopUpdateEvent {
  return {
    error: error instanceof Error ? error.message : "Unable to check for updates.",
    installable: false,
    manual,
    type: "error",
  };
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function extractVersion(value: unknown): string | undefined {
  const text = stringValue(value);
  const match = text?.match(/\d+(?:\.\d+){0,3}/);

  return match?.[0];
}

function versionParts(version: string | undefined): number[] | undefined {
  if (!version) {
    return undefined;
  }

  const parts = extractVersion(version)?.split(".").map((part) => Number(part));

  if (!parts?.length || parts.some((part) => !Number.isFinite(part))) {
    return undefined;
  }

  return parts;
}

function isNewerVersion(candidate: string | undefined, current: string): boolean {
  const candidateParts = versionParts(candidate);
  const currentParts = versionParts(current);

  if (!candidateParts || !currentParts) {
    return false;
  }

  const partCount = Math.max(candidateParts.length, currentParts.length);

  for (let index = 0; index < partCount; index += 1) {
    const candidatePart = candidateParts[index] ?? 0;
    const currentPart = currentParts[index] ?? 0;

    if (candidatePart > currentPart) {
      return true;
    }

    if (candidatePart < currentPart) {
      return false;
    }
  }

  return false;
}

async function checkLatestGitHubRelease(manual: boolean): Promise<DesktopUpdateEvent> {
  const response = await fetch(GITHUB_LATEST_RELEASE_API_URL, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": `ff7-rebirth-save-editor/${app.getVersion()}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub release check failed with HTTP ${response.status}.`);
  }

  const release = await response.json() as GitHubLatestRelease;
  const version = extractVersion(release.tag_name) || extractVersion(release.name);

  return {
    info: {
      releaseDate: stringValue(release.published_at),
      releaseName: stringValue(release.name) || stringValue(release.tag_name),
      releaseNotes: stringValue(release.body),
      releaseUrl: stringValue(release.html_url) || GITHUB_LATEST_RELEASE_URL,
      version,
    },
    installable: false,
    manual,
    type: isNewerVersion(version, app.getVersion()) ? "available" : "not-available",
  };
}

async function checkForUpdates(manual = false): Promise<DesktopUpdateEvent> {
  const checking: DesktopUpdateEvent = { manual, type: "checking" };
  emitUpdate(checking);

  if (isDev) {
    const result: DesktopUpdateEvent = {
      installable: false,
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
    const info = toUpdateInfo(result?.updateInfo as Record<string, unknown> | undefined);
    const event: DesktopUpdateEvent = {
      info,
      installable: Boolean(result?.updateInfo),
      manual,
      type: result?.updateInfo ? "available" : "not-available",
    };

    if (event.type === "not-available" && manual) {
      emitUpdate(event);
    }

    return event;
  } catch (error) {
    try {
      const event = await checkLatestGitHubRelease(manual);

      if (event.type === "available" || manual) {
        emitUpdate(event);
      }

      return event;
    } catch {
      const event = updateError(error, manual);
      emitUpdate(event);

      return event;
    }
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
        {
          click: () => {
            void shell.openExternal(GITHUB_LATEST_RELEASE_URL);
          },
          label: "Open GitHub Releases",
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

function materiaLoadoutProfilesPath(): string {
  return path.join(app.getPath("userData"), "materia-loadouts.json");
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

ipcMain.handle("desktop:load-materia-loadout-profiles", async (): Promise<string | undefined> => {
  try {
    return await fs.readFile(materiaLoadoutProfilesPath(), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }

    throw error;
  }
});

ipcMain.handle("desktop:save-materia-loadout-profiles", async (_event, contents: string): Promise<void> => {
  await fs.mkdir(app.getPath("userData"), { recursive: true });
  await fs.writeFile(materiaLoadoutProfilesPath(), contents, "utf8");
});

ipcMain.handle("desktop:check-for-updates", async (_event, manual?: boolean) => checkForUpdates(Boolean(manual)));

ipcMain.handle("desktop:download-update", async (): Promise<DesktopUpdateEvent> => {
  const event: DesktopUpdateEvent = { installable: true, type: "downloading" };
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

ipcMain.handle("desktop:open-update-page", async () => {
  await shell.openExternal(GITHUB_LATEST_RELEASE_URL);
});

autoUpdater.on("update-available", (info) => {
  emitUpdate({ info: toUpdateInfo(info as Record<string, unknown>), installable: true, type: "available" });
});

autoUpdater.on("update-not-available", (info) => {
  emitUpdate({ info: toUpdateInfo(info as Record<string, unknown>), installable: false, type: "not-available" });
});

autoUpdater.on("download-progress", (progress) => {
  emitUpdate({
    progress: {
      bytesPerSecond: progress.bytesPerSecond,
      percent: progress.percent,
      total: progress.total,
      transferred: progress.transferred,
    },
    installable: true,
    type: "downloading",
  });
});

autoUpdater.on("update-downloaded", (info) => {
  emitUpdate({ info: toUpdateInfo(info as Record<string, unknown>), installable: true, type: "downloaded" });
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
