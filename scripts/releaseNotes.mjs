/** Prints the CHANGELOG.md section of the version in package.json (or its title with --title). */
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const { version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const sections = readFileSync(path.join(root, "CHANGELOG.md"), "utf8").replaceAll("\r\n", "\n").split(/^## /m).slice(1);
const section = sections.find((text) => text.split(/\s/, 1)[0] === version);

if (!section) {
  console.error(`CHANGELOG.md has no section for ${version}.`);
  process.exit(1);
}

const [title, ...notes] = section.split("\n");
console.log(process.argv.includes("--title") ? title.trim() : notes.join("\n").trim());
