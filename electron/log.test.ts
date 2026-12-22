// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { createLog, redact } from "./log";

describe("log", () => {
  it("leaves out the account name and the Steam id", () => {
    const home = "C:\\Users\\Some.One";

    expect(redact("open C:\\Users\\Some.One\\Documents\\Steam\\76561190000000000\\a.sav", home)).toBe("open ~\\Documents\\Steam\\#\\a.sav");
    expect(redact("at file:///c:/users/some.one/app/main.cjs:12:34", home)).toBe("at file:///~/app/main.cjs:12:34");
    expect(redact('{"path":"C:\\\\Users\\\\Some.One\\\\x"}', home)).toBe('{"path":"~\\\\x"}');
  });

  it("appends one line per message", () => {
    const folder = mkdtempSync(path.join(os.tmpdir(), "ff7-log-"));

    try {
      const file = path.join(folder, "logs", "editor.log");
      const log = createLog(file);

      log.info("started");
      log.error(new Error("broken"));

      expect(readFileSync(file, "utf8")).toMatch(/ info started\n.* error Error: broken/);
    } finally {
      rmSync(folder, { force: true, recursive: true });
    }
  });
});
