/**
 * Writes a 64 px copy of every item picture to public/game-assets/icons-small.
 * Lists show pictures at 22 to 32 px; the originals (512 to 1024 px) are for the
 * detail panel. Stops when a picture has only one colour, because that is an
 * empty placeholder and would be shown as a black square.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const source = path.join(process.cwd(), "public", "game-assets", "icons");
const target = path.join(process.cwd(), "public", "game-assets", "icons-small");
const SIZE = 64;

const files = (await fs.readdir(source, { recursive: true })).filter((file) => file.endsWith(".webp"));
const blank = [];

async function convert(file) {
  const image = sharp(path.join(source, file));
  const { channels } = await image.stats();
  if (channels.every(({ min, max }) => min === max)) {
    blank.push(file);
    return;
  }
  const output = path.join(target, file);
  await fs.mkdir(path.dirname(output), { recursive: true });
  await image.resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 82 }).toFile(output);
}

for (let index = 0; index < files.length; index += 16) {
  await Promise.all(files.slice(index, index + 16).map(convert));
}

if (blank.length) {
  console.error(`Pictures with only one colour (delete them and their entry in the manifest):\n${blank.join("\n")}`);
  process.exit(1);
}
console.log(`${files.length} thumbnails written to ${path.relative(process.cwd(), target)}`);
