/**
 * Pure (Electron-free) security helpers for the desktop shell. Kept separate
 * from electron/main.ts so they can be unit tested under vitest.
 */

/** Real Steam saves are 23,381,104 bytes; anything past 64 MB is not a save. */
export const MAX_SAVE_BYTES = 64 * 1024 * 1024;
export const MIN_SAVE_BYTES = 1024;
export const MAX_LOADOUT_PROFILES_BYTES = 10 * 1024 * 1024;
export const MAX_FILENAME_LENGTH = 255;
export const BACKUPS_TO_KEEP = 5;

/** Hosts the renderer is allowed to open in the user's browser (https only). */
export const ALLOWED_EXTERNAL_HOSTS: readonly string[] = [
  "github.com",
  "www.linkedin.com",
  "www.paypal.com",
  "www.github.com",
  "x.com",
  "www.x.com",
  "twitter.com",
  "www.twitter.com",
];

export function isAllowedExternalUrl(raw: unknown): boolean {
  if (typeof raw !== "string") {
    return false;
  }

  let url: URL;

  try {
    url = new URL(raw);
  } catch {
    return false;
  }

  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    (url.port === "" || url.port === "443") &&
    ALLOWED_EXTERNAL_HOSTS.includes(url.hostname.toLowerCase())
  );
}

function comparablePath(pathname: string): string {
  let decoded = pathname;

  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // keep the raw pathname
  }

  // Windows drive letters are case-insensitive (file:///C:/ vs file:///c:/).
  return /^\/[a-zA-Z]:/.test(decoded) ? decoded.toLowerCase() : decoded;
}

/**
 * True when `raw` is the app itself: the exact packaged index file for file://
 * apps, or any URL on the dev server origin for http(s) apps.
 */
export function isAppUrl(raw: unknown, appUrl: string): boolean {
  if (typeof raw !== "string" || !raw) {
    return false;
  }

  let url: URL;
  let app: URL;

  try {
    url = new URL(raw);
    app = new URL(appUrl);
  } catch {
    return false;
  }

  if (app.protocol === "file:") {
    return url.protocol === "file:" && comparablePath(url.pathname) === comparablePath(app.pathname);
  }

  return url.origin === app.origin;
}

/**
 * The strict policy, one entry per directive. The desktop app uses exactly
 * this. The web build may append sources to it (src/analytics/csp.ts), which
 * is why it is a list; nothing in the desktop code path ever extends it.
 */
export const STRICT_CSP_DIRECTIVES: ReadonlyArray<readonly [directive: string, sources: string]> = [
  ["default-src", "'self'"],
  ["script-src", "'self'"],
  ["style-src", "'self' 'unsafe-inline'"],
  ["img-src", "'self' data: blob:"],
  ["font-src", "'self' data:"],
  ["connect-src", "'self'"],
  ["media-src", "'self' blob: data:"],
  ["worker-src", "'self' blob:"],
  ["object-src", "'none'"],
  ["base-uri", "'self'"],
  ["form-action", "'none'"],
  ["frame-src", "'none'"],
];

export function serializeContentSecurityPolicy(directives: ReadonlyArray<readonly [directive: string, sources: string]>): string {
  return directives.map(([directive, sources]) => `${directive} ${sources}`).join("; ");
}

/**
 * Content-Security-Policy applied to the packaged (file://) renderer by the
 * main process, and written into the desktop build's index.html. Not used in
 * dev: Vite's React-refresh preamble is an inline script, which
 * `script-src 'self'` would block.
 *
 * The desktop renderer can write save files through the bridge, so this
 * policy must never allow a remote origin: no third-party scripts, no
 * outbound connections.
 */
export function buildContentSecurityPolicy(): string {
  return serializeContentSecurityPolicy(STRICT_CSP_DIRECTIVES);
}

export type SaveBytesResult = { bytes: Uint8Array } | { error: string };

/** Validates the untrusted IPC payload for a save file and returns a byte view. */
export function validateSaveBytes(value: unknown): SaveBytesResult {
  let view: Uint8Array;

  if (ArrayBuffer.isView(value)) {
    view = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  } else if (Object.prototype.toString.call(value) === "[object ArrayBuffer]") {
    view = new Uint8Array(value as ArrayBuffer);
  } else {
    return { error: "Save data must be an ArrayBuffer." };
  }

  if (view.byteLength < MIN_SAVE_BYTES || view.byteLength > MAX_SAVE_BYTES) {
    return { error: "Save data has an implausible size." };
  }

  return { bytes: view };
}

export function validateSuggestedName(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_FILENAME_LENGTH ? value : undefined;
}

export function isValidLoadoutContents(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_LOADOUT_PROFILES_BYTES && utf8Length(value) <= MAX_LOADOUT_PROFILES_BYTES;
}

function utf8Length(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

/** `ff7rebirth001.sav` -> `ff7rebirth001.sav.20261012-101530.bak` (UTC). */
export function backupFilename(saveFilename: string, now: Date): string {
  const stamp =
    `${pad(now.getUTCFullYear(), 4)}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}` +
    `-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;

  return `${saveFilename}.${stamp}.bak`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Given directory entries, returns the timestamped backups of `saveFilename` beyond the newest `keep`. */
export function backupsToPrune(entries: readonly string[], saveFilename: string, keep = BACKUPS_TO_KEEP): string[] {
  const pattern = new RegExp(`^${escapeRegExp(saveFilename)}\\.\\d{8}-\\d{6}\\.bak$`);

  return entries
    .filter((entry) => pattern.test(entry))
    .sort()
    .reverse()
    .slice(keep);
}
