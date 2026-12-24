/**
 * Rewrites the generated part of THIRD_PARTY_NOTICES.md: the licence of every
 * npm package that ends up in the website or the desktop app. Run it after
 * adding or updating a package that the app itself uses.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const noticesPath = path.join(root, "THIRD_PARTY_NOTICES.md");
const MARKER = "<!-- Everything below is written by `npm run generate:notices`. -->";
// Not imported by our own code: the offline worker that vite-plugin-pwa writes for the website.
const EXTRA = ["workbox-cacheable-response", "workbox-core", "workbox-expiration", "workbox-precaching", "workbox-routing", "workbox-strategies"];

function importedPackages() {
  const names = new Set(EXTRA);

  for (const folder of ["src", "electron"]) {
    for (const entry of readdirSync(path.join(root, folder), { recursive: true })) {
      if (!/\.tsx?$/.test(entry) || /\.test\.|^test[\\/]/.test(entry)) continue;

      const code = readFileSync(path.join(root, folder, entry), "utf8");

      for (const [, name] of code.matchAll(/(?:from|import)\s*\(?\s*["']((?:@[\w-]+\/)?[\w-][\w.-]*)[^"']*["']/g)) {
        // Electron brings its own licence files.
        if (name !== "electron" && !name.startsWith("node:")) names.add(name);
      }
    }
  }

  return names;
}

function findPackage(name, from) {
  for (const folder of createRequire(path.join(from, "package.json")).resolve.paths(name) ?? []) {
    if (existsSync(path.join(folder, name, "package.json"))) return path.join(folder, name);
  }

  return undefined;
}

const packages = new Map();

function collect(name, from) {
  const folder = findPackage(name, from);

  if (!folder) return;

  const info = JSON.parse(readFileSync(path.join(folder, "package.json"), "utf8"));
  const key = `${info.name} ${info.version}`;

  if (packages.has(key) || info.name.startsWith("@types/")) return;

  const licenseFile = readdirSync(folder).find((file) => /^(licen[cs]e|copying)/i.test(file));

  packages.set(key, {
    license: typeof info.license === "string" ? info.license : info.license?.type ?? "see text",
    text: licenseFile
      ? readFileSync(path.join(folder, licenseFile), "utf8").replaceAll("\r\n", "\n").trim()
      : `Licence: ${info.license}. The package contains no licence text. Author: ${info.author?.name ?? info.author ?? "not named"}.`,
  });

  for (const dependency of Object.keys(info.dependencies ?? {})) collect(dependency, folder);
}

for (const name of importedPackages()) collect(name, root);

// Many packages share the exact same text; print it once.
const byText = new Map();

for (const [key, { license, text }] of [...packages].sort(([a], [b]) => a.localeCompare(b))) {
  byText.set(text, [...(byText.get(text) ?? []), `${key} (${license})`]);
}

const sections = [...byText].map(([text, names]) => `### ${names.join(", ")}\n\n\`\`\`text\n${text}\n\`\`\`\n`);
const notices = readFileSync(noticesPath, "utf8").replaceAll("\r\n", "\n");

writeFileSync(noticesPath, `${notices.slice(0, notices.indexOf(MARKER) + MARKER.length)}\n\n## npm packages\n\n${sections.join("\n")}`);
console.log(`${packages.size} packages, ${byText.size} licence texts.`);
