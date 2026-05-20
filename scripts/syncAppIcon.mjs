import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import pngToIco from "png-to-ico";

const currentFile = fileURLToPath(import.meta.url);
const rootDir = path.resolve(path.dirname(currentFile), "..");
const sourceIconPath = path.join(rootDir, "public", "icons", "app-icon.png");
const buildDir = path.join(rootDir, "build");
const buildPngPath = path.join(buildDir, "icon.png");
const buildIcoPath = path.join(buildDir, "icon.ico");

await fs.mkdir(buildDir, { recursive: true });
await fs.copyFile(sourceIconPath, buildPngPath);

const iconBuffer = await pngToIco(sourceIconPath);
await fs.writeFile(buildIcoPath, iconBuffer);