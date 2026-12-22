// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getItemVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";

const listFiles = (folder: string): string[] => readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name).replaceAll("\\", "/"));

describe("files that ship with the app", () => {
  it("are all used: every picture in public/game-assets is named in the code or belongs to an item", () => {
    const code = listFiles("src")
      .filter((file) => /\.(css|ts|tsx)$/.test(file) && !/\.test\./.test(file))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    // Some material pictures have names that are put together from an item number.
    const items = Array.from({ length: 0x2000 }, (_, index) => getItemVisualByIndex(index)?.src).join("\n");
    const used = `${code}\n${items}`;
    const unused = listFiles("public/game-assets").filter((file) => {
      const { name } = path.parse(file);

      return !used.includes(`${name}.webp`) && !used.includes(`${name}.png`);
    });

    expect(unused).toEqual([]);
  });
});

describe("web hosting (vercel.json)", () => {
  const config = JSON.parse(readFileSync("vercel.json", "utf8")) as { rewrites: { source: string }[] };
  const rewritten = (url: string): boolean => config.rewrites.some(({ source }) => new RegExp(`^${source}$`).test(url));

  it("answers pages with the app, but a missing file with an error instead of a page", () => {
    expect(["/", "/home", "/materia-loadouts"].map(rewritten)).toEqual([true, true, true]);
    expect(["/assets/old.js", "/game-assets/icons/x.webp", "/sfx/x.wav", "/icons/x.png"].map(rewritten)).toEqual([false, false, false, false]);
  });
});
