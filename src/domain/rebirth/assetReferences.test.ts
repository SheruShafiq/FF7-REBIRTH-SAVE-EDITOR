import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getItemVisualByIndex, getMateriaVisualByIndex, getWeaponVisualByIndex } from "./inventoryVisualAssets";
import { itemList, materiaList, weaponList } from "./resource";
import { partyMembers, sectionVisuals } from "./visualAssets";

const publicDir = path.resolve(process.cwd(), "public");
const srcDir = path.resolve(process.cwd(), "src");

/** Character ids rendered by the materia loadout target selector and similar UI. */
const characterPortraitIds = [
  "cloud",
  "barret",
  "tifa",
  "aerith",
  "red-xiii",
  "yuffie",
  "cait-sith",
  "zack",
  "sephiroth",
];

describe("asset references", () => {
  it("resolves every static assetPath/assetCssUrl reference to a bundled file", () => {
    const refs = collectStaticAssetReferences();

    // Guard against the scanner silently matching nothing. (Background images
    // are now the animated Lifestream component, so static refs are fewer.)
    expect(refs.length).toBeGreaterThanOrEqual(3);

    for (const { file, ref } of refs) {
      expect(existsSync(publicFilePath(ref)), `${ref} (referenced from ${file})`).toBe(true);
    }
  });

  it("resolves a visual asset for every item, materia, and weapon resource entry", () => {
    const checked = new Set<string>();

    for (const item of itemList) {
      expectVisualSrcExists(getItemVisualByIndex(item.index)?.src, `item ${item.index} (${item.name})`, checked);
    }

    for (const materia of materiaList) {
      expectVisualSrcExists(getMateriaVisualByIndex(materia.index)?.src, `materia ${materia.index} (${materia.name})`, checked);
    }

    for (const weapon of weaponList) {
      expectVisualSrcExists(getWeaponVisualByIndex(weapon.index)?.src, `weapon ${weapon.index} (${weapon.name})`, checked);
    }
  });

  it("keeps section art and character portraits on bundled files", () => {
    for (const [sectionId, visual] of Object.entries(sectionVisuals)) {
      expect(existsSync(publicFilePath(visual.art)), `section art for ${sectionId}: ${visual.art}`).toBe(true);
      expect(existsSync(publicFilePath(visual.icon)), `section icon for ${sectionId}: ${visual.icon}`).toBe(true);
    }

    for (const member of partyMembers) {
      expect(existsSync(publicFilePath(member.portrait)), `portrait for ${member.id}`).toBe(true);
      expect(existsSync(publicFilePath(member.render)), `render for ${member.id}`).toBe(true);
    }

    for (const id of characterPortraitIds) {
      const portrait = `game-assets/characters/portraits/${id}.png`;
      expect(existsSync(publicFilePath(portrait)), portrait).toBe(true);
    }
  });
});

function expectVisualSrcExists(src: string | undefined, label: string, checked: Set<string>): void {
  if (!src || checked.has(src)) {
    return;
  }

  checked.add(src);
  expect(existsSync(publicFilePath(src)), `${label}: ${src}`).toBe(true);
}

/** Maps an assetPath() result (or raw public-relative path) onto the public dir. */
function publicFilePath(ref: string): string {
  const cleaned = ref.replace(/^\.?\/+/, "");
  const optimized = cleaned.startsWith("game-assets/") && cleaned.endsWith(".png")
    ? `${cleaned.slice(0, -4)}.webp`
    : cleaned;

  return path.join(publicDir, optimized);
}

function collectStaticAssetReferences(): { file: string; ref: string }[] {
  const refs: { file: string; ref: string }[] = [];
  const pattern = /asset(?:Path|CssUrl)\(\s*["'`]([^"'`]+)["'`]\s*\)/g;

  for (const file of walkSourceFiles(srcDir)) {
    const content = readFileSync(file, "utf8");

    for (const match of content.matchAll(pattern)) {
      const ref = match[1];

      // Template literals with interpolation are dynamic references; those are
      // covered by the resource-level checks above.
      if (ref.includes("${")) {
        continue;
      }

      refs.push({ file: path.relative(srcDir, file), ref });
    }
  }

  return refs;
}

function walkSourceFiles(dir: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);

    if (statSync(fullPath).isDirectory()) {
      files.push(...walkSourceFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.tsx?$/.test(entry)) {
      files.push(fullPath);
    }
  }

  return files;
}
