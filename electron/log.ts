import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const MAX_LOG_BYTES = 512 * 1024;
const MAX_LINE_LENGTH = 2000;

export interface Log {
  debug: (message: unknown) => void;
  error: (message: unknown) => void;
  info: (message: unknown) => void;
  warn: (message: unknown) => void;
}

/** Users attach the log to public bug reports, so account names and Steam ids are left out. */
export function redact(text: string, homeDirectory = os.homedir()): string {
  const home = homeDirectory.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\\|\//g, "[\\\\/]+");

  return text
    .replace(new RegExp(home, "gi"), "~")
    .replace(/\d{7,}/g, "#");
}

/** A small text log: one file plus one older file, never any save contents. */
export function createLog(filePath: string): Log {
  const write = (level: string, message: unknown): void => {
    const text = message instanceof Error ? message.stack ?? message.message : String(message);
    const line = `${new Date().toISOString()} ${level} ${redact(text).slice(0, MAX_LINE_LENGTH)}\n`;

    try {
      mkdirSync(path.dirname(filePath), { recursive: true });

      if ((statSync(filePath, { throwIfNoEntry: false })?.size ?? 0) > MAX_LOG_BYTES) {
        renameSync(filePath, `${filePath}.old`);
      }

      appendFileSync(filePath, line);
    } catch {
      // Logging must never get in the way.
    }
  };

  return {
    debug: () => undefined,
    error: (message) => write("error", message),
    info: (message) => write("info", message),
    warn: (message) => write("warn", message),
  };
}
