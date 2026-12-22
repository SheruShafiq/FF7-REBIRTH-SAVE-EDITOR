import { assetPath } from "../../core/assets";

const ICONS = "game-assets/icons/";
const SMALL_ICONS = "game-assets/icons-small/";

/**
 * The 64 px copy of an item picture, for rows and lists that show it at 22 to 32 px.
 * `npm run generate:thumbnails` makes the copies; other pictures are returned unchanged.
 */
export function thumbSrc(src: string): string {
  const base = assetPath(ICONS);
  return src.startsWith(base) ? assetPath(SMALL_ICONS) + src.slice(base.length) : src;
}
