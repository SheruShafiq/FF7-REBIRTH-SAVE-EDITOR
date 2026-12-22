import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, screen, session, shell, type IpcMainInvokeEvent } from "electron";
import { autoUpdater, type UpdateInfo } from "electron-updater";
import { existsSync, promises as fs, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  DEFAULT_NATIVE_TEXTS,
  isValidDesktopBackupFilename,
  isValidDesktopSaveFilename,
  readNativeTexts,
  type DesktopNativeTexts,
  type DesktopOpenSaveResult,
  type DesktopSaveResult,
  type DesktopUpdateEvent,
} from "../src/desktop/desktopBridge";
import {
  buildContentSecurityPolicy,
  isAllowedExternalUrl,
  isAppUrl,
  isValidLoadoutContents,
  validateSaveBytes,
  validateSuggestedName,
} from "../src/desktop/desktopSecurity";
import { APP_INDEX_URL, APP_SCHEME, serveAppFile } from "./appProtocol";
import { createLog } from "./log";
import { SaveStore } from "./saveStore";

// Automated tests run with their own profile (and Documents folder) instead of the user's.
if (process.env.PLAYWRIGHT_ELECTRON) {
  app.setPath("userData", process.env.FF7_TEST_USER_DATA ?? path.join(app.getPath("temp"), "ff7-rebirth-save-editor-playwright"));

  if (process.env.FF7_TEST_DOCUMENTS) {
    app.setPath("documents", process.env.FF7_TEST_DOCUMENTS);
  }
}

let mainWindow: BrowserWindow | undefined;
let nativeTexts: DesktopNativeTexts = DEFAULT_NATIVE_TEXTS;
const saves = new SaveStore();
const logPath = path.join(app.getPath("userData"), "logs", "editor.log");
const log = createLog(logPath);

// Closing with unsaved edits. The page reports whether there are any.
let unsavedEdits = false;
let closeRequested = false;
let closeConfirmed = false;
let askingToClose = false;
let restartingPage = false;

// Update flow state. `updaterOperations` counts check/download calls that
// report their own failure, so the autoUpdater "error" listener can stay quiet
// and the renderer receives exactly one error event per failure.
let updateDownloaded = false;
let downloadInFlight = false;
let updaterOperations = 0;

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.logger = log;

const isDev = !app.isPackaged;
/** Tests can run the built page (dist/) in the unpackaged app; normal development uses the Vite server. */
const usesDevServer = isDev && process.env.FF7_DESKTOP_DIST !== "1";
const DEV_SERVER_URL = "http://127.0.0.1:5173";
const DIST_DIRECTORY = path.join(__dirname, "../dist");
const APP_URL = usesDevServer ? DEV_SERVER_URL : APP_INDEX_URL;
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

if (!usesDevServer) {
  protocol.registerSchemesAsPrivileged([
    { privileges: { secure: true, standard: true, stream: true, supportFetchAPI: true }, scheme: APP_SCHEME },
  ]);
}

function createWindow(): void {
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const window = new BrowserWindow({
    backgroundColor: "#04070f",
    height: Math.min(900, workArea.height),
    icon: path.join(__dirname, "../build/icon.ico"),
    minHeight: Math.min(560, workArea.height),
    minWidth: Math.min(800, workArea.width),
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
    width: Math.min(1440, workArea.width),
  });
  mainWindow = window;
  unsavedEdits = false;
  closeRequested = false;
  closeConfirmed = false;

  window.once("ready-to-show", () => {
    window.show();
    log.info("Window shown"); // scripts/smokeTestPackaged.mjs waits for this
  });

  window.on("closed", () => {
    if (mainWindow === window) {
      mainWindow = undefined;
    }
  });

  window.on("close", (event) => {
    if (closeConfirmed) {
      return;
    }

    if (unsavedEdits) {
      event.preventDefault();
      void askBeforeClosing();

      return;
    }

    closeRequested = true;
  });

  // The page also refuses to unload while edits are unsaved, for example when a
  // number was typed but not committed yet. Electron shows no question for that.
  window.webContents.on("will-prevent-unload", (event) => {
    if (closeConfirmed) {
      event.preventDefault();

      return;
    }

    if (closeRequested) {
      closeRequested = false;
      void askBeforeClosing();

      return;
    }

    const choice = dialog.showMessageBoxSync(window, {
      buttons: [nativeTexts.reload, nativeTexts.cancel],
      cancelId: 1,
      defaultId: 1,
      detail: nativeTexts.closeDetail,
      message: nativeTexts.reloadMessage,
      noLink: true,
      type: "warning",
    });

    if (choice === 0) {
      event.preventDefault();
    }
  });

  // Windows is shutting down, restarting or signing out.
  window.on("query-session-end", (event) => {
    if (unsavedEdits && !closeConfirmed) {
      event.preventDefault();
      void askBeforeClosing();
    }
  });

  window.webContents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) {
      unsavedEdits = false;
    }
  });

  window.webContents.once("did-finish-load", rememberSettingsMoved);

  window.webContents.on("render-process-gone", (_event, details) => {
    if (details.reason === "clean-exit") {
      return;
    }

    log.error(`Page process gone: ${details.reason} (exit code ${details.exitCode})`);
    unsavedEdits = false;

    if (restartingPage) {
      restartingPage = false;
      window.webContents.reload();

      return;
    }

    void askAfterCrash(window);
  });

  window.on("unresponsive", () => {
    // Windows can hold up the first start of a new version for half a minute while it checks the files.
    if (!window.isVisible()) {
      return;
    }

    log.error("Page is not responding");
    void dialog.showMessageBox(window, {
      buttons: [nativeTexts.wait, nativeTexts.reload],
      cancelId: 0,
      defaultId: 0,
      message: nativeTexts.hangMessage,
      noLink: true,
      type: "warning",
    }).then(({ response }) => {
      if (response === 1 && !window.isDestroyed()) {
        restartingPage = true;
        window.webContents.forcefullyCrashRenderer();
      }
    });
  });

  window.webContents.on("console-message", (details) => {
    if (details.level === "error") {
      log.error(`Page: ${details.message}`);
    }
  });

  void window.loadURL(APP_URL);

  if (usesDevServer && !process.env.PLAYWRIGHT_ELECTRON) {
    window.webContents.openDevTools({ mode: "detach" });
  }
}

async function askBeforeClosing(): Promise<void> {
  if (askingToClose || !mainWindow) {
    return;
  }

  askingToClose = true;

  try {
    const window = mainWindow;
    const { response } = await dialog.showMessageBox(window, {
      buttons: [nativeTexts.save, nativeTexts.dontSave, nativeTexts.cancel],
      cancelId: 2,
      defaultId: 0,
      detail: nativeTexts.closeDetail,
      message: nativeTexts.closeMessage,
      noLink: true,
      type: "warning",
    });

    if (window.isDestroyed()) {
      return;
    }

    if (response === 0) {
      // The page saves (it may still have a question of its own) and then closes the window.
      window.webContents.send("desktop:request-save-and-close");
    } else if (response === 1) {
      // Not close(): the page would be asked once more and refuse.
      window.destroy();
    }
  } finally {
    askingToClose = false;
  }
}

async function askAfterCrash(window: BrowserWindow): Promise<void> {
  for (;;) {
    const { response } = await dialog.showMessageBox(window, {
      buttons: [nativeTexts.reload, nativeTexts.openLogs],
      cancelId: 0,
      defaultId: 0,
      message: nativeTexts.crashMessage,
      noLink: true,
      type: "error",
    });

    if (window.isDestroyed()) {
      return;
    }

    if (response === 0) {
      window.webContents.reload();

      return;
    }

    openLogFolder();
  }
}

function openLogFolder(): void {
  if (!existsSync(logPath)) {
    log.info(`Version ${app.getVersion()}`);
  }

  shell.showItemInFolder(logPath);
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

  if (!usesDevServer) {
    // The policy is skipped in dev because Vite injects an inline React-refresh
    // preamble that `script-src 'self'` would block.
    const csp = buildContentSecurityPolicy();

    protocol.handle(APP_SCHEME, (request) => serveAppFile(request.url, DIST_DIRECTORY, csp));
  }
}

/**
 * Up to version 1.3 the page ran on file://, and the browser keeps settings
 * (language, sound) per address. Reads the old ones once so the page can take
 * them over on its first start at the new address.
 */
let legacyStorage: Record<string, string> = {};
let legacyStorageFailed = false;
const legacyStorageMarker = path.join(app.getPath("userData"), "settings-moved");
const legacyStoragePage = path.join(app.getPath("userData"), "read-old-settings.html");
// Checked before Chromium starts, because it creates the folder in a new profile.
const hasLegacyStorage = !usesDevServer && !existsSync(legacyStorageMarker) && existsSync(path.join(app.getPath("userData"), "Local Storage"));

/** Returns the hidden window it used. Close it after the real one exists, or the app quits with its last window. */
async function readLegacyStorage(): Promise<BrowserWindow | undefined> {
  if (!hasLegacyStorage) {
    return undefined;
  }

  const window = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });

  try {
    // Any file:// page shares the old settings. Do not switch off the Electron fuse grantFileProtocolExtraPrivileges
    // (package.json) while this is needed: file:// pages have no storage without it.
    writeFileSync(legacyStoragePage, "<!doctype html>");
    await window.loadURL(pathToFileURL(legacyStoragePage).href);

    const entries = JSON.parse(await window.webContents.executeJavaScript("JSON.stringify(Object.entries(localStorage))")) as [string, string][];
    legacyStorage = Object.fromEntries(entries);
    log.info(`Read ${entries.length} settings of the previous version`); // scripts/smokeTestPackaged.mjs waits for this
  } catch (error) {
    legacyStorageFailed = true;
    log.warn(`Could not read the settings of the previous version: ${errorMessage(error)}`);
  } finally {
    rmSync(legacyStoragePage, { force: true });
  }

  return window;
}

// The page stores them (src/desktop/oldSettings.ts). Not emptied afterwards: the preload script already runs
// once for the blank document before the page.
ipcMain.on("desktop:take-old-settings", (event) => {
  event.returnValue = mainWindow && event.sender === mainWindow.webContents ? legacyStorage : {};
});

function rememberSettingsMoved(): void {
  if (usesDevServer || legacyStorageFailed || existsSync(legacyStorageMarker)) {
    return;
  }

  try {
    writeFileSync(legacyStorageMarker, "");
  } catch {
    // Tried again on the next start.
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
  const text = nativeTexts;
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: text.file,
      submenu: [
        {
          accelerator: "CmdOrCtrl+O",
          click: () => {
            mainWindow?.webContents.send("desktop:request-open");
          },
          label: text.open,
        },
        {
          accelerator: "CmdOrCtrl+S",
          click: () => {
            mainWindow?.webContents.send("desktop:request-save");
          },
          label: text.save,
        },
        { type: "separator" },
        { label: text.quit, role: "quit" },
      ],
    },
    {
      label: text.view,
      submenu: [
        { accelerator: "CmdOrCtrl+Plus", label: text.zoomIn, role: "zoomIn" },
        // The same key without Shift.
        { accelerator: "CmdOrCtrl+=", label: text.zoomIn, role: "zoomIn", visible: false },
        { label: text.zoomOut, role: "zoomOut" },
        { label: text.actualSize, role: "resetZoom" },
        { type: "separator" },
        { label: text.fullScreen, role: "togglefullscreen" },
      ],
    },
    {
      label: text.help,
      submenu: [
        {
          click: () => {
            void checkForUpdates(true);
          },
          label: text.checkForUpdates,
        },
        {
          click: () => {
            openExternalSafely(GITHUB_LATEST_RELEASE_URL);
          },
          label: text.openReleases,
        },
        { click: openLogFolder, label: text.openLogs },
        { label: text.devTools, role: "toggleDevTools" },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function saveFilters(extensions = ["sav"]): Electron.FileFilter[] {
  return [{ extensions, name: nativeTexts.saveFileType }];
}

function materiaLoadoutProfilesPath(): string {
  return path.join(app.getPath("userData"), "materia-loadouts.json");
}

/** Where the Steam and Epic versions of the game keep their saves. */
function saveRoots(): string[] {
  const game = path.join(app.getPath("documents"), "My Games", "FINAL FANTASY VII REBIRTH");

  return [path.join(game, "Steam"), path.join(game, "EOS")];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function showSaveDialog(options: Electron.SaveDialogOptions): Promise<Electron.SaveDialogReturnValue> {
  return mainWindow ? dialog.showSaveDialog(mainWindow, options) : dialog.showSaveDialog(options);
}

function showOpenDialog(options: Electron.OpenDialogOptions): Promise<Electron.OpenDialogReturnValue> {
  return mainWindow ? dialog.showOpenDialog(mainWindow, options) : dialog.showOpenDialog(options);
}

function readTarget(value: unknown): string | undefined {
  return typeof value === "string" && saves.has(value) ? value : undefined;
}

function logFailure<T extends DesktopOpenSaveResult | DesktopSaveResult>(action: string, result: T): T {
  if (result.error || result.errorCode) {
    log.warn(`${action} failed (${result.errorCode ?? "unknown"}): ${result.error ?? ""}`);
  }

  return result;
}

async function saveAs(bytes: Uint8Array, suggestedName: unknown, target: string | undefined): Promise<DesktopSaveResult> {
  const name = validateSuggestedName(suggestedName);
  const filename = name && isValidDesktopSaveFilename(name) ? name : "ff7rebirth001.sav";
  const result = await showSaveDialog({
    defaultPath: path.join(saves.directoryOf(target) ?? (await defaultSaveFolder()), filename),
    filters: saveFilters(),
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true, saved: false };
  }

  const written = await saves.saveTo(result.filePath, bytes);

  if (written.saved && target) {
    saves.release(target);
  }

  return logFailure("Save As", written);
}

/** The folder with the most recent save, or Documents when the game's folder is not found. */
async function defaultSaveFolder(): Promise<string> {
  const newest = (await saves.findSaves(saveRoots()))[0];

  return saves.directoryOf(newest?.target) ?? app.getPath("documents");
}

handle("desktop:open-save-file", async (): Promise<DesktopOpenSaveResult> => {
  const result = await showOpenDialog({
    defaultPath: await defaultSaveFolder(),
    filters: saveFilters(["sav", "bak"]),
    properties: ["openFile"],
  });

  if (result.canceled || !result.filePaths[0]) {
    return { canceled: true };
  }

  return logFailure("Open", await saves.open(result.filePaths[0]));
});

// The path comes from the preload script, which only gets it from a real file the user dropped.
handle("desktop:open-dropped-file", async (_event, filePath): Promise<DesktopOpenSaveResult> => {
  if (typeof filePath !== "string" || !path.isAbsolute(filePath)) {
    return { canceled: true };
  }

  return logFailure("Open", await saves.open(filePath));
});

handle("desktop:open-target", async (_event, target): Promise<DesktopOpenSaveResult> => (
  logFailure("Open", await saves.reopen(String(target)))
));

handle("desktop:release-target", (_event, target) => {
  saves.release(String(target));
});

handle("desktop:find-saves", () => saves.findSaves(saveRoots()));

handle("desktop:list-backups", (_event, target) => saves.listBackups(String(target)));

handle("desktop:restore-backup", async (_event, target, backupName): Promise<DesktopOpenSaveResult> => (
  logFailure("Restore", await saves.restoreBackup(String(target), String(backupName)))
));

handle("desktop:save-save-file", async (_event, bytes, suggestedName, target, overwriteChanged): Promise<DesktopSaveResult> => {
  const validated = validateSaveBytes(bytes);

  if ("error" in validated) {
    return { canceled: false, error: validated.error, errorCode: "write-failed", saved: false };
  }

  const known = readTarget(target);

  return known
    ? logFailure("Save", await saves.save(known, validated.bytes, overwriteChanged === true))
    : saveAs(validated.bytes, suggestedName, undefined);
});

handle("desktop:save-save-file-as", async (_event, bytes, suggestedName, target): Promise<DesktopSaveResult> => {
  const validated = validateSaveBytes(bytes);

  if ("error" in validated) {
    return { canceled: false, error: validated.error, errorCode: "write-failed", saved: false };
  }

  return saveAs(validated.bytes, suggestedName, readTarget(target));
});

handle("desktop:save-backup-file", async (_event, bytes, suggestedName, target): Promise<DesktopSaveResult> => {
  const validated = validateSaveBytes(bytes);

  if ("error" in validated) {
    return { canceled: false, error: validated.error, errorCode: "write-failed", saved: false };
  }

  const name = validateSuggestedName(suggestedName);
  const defaultName = name && isValidDesktopBackupFilename(name) ? name : "ff7rebirth001.backup.sav";
  const directory = saves.directoryOf(readTarget(target)) ?? app.getPath("documents");
  const result = await showSaveDialog({ defaultPath: path.join(directory, defaultName), filters: saveFilters() });

  if (result.canceled || !result.filePath) {
    return { canceled: true, saved: false };
  }

  const filename = path.basename(result.filePath);

  // A backup must never land on a live slot file (or become the Save target).
  if (!isValidDesktopBackupFilename(filename)) {
    return { canceled: false, errorCode: "invalid-backup-name", saved: false };
  }

  try {
    await saves.writeFile(result.filePath, validated.bytes);
  } catch (error) {
    return logFailure<DesktopSaveResult>("Backup", { canceled: false, error: errorMessage(error), errorCode: "write-failed", saved: false });
  }

  return { canceled: false, filename, path: result.filePath, saved: true };
});

handle("desktop:set-unsaved-edits", (_event, unsaved) => {
  unsavedEdits = unsaved === true;
});

handle("desktop:set-native-texts", (_event, texts) => {
  nativeTexts = readNativeTexts(texts);
  buildApplicationMenu();
});

handle("desktop:close-window", () => {
  closeConfirmed = true;
  mainWindow?.close();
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

  await fs.mkdir(app.getPath("userData"), { recursive: true });
  await saves.writeFile(materiaLoadoutProfilesPath(), contents);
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

handle("desktop:install-update", (_event, discardUnsaved): boolean => {
  if (!updateDownloaded) {
    emitUpdate({ error: "No update has been downloaded yet.", installable: false, manual: true, type: "error" });

    return false;
  }

  // The installer closes the app by force, so it must not start while edits are unsaved.
  if (unsavedEdits && discardUnsaved !== true) {
    return false;
  }

  closeConfirmed = true;
  autoUpdater.quitAndInstall(false, true);

  return true;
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
  // An installer that could not be started leaves the app open: ask again before closing.
  closeConfirmed = false;

  // Check/download calls report their own failure (and the GitHub fallback);
  // only surface errors raised outside of them.
  if (updaterOperations === 0) {
    emitUpdate(updateError(error));
  }
});

process.on("uncaughtExceptionMonitor", (error) => log.error(error));
process.on("unhandledRejection", (reason) => log.error(reason));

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

  void app.whenReady().then(async () => {
    log.info(`Started version ${app.getVersion()} (Electron ${process.versions.electron})`);
    configureSession();
    buildApplicationMenu();

    const legacyWindow = await readLegacyStorage();

    createWindow();
    legacyWindow?.destroy();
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
