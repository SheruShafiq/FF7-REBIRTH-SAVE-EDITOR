import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, type IpcMainInvokeEvent } from "electron";
import { autoUpdater, type UpdateInfo } from "electron-updater";
import { constants as fsConstants, promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  isValidDesktopBackupFilename,
  isValidDesktopSaveFilename,
  type DesktopOpenSaveResult,
  type DesktopSaveResult,
  type DesktopUpdateEvent,
} from "../src/desktop/desktopBridge";
import {
  MAX_SAVE_BYTES,
  backupFilename,
  backupsToPrune,
  buildContentSecurityPolicy,
  isAllowedExternalUrl,
  isAppUrl,
  isValidLoadoutContents,
  validateSaveBytes,
  validateSuggestedName,
} from "../src/desktop/desktopSecurity";

let mainWindow: BrowserWindow | undefined;
let currentSavePath: string | undefined;

// Update flow state. `updaterOperations` counts check/download calls that
// report their own failure, so the autoUpdater "error" listener can stay quiet
// and the renderer receives exactly one error event per failure.
let updateDownloaded = false;
let downloadInFlight = false;
let updaterOperations = 0;

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;

const isDev = !app.isPackaged;
const DEV_SERVER_URL = "http://127.0.0.1:5173";
const APP_URL = isDev ? DEV_SERVER_URL : pathToFileURL(path.join(__dirname, "../dist/index.html")).href;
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
    backgroundColor: "#04070f",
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
      webSecurity: true,
      webviewTag: false,
    },
    width: 1440,
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  // SaveProvider cancels `beforeunload` while edits are unsaved. Without this
  // handler Electron silently ignores window close/quit with no prompt.
  mainWindow.webContents.on("will-prevent-unload", (event) => {
    const choice = mainWindow
      ? dialog.showMessageBoxSync(mainWindow, {
          buttons: ["Keep Editing", "Discard & Close"],
          cancelId: 0,
          defaultId: 0,
          detail: "Your changes to the open save file have not been written to disk.",
          message: "Close without saving?",
          noLink: true,
          title: "Unsaved Changes",
          type: "warning",
        })
      : 1;

    if (choice === 1) {
      event.preventDefault();
    }
  });

  if (isDev) {
    void mainWindow.loadURL(DEV_SERVER_URL);

    if (!process.env.PLAYWRIGHT_ELECTRON) {
      mainWindow.webContents.openDevTools({ mode: "detach" });
    }
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

/** Opens a link in the user's browser only if it is https and on an allow-listed host. */
function openExternalSafely(url: unknown): void {
  if (isAllowedExternalUrl(url)) {
    void shell.openExternal(url as string).catch(() => undefined);
  }
}

function guardNavigation(event: { preventDefault: () => void }, url: string): void {
  if (isAppUrl(url, APP_URL)) {
    return;
  }

  event.preventDefault();
  openExternalSafely(url);
}

// Applies to every WebContents (including any future windows).
app.on("web-contents-created", (_event, contents) => {
  // <webview> is never used; refuse attachment outright.
  contents.on("will-attach-webview", (event) => event.preventDefault());

  contents.setWindowOpenHandler(({ url }) => {
    openExternalSafely(url);

    return { action: "deny" };
  });

  if (contents.getType() === "window") {
    contents.on("will-navigate", (event) => guardNavigation(event, event.url));
    contents.on("will-frame-navigate", (event) => guardNavigation(event, event.url));
    contents.on("will-redirect", (event) => guardNavigation(event, event.url));
  }
});

function configureSession(): void {
  const ses = session.defaultSession;

  // The editor needs no camera, mic, geolocation, notifications, etc.
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.setDevicePermissionHandler(() => false);

  if (!isDev) {
    // Packaged builds load over file://, so the CSP is delivered as a response
    // header from here. It is skipped in dev because Vite injects an inline
    // React-refresh preamble that `script-src 'self'` would block.
    const csp = buildContentSecurityPolicy();

    ses.webRequest.onHeadersReceived({ urls: ["file://*/*"] }, (details, callback) => {
      if (details.resourceType !== "mainFrame" && details.resourceType !== "subFrame") {
        callback({});

        return;
      }

      const responseHeaders: Record<string, string[]> = {};

      for (const [name, value] of Object.entries(details.responseHeaders ?? {})) {
        if (name.toLowerCase() !== "content-security-policy") {
          responseHeaders[name] = value;
        }
      }

      responseHeaders["Content-Security-Policy"] = [csp];
      callback({ responseHeaders });
    });
  }
}

function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame;

  return Boolean(
    frame &&
      mainWindow &&
      !mainWindow.isDestroyed() &&
      event.sender === mainWindow.webContents &&
      frame.parent === null &&
      isAppUrl(frame.url, APP_URL),
  );
}

/** ipcMain.handle that rejects calls not originating from the app's own top frame. */
function handle(channel: string, listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown): void {
  ipcMain.handle(channel, (event, ...args: unknown[]) => {
    if (!isTrustedSender(event)) {
      throw new Error(`Blocked IPC call to ${channel} from an untrusted sender.`);
    }

    return listener(event, ...args);
  });
}

function emitUpdate(event: DesktopUpdateEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("desktop:update", event);
  }
}

function toUpdateInfo(info: Partial<UpdateInfo> | undefined): DesktopUpdateEvent["info"] {
  if (!info) {
    return {
      releaseUrl: GITHUB_LATEST_RELEASE_URL,
    };
  }

  const notes = info.releaseNotes;

  return {
    files: Array.isArray(info.files) ? info.files : undefined,
    releaseDate: typeof info.releaseDate === "string" ? info.releaseDate : undefined,
    releaseName: typeof info.releaseName === "string" ? info.releaseName : undefined,
    releaseNotes: typeof notes === "string"
      ? notes
      : Array.isArray(notes)
        ? notes.map((entry) => entry.note).filter(Boolean).join("\n\n") || undefined
        : undefined,
    releaseUrl: GITHUB_LATEST_RELEASE_URL,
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
  // Never let a re-check clobber a download in progress or a ready-to-install update.
  if (updateDownloaded || downloadInFlight) {
    const busy: DesktopUpdateEvent = {
      installable: true,
      manual,
      type: updateDownloaded ? "downloaded" : "downloading",
    };

    if (manual) {
      emitUpdate(busy);
    }

    return busy;
  }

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

  updaterOperations += 1;

  try {
    const result = await autoUpdater.checkForUpdates();
    const available = Boolean(result?.isUpdateAvailable);
    const event: DesktopUpdateEvent = {
      info: toUpdateInfo(result?.updateInfo),
      installable: available,
      manual,
      type: available ? "available" : "not-available",
    };

    if (event.type === "not-available" && manual) {
      emitUpdate(event);
    }

    return event;
  } catch (error) {
    let event: DesktopUpdateEvent;

    try {
      event = await checkLatestGitHubRelease(manual);

      if (event.type === "available" || manual) {
        emitUpdate(event);
      }
    } catch {
      event = updateError(error, manual);
      emitUpdate(event);
    }

    return event;
  } finally {
    updaterOperations -= 1;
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
            openExternalSafely(GITHUB_LATEST_RELEASE_URL);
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

function materiaLoadoutProfilesPath(): string {
  return path.join(app.getPath("userData"), "materia-loadouts.json");
}

// All disk writes go through one queue so overlapping saves can never interleave.
let writeQueue: Promise<unknown> = Promise.resolve();

function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task);

  writeQueue = run.catch(() => undefined);

  return run;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await fs.rename(from, to);

      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;

      // Windows can transiently lock the destination (AV scanners, indexers).
      if (attempt >= 5 || (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES")) {
        throw error;
      }

      await delay(50 * attempt);
    }
  }
}

/** Writes to a sibling temp file, fsyncs, then renames over the target. */
async function atomicWriteFile(targetPath: string, data: string | Uint8Array): Promise<void> {
  const tempPath = path.join(path.dirname(targetPath), `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.tmp`);
  let fileHandle: Awaited<ReturnType<typeof fs.open>> | undefined;

  try {
    fileHandle = await fs.open(tempPath, "w");
    await (typeof data === "string" ? fileHandle.writeFile(data, "utf8") : fileHandle.writeFile(data));
    await fileHandle.sync();
    await fileHandle.close();
    fileHandle = undefined;
    await renameWithRetry(tempPath, targetPath);
  } catch (error) {
    await fileHandle?.close().catch(() => undefined);
    await fs.rm(tempPath, { force: true }).catch(() => undefined);

    throw error;
  }
}

// Paths already backed up this session; only the first overwrite of a file per
// session creates a `.bak` copy (and reports its `backupPath`).
const sessionBackups = new Set<string>();

function backupKey(targetPath: string): string {
  const resolved = path.resolve(targetPath);

  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

async function backupBeforeOverwrite(targetPath: string): Promise<string | undefined> {
  const key = backupKey(targetPath);

  if (sessionBackups.has(key)) {
    return undefined;
  }

  const directory = path.dirname(targetPath);
  const filename = path.basename(targetPath);
  let backupPath: string | undefined;

  try {
    await fs.access(targetPath);
    backupPath = path.join(directory, backupFilename(filename, new Date()));

    try {
      await fs.copyFile(targetPath, backupPath, fsConstants.COPYFILE_EXCL);
    } catch (error) {
      // A backup with this exact timestamp already exists; that is good enough.
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        throw error;
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT" || backupPath) {
      throw error;
    }
  }

  sessionBackups.add(key);

  if (backupPath) {
    try {
      const entries = await fs.readdir(directory);

      await Promise.all(
        backupsToPrune(entries, filename).map((entry) => fs.rm(path.join(directory, entry), { force: true })),
      );
    } catch {
      // Pruning is best-effort.
    }
  }

  return backupPath;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function saveBytes(bytes: Uint8Array, targetPath: string): Promise<DesktopSaveResult> {
  const filename = path.basename(targetPath);

  if (!isValidDesktopSaveFilename(filename)) {
    return Promise.resolve({
      canceled: false,
      error: 'Save files must be named like "ff7rebirth001.sav".',
      saved: false,
    });
  }

  return serialized(async (): Promise<DesktopSaveResult> => {
    let backupPath: string | undefined;

    try {
      backupPath = await backupBeforeOverwrite(targetPath);
    } catch (error) {
      return {
        canceled: false,
        error: `Could not back up the existing save, so it was left untouched: ${errorMessage(error)}`,
        saved: false,
      };
    }

    try {
      await atomicWriteFile(targetPath, bytes);
    } catch (error) {
      return {
        backupPath,
        canceled: false,
        error: `Could not write the save file: ${errorMessage(error)}`,
        saved: false,
      };
    }

    currentSavePath = targetPath;

    return {
      backupPath,
      canceled: false,
      filename,
      path: targetPath,
      saved: true,
    };
  });
}

function showSaveDialog(options: Electron.SaveDialogOptions): Promise<Electron.SaveDialogReturnValue> {
  return mainWindow ? dialog.showSaveDialog(mainWindow, options) : dialog.showSaveDialog(options);
}

function showOpenDialog(options: Electron.OpenDialogOptions): Promise<Electron.OpenDialogReturnValue> {
  return mainWindow ? dialog.showOpenDialog(mainWindow, options) : dialog.showOpenDialog(options);
}

async function saveAs(bytes: Uint8Array, suggestedName: string): Promise<DesktopSaveResult> {
  const result = await showSaveDialog({
    defaultPath: isValidDesktopSaveFilename(suggestedName) ? suggestedName : "ff7rebirth001.sav",
    filters: saveFilters(),
    title: "Save FF7 Rebirth Save",
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true, saved: false };
  }

  return saveBytes(bytes, result.filePath);
}

handle("desktop:open-save-file", async (): Promise<DesktopOpenSaveResult> => {
  const result = await showOpenDialog({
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

  const stats = await fs.stat(filePath);

  if (stats.size > MAX_SAVE_BYTES) {
    return {
      canceled: false,
      error: "This file is too large to be an FF7 Rebirth save.",
    };
  }

  const bytes = await fs.readFile(filePath);
  currentSavePath = filePath;

  return {
    bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    canceled: false,
    filename,
    path: filePath,
  };
});

handle("desktop:save-save-file", async (_event, bytes, suggestedName): Promise<DesktopSaveResult> => {
  const validated = validateSaveBytes(bytes);

  if ("error" in validated) {
    return { canceled: false, error: validated.error, saved: false };
  }

  if (currentSavePath) {
    return saveBytes(validated.bytes, currentSavePath);
  }

  return saveAs(validated.bytes, validateSuggestedName(suggestedName) ?? "ff7rebirth001.sav");
});

handle("desktop:save-save-file-as", async (_event, bytes, suggestedName): Promise<DesktopSaveResult> => {
  const validated = validateSaveBytes(bytes);

  if ("error" in validated) {
    return { canceled: false, error: validated.error, saved: false };
  }

  return saveAs(validated.bytes, validateSuggestedName(suggestedName) ?? "ff7rebirth001.sav");
});

handle("desktop:save-backup-file", async (_event, bytes, suggestedName): Promise<DesktopSaveResult> => {
  const validated = validateSaveBytes(bytes);

  if ("error" in validated) {
    return { canceled: false, error: validated.error, saved: false };
  }

  const name = validateSuggestedName(suggestedName);
  const defaultName = name && isValidDesktopBackupFilename(name) ? name : "ff7rebirth001.backup.sav";
  const result = await showSaveDialog({
    defaultPath: currentSavePath ? path.join(path.dirname(currentSavePath), defaultName) : defaultName,
    filters: saveFilters(),
    title: "Save FF7 Rebirth Backup",
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true, saved: false };
  }

  const filename = path.basename(result.filePath);

  // A backup must never land on a live slot file (or become the Save target).
  if (!isValidDesktopBackupFilename(filename)) {
    return {
      canceled: false,
      error: 'Backups must be named like "ff7rebirth001.backup.sav" so they are not mistaken for a live save.',
      saved: false,
    };
  }

  return serialized(async (): Promise<DesktopSaveResult> => {
    try {
      await atomicWriteFile(result.filePath!, validated.bytes);
    } catch (error) {
      return { canceled: false, error: `Could not write the backup: ${errorMessage(error)}`, saved: false };
    }

    return { canceled: false, filename, path: result.filePath, saved: true };
  });
});

handle("desktop:get-app-version", () => app.getVersion());

handle("desktop:load-materia-loadout-profiles", async (): Promise<string | undefined> => {
  try {
    return await fs.readFile(materiaLoadoutProfilesPath(), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }

    throw error;
  }
});

handle("desktop:save-materia-loadout-profiles", async (_event, contents): Promise<void> => {
  if (!isValidLoadoutContents(contents)) {
    throw new Error("Materia loadout profiles must be a string under 10 MB.");
  }

  await serialized(async () => {
    await fs.mkdir(app.getPath("userData"), { recursive: true });
    await atomicWriteFile(materiaLoadoutProfilesPath(), contents);
  });
});

handle("desktop:check-for-updates", async (_event, manual) => checkForUpdates(manual === true));

handle("desktop:download-update", async (): Promise<DesktopUpdateEvent> => {
  if (updateDownloaded) {
    const done: DesktopUpdateEvent = { installable: true, type: "downloaded" };
    emitUpdate(done);

    return done;
  }

  if (downloadInFlight) {
    return { installable: true, type: "downloading" };
  }

  const event: DesktopUpdateEvent = { installable: true, type: "downloading" };
  downloadInFlight = true;
  updaterOperations += 1;
  emitUpdate(event);

  try {
    await autoUpdater.downloadUpdate();
    updateDownloaded = true;

    return { installable: true, type: "downloaded" };
  } catch (error) {
    const failed = updateError(error, true);
    emitUpdate(failed);

    return failed;
  } finally {
    downloadInFlight = false;
    updaterOperations -= 1;
  }
});

handle("desktop:install-update", () => {
  if (!updateDownloaded) {
    emitUpdate({ error: "No update has been downloaded yet.", installable: false, manual: true, type: "error" });

    return;
  }

  autoUpdater.quitAndInstall(false, true);
});

handle("desktop:open-update-page", () => {
  openExternalSafely(GITHUB_LATEST_RELEASE_URL);
});

autoUpdater.on("update-available", (info) => {
  emitUpdate({ info: toUpdateInfo(info), installable: true, type: "available" });
});

autoUpdater.on("update-not-available", (info) => {
  emitUpdate({ info: toUpdateInfo(info), installable: false, type: "not-available" });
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
  updateDownloaded = true;
  emitUpdate({ info: toUpdateInfo(info), installable: true, type: "downloaded" });
});

autoUpdater.on("error", (error) => {
  // Check/download calls report their own failure (and the GitHub fallback);
  // only surface errors raised outside of them.
  if (updaterOperations === 0) {
    emitUpdate(updateError(error));
  }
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
    configureSession();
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
