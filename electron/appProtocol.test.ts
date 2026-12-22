// @vitest-environment node
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { resolveAppFile, serveAppFile } from "./appProtocol";

const root = path.resolve("dist");

describe("the app's own address", () => {
  it("reaches files in the app folder", () => {
    expect(resolveAppFile("app://editor/", root)).toBe(path.join(root, "index.html"));
    expect(resolveAppFile("app://editor/assets/a%20b.js?v=1", root)).toBe(path.join(root, "assets", "a b.js"));
  });

  it("reaches nothing else", () => {
    for (const url of [
      "app://editor/../package.json",
      "app://editor/%2e%2e/package.json",
      "app://editor/..%5cpackage.json",
      "app://editor/%2e%2e%2fpackage.json",
      "app://editor/C:/Windows/win.ini",
      "app://editor/%00",
      "app://other/index.html",
      "file:///C:/Windows/win.ini",
      "nonsense",
    ]) {
      const file = resolveAppFile(url, root);

      expect(file === undefined || file.startsWith(root + path.sep), url).toBe(true);
    }
  });

  it("serves files with their type and the strict policy, and 404 otherwise", async () => {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "ff7-app-"));

    try {
      await fs.writeFile(path.join(folder, "index.html"), "<p>hi</p>");

      const page = await serveAppFile("app://editor/index.html", folder, "default-src 'self'");

      expect(await page.text()).toBe("<p>hi</p>");
      expect(page.headers.get("content-type")).toContain("text/html");
      expect(page.headers.get("content-security-policy")).toBe("default-src 'self'");
      expect((await serveAppFile("app://editor/missing.js", folder, "")).status).toBe(404);
    } finally {
      await fs.rm(folder, { force: true, recursive: true });
    }
  });
});
