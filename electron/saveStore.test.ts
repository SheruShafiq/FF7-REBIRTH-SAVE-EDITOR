// @vitest-environment node
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { DesktopOpenSaveResult } from "../src/desktop/desktopBridge";
import { RebirthSaveEditor } from "../src/domain/rebirth/RebirthSaveEditor";
import { SaveStore } from "./saveStore";

const FIXTURE = path.resolve("src/test/fixtures/ff7rebirth001.sav");
const OTHER_FIXTURE = path.resolve("src/test/fixtures/ff7rebirth005-zero-qty-rows.sav");

let folder: string;
let slot1: string;
let slot2: string;
let store: SaveStore;

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const read = (file: string): Promise<string> => fs.readFile(file, "utf8");
const backups = async (): Promise<string[]> => (await fs.readdir(folder)).filter((entry) => entry.endsWith(".bak"));
const backupContents = async (): Promise<string[]> => (await Promise.all((await backups()).map((entry) => read(path.join(folder, entry))))).sort();

async function open(file: string): Promise<DesktopOpenSaveResult & { target: string }> {
  const result = await store.open(file);

  expect(result.target).toBeTruthy();

  return result as DesktopOpenSaveResult & { target: string };
}

beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), "ff7-store-"));
  slot1 = path.join(folder, "ff7rebirth001.sav");
  slot2 = path.join(folder, "ff7rebirth002.sav");
  await fs.writeFile(slot1, "slot one");
  await fs.writeFile(slot2, "slot two");
  store = new SaveStore({ lockTimeoutMs: 200 });
});

afterEach(async () => {
  await fs.rm(folder, { force: true, recursive: true });
});

describe("where Save writes", () => {
  it("writes to the file behind the target and leaves other slots alone", async () => {
    await open(slot1);
    const second = await open(slot2);

    expect(await store.save(second.target, bytes("slot two, edited"))).toMatchObject({ filename: "ff7rebirth002.sav", saved: true });
    expect(await read(slot1)).toBe("slot one");
    expect(await read(slot2)).toBe("slot two, edited");
  });

  it("cannot write through a target that was released", async () => {
    const { target } = await open(slot1);

    store.release(target);

    expect((await store.save(target, bytes("x"))).saved).toBe(false);
    expect(await read(slot1)).toBe("slot one");
  });

  it("refuses names that are not save slots", async () => {
    expect(await store.saveTo(path.join(folder, "notes.txt"), bytes("x"))).toMatchObject({ errorCode: "invalid-name", saved: false });
    expect(await store.open(path.join(folder, "notes.txt"))).toMatchObject({ errorCode: "invalid-name" });
  });

  it.each(["ff7rebirth001.backup.sav", "ff7rebirth001 (1).sav", "ff7rebirth001.sav.2026-12-22_10-15-30.bak"])("opens %s, but gives no way to save over it", async (name) => {
    const file = path.join(folder, name);
    await fs.copyFile(slot1, file);

    const opened = await store.open(file);

    expect(opened).toMatchObject({ canceled: false, filename: name });
    expect(new Uint8Array(opened.bytes!)).toEqual(new Uint8Array(await fs.readFile(slot1)));
    expect(opened.target).toBeUndefined();
  });
});

describe("a file that changed on disk", () => {
  it("is not replaced until the user says so, and is backed up then", async () => {
    const { target } = await open(slot1);

    expect((await store.save(target, bytes("edit 1"))).saved).toBe(true);
    await fs.writeFile(slot1, "two hours of new progress");

    const refused = await store.save(target, bytes("edit 2"));

    expect(refused).toMatchObject({ conflict: true, saved: false });
    expect(Date.parse(refused.changedAt!)).not.toBeNaN();
    expect(await read(slot1)).toBe("two hours of new progress");

    const forced = await store.save(target, bytes("edit 2"), true);

    expect(forced.saved).toBe(true);
    expect(await read(slot1)).toBe("edit 2");
    expect(await read(forced.backupPath!)).toBe("two hours of new progress");
    expect(await backupContents()).toEqual(["slot one", "two hours of new progress"]);
  });

  it("is noticed before the first save too", async () => {
    const { target } = await open(slot1);

    await fs.writeFile(slot1, "changed after opening");

    expect(await store.save(target, bytes("edit"))).toMatchObject({ conflict: true, saved: false });
    expect(await backups()).toEqual([]);
  });

  it("can be opened again instead", async () => {
    const { target } = await open(slot1);

    await fs.writeFile(slot1, "newer");

    const reopened = await store.reopen(target);

    expect(new TextDecoder().decode(reopened.bytes)).toBe("newer");
    expect((await store.save(reopened.target!, bytes("edit"))).saved).toBe(true);
  });

  it("is backed up when Save As picks an existing file", async () => {
    const result = await store.saveTo(slot2, bytes("new"));

    expect(await read(result.backupPath!)).toBe("slot two");
    expect(await read(slot2)).toBe("new");
  });
});

describe("backups", () => {
  it("keeps every version it replaces, also within one second", async () => {
    store = new SaveStore({ now: () => new Date(2026, 9, 12, 10, 15, 30) });

    const { target } = await open(slot1);

    await store.save(target, bytes("edit 1"));
    await store.save(target, bytes("edit 2"));
    await store.save(target, bytes("edit 3"));

    expect(await backupContents()).toEqual(["edit 1", "edit 2", "slot one"]);
    expect((await backups()).sort()).toEqual([
      "ff7rebirth001.sav.2026-10-12_10-15-30-2.edited.bak",
      "ff7rebirth001.sav.2026-10-12_10-15-30.bak",
      "ff7rebirth001.sav.2026-10-12_10-15-30.edited.bak",
    ]);
  });

  it("does not claim a backup when nothing was replaced", async () => {
    const { target } = await open(slot1);

    expect((await store.save(target, bytes("slot one"))).backupPath).toBeUndefined();
    expect(await backups()).toEqual([]);
  });

  it("writes nothing when the backup cannot be made", async () => {
    // A clock that produces a name with a path separator makes every backup fail.
    store = new SaveStore({ now: () => ({ getDate: () => "a/b", getFullYear: () => 1, getHours: () => 1, getMinutes: () => 1, getMonth: () => 1, getSeconds: () => 1 }) as unknown as Date });

    const { target } = await open(slot1);

    expect(await store.save(target, bytes("edit"))).toMatchObject({ errorCode: "backup-failed", saved: false });
    expect(await read(slot1)).toBe("slot one");
  });

  it("lists real saves with their playtime and Gil, and puts one back after backing up the current file", async () => {
    await fs.copyFile(FIXTURE, slot1);
    const { target } = await open(slot1);
    const original = await fs.readFile(FIXTURE);
    const edited = await fs.readFile(OTHER_FIXTURE);

    await store.save(target, edited);
    await fs.writeFile(path.join(folder, "ff7rebirth001.sav.2020-01-01_00-00-00.bak"), "not a save");

    const [backup, ...others] = await store.listBackups(target);

    expect(others).toEqual([]);
    const editor = new RebirthSaveEditor();

    editor.loadArrayBuffer("ff7rebirth001.sav", new Uint8Array(original).buffer);
    expect(backup).toMatchObject({ edited: false, gil: Number(editor.read("gil")) });
    expect(backup.playtimeSeconds).toBeGreaterThan(0);

    // A modded amount beyond 2,147,483,647 is shown as the editor shows it, not as a negative number.
    editor.write("gil", 3_000_000_000);
    await fs.writeFile(path.join(folder, "ff7rebirth001.sav.2020-01-02_00-00-00.bak"), Buffer.from(editor.export()));
    expect((await store.listBackups(target)).map(({ gil }) => gil)).toContain(3_000_000_000);

    const restored = await store.restoreBackup(target, backup.filename);

    expect(Buffer.from(restored.bytes!).equals(original)).toBe(true);
    expect((await fs.readFile(slot1)).equals(original)).toBe(true);
    expect((await fs.readFile(restored.backupPath!)).equals(edited)).toBe(true);
    expect(await store.restoreBackup(target, "../ff7rebirth002.sav")).toMatchObject({ errorCode: "read-failed" });
  });
});

describe("locked files and left-overs", () => {
  it.runIf(process.platform === "win32")("reports a read-only file as locked and leaves it alone", async () => {
    const { target } = await open(slot1);

    await fs.chmod(slot1, 0o444);

    expect(await store.save(target, bytes("edit"))).toMatchObject({ errorCode: "locked", saved: false });
    await fs.chmod(slot1, 0o666);
    expect(await read(slot1)).toBe("slot one");
    expect((await fs.readdir(folder)).filter((entry) => entry.endsWith(".tmp"))).toEqual([]);
  });

  it("removes temp files that a crash left behind, but not fresh ones", async () => {
    const old = path.join(folder, ".ff7rebirth001.sav.123.456.tmp");
    const fresh = path.join(folder, ".ff7rebirth001.sav.123.789.tmp");

    await fs.writeFile(old, "");
    await fs.writeFile(fresh, "");
    await fs.utimes(old, new Date(0), new Date(0));
    await open(slot1);

    expect(await fs.readdir(folder)).not.toContain(path.basename(old));
    expect(await fs.readdir(folder)).toContain(path.basename(fresh));
  });
});

describe("finding saves", () => {
  it("lists the slots in the account folders and opens one of them", async () => {
    const account = path.join(folder, "Steam", "1234");

    await fs.mkdir(account, { recursive: true });
    await fs.copyFile(FIXTURE, path.join(account, "ff7rebirth003.sav"));
    await fs.writeFile(path.join(account, "ff7rebirth004.sav"), "not a save");

    const found = await store.findSaves([path.join(folder, "Steam"), path.join(folder, "EOS")]);

    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ filename: "ff7rebirth003.sav", folder: "1234" });
    // Listed is not opened: nothing can be written over it yet.
    expect(await store.save(found[0].target, bytes("x"))).toMatchObject({ conflict: true, saved: false });
    expect((await store.reopen(found[0].target)).filename).toBe("ff7rebirth003.sav");
  });
});
