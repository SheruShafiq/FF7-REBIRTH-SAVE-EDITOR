/**
 * Everything the desktop app does to save files on disk. Free of Electron
 * imports so it can be tested against real folders.
 *
 * The page never names a path. Opening a file hands it a random target id, and
 * Save writes to the file behind that id and nowhere else. The store remembers
 * the contents it last read or wrote for each target, so it notices when the
 * game (or a cloud sync) changed the file in the meantime.
 */
import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import {
  isValidDesktopBackupFilename,
  isValidDesktopSaveFilename,
  type DesktopBackup,
  type DesktopFoundSave,
  type DesktopOpenSaveResult,
  type DesktopSaveErrorCode,
  type DesktopSaveResult,
} from "../src/desktop/desktopBridge";
import {
  MAX_SAVE_BYTES,
  backupFilename,
  backupsToPrune,
  parseBackupFilename,
} from "../src/desktop/desktopSecurity";
import {
  GIL_ITEM_INDEX,
  ITEM_INDEX_SHIFT,
  ITEM_QUANTITY_SHIFT,
  ITEM_RECORD_LENGTH,
  ITEM_SLOTS,
  ITEM_TABLE_BASE,
  REBIRTH_SAVE_HEADER,
  REBIRTH_SAVE_SIZE,
} from "../src/domain/rebirth/saveLayout";

const PLAYTIME_OFFSET = 0x3c30;
const LOCK_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);
const STALE_TEMP_FILE = /^\.ff7rebirth\d+\.sav\.\d+\.\d+\.tmp$/i;
const STALE_TEMP_AGE_MS = 10 * 60 * 1000;
const WRITE_ATTEMPTS = 3;

interface Target {
  path: string;
  /** SHA-256 of the file as this app last read or wrote it. Missing until the file is opened. */
  hash?: string;
}

interface DiskVersion {
  bytes: Buffer;
  hash: string;
  modifiedAt: Date;
  stamp: string;
}

interface SaveStoreOptions {
  /** How long a locked file is retried before giving up. */
  lockTimeoutMs?: number;
  now?: () => Date;
}

class ChangedWhileWritingError extends Error {}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | undefined)?.code;
}

function failure(code: DesktopSaveErrorCode, error?: unknown): DesktopSaveResult {
  return {
    canceled: false,
    error: error instanceof Error ? error.message : code,
    errorCode: LOCK_CODES.has(errorCode(error) ?? "") ? "locked" : code,
    saved: false,
  };
}

function openFailure(code: DesktopSaveErrorCode, error?: unknown): DesktopOpenSaveResult {
  const { error: message, errorCode: mapped } = failure(code, error);

  return { canceled: false, error: message, errorCode: mapped };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pathKey(filePath: string): string {
  const resolved = path.resolve(filePath);

  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

async function stampOf(filePath: string): Promise<string> {
  try {
    const stats = await fs.stat(filePath);

    return `${stats.size}:${stats.mtimeMs}`;
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      return "missing";
    }

    throw error;
  }
}

export class SaveStore {
  private readonly targets = new Map<string, Target>();
  /** Contents this app itself wrote, per file, so their backups can be told apart from the game's. */
  private readonly ownVersions = new Map<string, Set<string>>();
  private readonly lockTimeoutMs: number;
  private readonly now: () => Date;
  /** All disk writes go through one queue so overlapping saves can never interleave. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: SaveStoreOptions = {}) {
    this.lockTimeoutMs = options.lockTimeoutMs ?? 3000;
    this.now = options.now ?? (() => new Date());
  }

  serialized<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);

    this.queue = run.catch(() => undefined);

    return run;
  }

  directoryOf(target: string | undefined): string | undefined {
    const known = target === undefined ? undefined : this.targets.get(target);

    return known && path.dirname(known.path);
  }

  has(target: string | undefined): boolean {
    return target !== undefined && this.targets.has(target);
  }

  release(target: string): void {
    this.targets.delete(target);
  }

  open(filePath: string): Promise<DesktopOpenSaveResult> {
    return this.serialized(() => this.read(filePath));
  }

  /** Opens the file behind a target again, as it is on disk now. */
  reopen(target: string): Promise<DesktopOpenSaveResult> {
    const known = this.targets.get(target);

    return known ? this.open(known.path) : Promise.resolve(openFailure("read-failed"));
  }

  private async read(filePath: string): Promise<DesktopOpenSaveResult> {
    const filename = path.basename(filePath);

    if (!/\.(sav|bak)$/i.test(filename)) {
      return openFailure("invalid-name");
    }

    try {
      if ((await fs.stat(filePath)).size > MAX_SAVE_BYTES) {
        return openFailure("too-large");
      }

      await this.removeStaleTempFiles(path.dirname(filePath));

      const file = await this.retryWhileLocked(() => fs.readFile(filePath));
      const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;

      // A backup or renamed copy gets no target, so Save can only ask for another place.
      if (!isValidDesktopSaveFilename(filename)) {
        return { bytes, canceled: false, filename };
      }

      const target = randomUUID();

      this.targets.set(target, { hash: sha256(file), path: filePath });

      return {
        bytes,
        canceled: false,
        filename,
        path: filePath,
        target,
      };
    } catch (error) {
      return openFailure("read-failed", error);
    }
  }

  /**
   * Writes to the file behind `target`. If somebody else changed that file
   * since this app last read or wrote it, nothing is written and the result
   * says `conflict`, unless `overwriteChanged` is set.
   */
  save(target: string, bytes: Uint8Array, overwriteChanged = false): Promise<DesktopSaveResult> {
    const known = this.targets.get(target);

    if (!known) {
      return Promise.resolve(failure("write-failed"));
    }

    return this.serialized(() => this.replace(known.path, bytes, target, overwriteChanged ? undefined : known.hash ?? ""));
  }

  /** Writes to a file the user just picked in a save dialog, and makes it the new target. */
  saveTo(filePath: string, bytes: Uint8Array): Promise<DesktopSaveResult> {
    if (!isValidDesktopSaveFilename(path.basename(filePath))) {
      return Promise.resolve(failure("invalid-name"));
    }

    return this.serialized(() => this.replace(filePath, bytes, randomUUID()));
  }

  /** Writes any other file (a manual backup, app data) with the same all-or-nothing guarantee. */
  writeFile(filePath: string, data: string | Uint8Array): Promise<void> {
    return this.serialized(() => this.atomicWrite(filePath, data));
  }

  private async replace(filePath: string, bytes: Uint8Array, target: string, expectedHash?: string, own = true): Promise<DesktopSaveResult> {
    const filename = path.basename(filePath);
    const hash = sha256(bytes);
    let backupPath: string | undefined;

    for (let attempt = 1; ; attempt += 1) {
      let current: DiskVersion | undefined;

      try {
        current = await this.readVersion(filePath);
      } catch (error) {
        return failure("backup-failed", error);
      }

      if (current && expectedHash !== undefined && current.hash !== expectedHash) {
        return { canceled: false, changedAt: current.modifiedAt.toISOString(), conflict: true, saved: false };
      }

      if (current?.hash !== hash) {
        try {
          backupPath = current ? await this.backUp(filePath, current) : undefined;
        } catch (error) {
          return failure("backup-failed", error);
        }

        try {
          await this.atomicWrite(filePath, bytes, current?.stamp ?? "missing");
        } catch (error) {
          // The file changed after it was backed up: look at the new version instead of replacing it.
          if (error instanceof ChangedWhileWritingError && attempt < WRITE_ATTEMPTS) {
            continue;
          }

          return { ...failure("write-failed", error), backupPath };
        }
      }

      this.targets.set(target, { hash, path: filePath });

      if (own) {
        this.rememberOwnVersion(filePath, hash);
      }

      return { backupPath, canceled: false, filename, path: filePath, saved: true, target };
    }
  }

  private rememberOwnVersion(filePath: string, hash: string): void {
    const key = pathKey(filePath);
    const versions = this.ownVersions.get(key) ?? new Set<string>();

    versions.add(hash);
    this.ownVersions.set(key, versions);
  }

  private async readVersion(filePath: string): Promise<DiskVersion | undefined> {
    try {
      const stats = await fs.stat(filePath);
      const bytes = await this.retryWhileLocked(() => fs.readFile(filePath));

      return { bytes, hash: sha256(bytes), modifiedAt: stats.mtime, stamp: `${stats.size}:${stats.mtimeMs}` };
    } catch (error) {
      if (errorCode(error) === "ENOENT") {
        return undefined;
      }

      throw error;
    }
  }

  /** Copies the version that is about to be replaced next to the save. Never overwrites a backup. */
  private async backUp(filePath: string, version: DiskVersion): Promise<string> {
    const directory = path.dirname(filePath);
    const filename = path.basename(filePath);
    const edited = this.ownVersions.get(pathKey(filePath))?.has(version.hash) ?? false;
    let backupPath: string;

    for (let copy = 1; ; copy += 1) {
      backupPath = path.join(directory, backupFilename(filename, this.now(), { copy, edited }));

      try {
        await fs.writeFile(backupPath, version.bytes, { flag: "wx", flush: true });
        break;
      } catch (error) {
        if (errorCode(error) !== "EEXIST") {
          await fs.rm(backupPath, { force: true }).catch(() => undefined);
          throw error;
        }
      }
    }

    // Keep the time the save was made, so the backup list and Explorer show it.
    await fs.utimes(backupPath, version.modifiedAt, version.modifiedAt).catch(() => undefined);

    try {
      const entries = await fs.readdir(directory);

      await Promise.all(backupsToPrune(entries, filename).map((entry) => fs.rm(path.join(directory, entry), { force: true })));
    } catch {
      // Pruning is best-effort.
    }

    return backupPath;
  }

  /** Writes to a sibling temp file, fsyncs, then renames over the target. */
  private async atomicWrite(filePath: string, data: string | Uint8Array, expectedStamp?: string): Promise<void> {
    const tempPath = path.join(path.dirname(filePath), `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`);

    try {
      await fs.writeFile(tempPath, data, { flush: true });
      await this.retryWhileLocked(async () => {
        if (expectedStamp !== undefined && (await stampOf(filePath)) !== expectedStamp) {
          throw new ChangedWhileWritingError("The save file changed while it was being replaced.");
        }

        await fs.rename(tempPath, filePath);
      });
    } catch (error) {
      await fs.rm(tempPath, { force: true }).catch(() => undefined);

      throw error;
    }
  }

  /** The game, cloud sync and virus scanners all hold files for a moment; wait for them. */
  private async retryWhileLocked<T>(task: () => Promise<T>): Promise<T> {
    const deadline = Date.now() + this.lockTimeoutMs;

    for (let attempt = 1; ; attempt += 1) {
      try {
        return await task();
      } catch (error) {
        if (!LOCK_CODES.has(errorCode(error) ?? "") || Date.now() >= deadline) {
          throw error;
        }

        await delay(Math.min(50 * attempt, 400));
      }
    }
  }

  private async removeStaleTempFiles(directory: string): Promise<void> {
    try {
      const entries = (await fs.readdir(directory)).filter((entry) => STALE_TEMP_FILE.test(entry));

      for (const entry of entries) {
        const filePath = path.join(directory, entry);

        if (Date.now() - (await fs.stat(filePath)).mtimeMs > STALE_TEMP_AGE_MS) {
          await fs.rm(filePath, { force: true });
        }
      }
    } catch {
      // Left-over temp files are harmless.
    }
  }

  async listBackups(target: string): Promise<DesktopBackup[]> {
    const known = this.targets.get(target);

    if (!known) {
      return [];
    }

    const directory = path.dirname(known.path);
    const slot = path.basename(known.path).replace(/\.sav$/i, "").toLowerCase();
    const entries = (await fs.readdir(directory)).filter(
      (entry) => isValidDesktopBackupFilename(entry) && entry.toLowerCase().startsWith(`${slot}.`),
    );
    const backups: DesktopBackup[] = [];

    for (const entry of entries) {
      const summary = await readSummary(path.join(directory, entry));

      if (summary) {
        const named = parseBackupFilename(entry);

        backups.push({
          edited: named?.edited ?? false,
          filename: entry,
          gil: summary.gil,
          playtimeSeconds: summary.playtimeSeconds,
          replacedAt: named?.date.toISOString(),
          savedAt: summary.modifiedAt.toISOString(),
        });
      }
    }

    return backups.sort((a, b) => (b.replacedAt ?? b.savedAt).localeCompare(a.replacedAt ?? a.savedAt));
  }

  /** Puts a backup back in the save slot. The version it replaces is backed up first, like any other save. */
  async restoreBackup(target: string, backupName: string): Promise<DesktopOpenSaveResult> {
    const known = this.targets.get(target);
    const listed = known && (await this.listBackups(target)).some((backup) => backup.filename === backupName);

    if (!known || !listed) {
      return openFailure("read-failed");
    }

    return this.serialized(async () => {
      let bytes: Buffer;

      try {
        bytes = await this.retryWhileLocked(() => fs.readFile(path.join(path.dirname(known.path), backupName)));
      } catch (error) {
        return openFailure("read-failed", error);
      }

      const written = await this.replace(known.path, bytes, randomUUID(), undefined, false);

      if (!written.saved) {
        return { canceled: false, error: written.error, errorCode: written.errorCode };
      }

      if (written.target) {
        this.targets.delete(written.target);
      }

      return { ...(await this.read(known.path)), backupPath: written.backupPath };
    });
  }

  /** Lists the save slots below the game's own save folders, newest first. */
  async findSaves(roots: readonly string[]): Promise<DesktopFoundSave[]> {
    const found: DesktopFoundSave[] = [];

    for (const root of roots) {
      for (const directory of [root, ...(await subdirectories(root))]) {
        const entries = await fs.readdir(directory).catch(() => [] as string[]);

        for (const filename of entries.filter(isValidDesktopSaveFilename)) {
          const filePath = path.join(directory, filename);
          const summary = await readSummary(filePath);

          if (summary) {
            found.push({
              filename,
              folder: path.basename(directory),
              gil: summary.gil,
              playtimeSeconds: summary.playtimeSeconds,
              savedAt: summary.modifiedAt.toISOString(),
              target: this.register(filePath),
            });
          }
        }
      }
    }

    return found.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  /** A target for a file that was listed but not opened: it can be opened or restored, not saved over. */
  private register(filePath: string): string {
    for (const [id, target] of this.targets) {
      if (target.hash === undefined && pathKey(target.path) === pathKey(filePath)) {
        return id;
      }
    }

    const id = randomUUID();

    this.targets.set(id, { path: filePath });

    return id;
  }
}

async function subdirectories(root: string): Promise<string[]> {
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);

  return entries.filter((entry) => entry.isDirectory()).map((entry) => path.join(root, entry.name));
}

interface SaveSummary {
  gil: number;
  modifiedAt: Date;
  playtimeSeconds: number;
}

/** Gil is an ordinary item row, so its place differs from save to save. */
function findGil(items: Buffer): number {
  for (let row = 0; row < items.length; row += ITEM_RECORD_LENGTH) {
    if (items.readUInt32LE(row + ITEM_INDEX_SHIFT) === GIL_ITEM_INDEX) {
      return items.readUInt32LE(row + ITEM_QUANTITY_SHIFT);
    }
  }

  return 0;
}

/** Playtime and Gil of a file that really is a Rebirth save; undefined for anything else. */
async function readSummary(filePath: string): Promise<SaveSummary | undefined> {
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;

  try {
    handle = await fs.open(filePath, "r");

    const stats = await handle.stat();

    if (stats.size !== REBIRTH_SAVE_SIZE) {
      return undefined;
    }

    const buffer = Buffer.alloc(8);

    await handle.read(buffer, 0, 8, 0);

    if (REBIRTH_SAVE_HEADER.some((byte, index) => buffer[index] !== byte)) {
      return undefined;
    }

    await handle.read(buffer, 0, 4, PLAYTIME_OFFSET);

    const items = Buffer.alloc(ITEM_SLOTS * ITEM_RECORD_LENGTH);

    await handle.read(items, 0, items.length, ITEM_TABLE_BASE);

    return { gil: findGil(items), modifiedAt: stats.mtime, playtimeSeconds: buffer.readUInt32LE(0) };
  } catch {
    return undefined;
  } finally {
    await handle?.close().catch(() => undefined);
  }
}
