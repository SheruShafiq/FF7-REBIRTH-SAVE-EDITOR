/**
 * Pure (Electron-free) security helpers for the desktop shell. Kept separate
 * from electron/main.ts so they can be unit tested under vitest.
 */

/** Real Steam saves are 23,381,104 bytes; anything past 64 MB is not a save. */
export const MAX_SAVE_BYTES = 64 * 1024 * 1024;
export const MIN_SAVE_BYTES = 1024;
export const MAX_LOADOUT_PROFILES_BYTES = 10 * 1024 * 1024;
export const MAX_FILENAME_LENGTH = 255;
/** Backups of versions that came from the game or another program. */
export const BACKUPS_TO_KEEP = 10;
/** Backups of versions this app wrote itself between two saves. */
export const EDITED_BACKUPS_TO_KEEP = 5;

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

/**
 * True when `raw` is the app itself: exactly the packaged page (app://), or any
 * URL on the dev server origin for http(s) apps.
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

  if (app.protocol === "http:" || app.protocol === "https:") {
    return url.origin === app.origin;
  }

  // Custom schemes have no origin in Node, so compare the parts.
  return url.protocol === app.protocol && url.host === app.host && url.pathname === app.pathname;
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
 * Content-Security-Policy applied to the packaged (app://) renderer by the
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

/**
 * `ff7rebirth001.sav` -> `ff7rebirth001.sav.2026-10-12_10-15-30.bak`, in the
 * PC's own time. `edited` marks a version this app wrote itself; `copy` keeps
 * two backups made in the same second apart.
 */
export function backupFilename(saveFilename: string, now: Date, { copy = 1, edited = false }: { copy?: number; edited?: boolean } = {}): string {
  const stamp =
    `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
    `_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

  return `${saveFilename}.${stamp}${copy > 1 ? `-${copy}` : ""}${edited ? ".edited" : ""}.bak`;
}

export interface ParsedBackupFilename {
  copy: number;
  date: Date;
  edited: boolean;
  saveFilename: string;
}

/** Reads the names above, and the UTC names (`….sav.20261012-101530.bak`) that versions up to 1.3 wrote. */
export function parseBackupFilename(filename: string): ParsedBackupFilename | undefined {
  const current = /^(.+\.sav)\.(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})(?:-(\d+))?(\.edited)?\.bak$/i.exec(filename);

  if (current) {
    const [year, month, day, hour, minute, second] = current.slice(2, 8).map(Number);

    return {
      copy: Number(current[8] ?? 1),
      date: new Date(year, month - 1, day, hour, minute, second),
      edited: Boolean(current[9]),
      saveFilename: current[1],
    };
  }

  const old = /^(.+\.sav)\.(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})\.bak$/i.exec(filename);

  if (old) {
    const [year, month, day, hour, minute, second] = old.slice(2, 8).map(Number);

    return { copy: 1, date: new Date(Date.UTC(year, month - 1, day, hour, minute, second)), edited: false, saveFilename: old[1] };
  }

  return undefined;
}

/**
 * Given directory entries, returns the automatic backups of `saveFilename` that
 * may be deleted. The oldest one (the save before this app ever touched it) is
 * never deleted. The app's own intermediate versions are counted separately, so
 * pressing Save many times cannot push out a version that came from the game.
 */
export function backupsToPrune(entries: readonly string[], saveFilename: string, keep = BACKUPS_TO_KEEP, keepEdited = EDITED_BACKUPS_TO_KEEP): string[] {
  const backups = entries
    .map((entry) => ({ entry, parsed: parseBackupFilename(entry) }))
    .filter((backup): backup is { entry: string; parsed: ParsedBackupFilename } => (
      backup.parsed?.saveFilename.toLowerCase() === saveFilename.toLowerCase()
    ))
    .sort((a, b) => b.parsed.date.getTime() - a.parsed.date.getTime() || b.parsed.copy - a.parsed.copy);
  const removable = backups.slice(0, -1);

  return [
    ...removable.filter(({ parsed }) => !parsed.edited).slice(keep),
    ...removable.filter(({ parsed }) => parsed.edited).slice(keepEdited),
  ].map(({ entry }) => entry);
}
