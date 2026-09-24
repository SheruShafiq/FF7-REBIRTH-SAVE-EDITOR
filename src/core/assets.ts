// BASE_URL is set by Vite from the `base` config option:
//   '/'   → web builds (mode === 'web') — absolute paths, works with SPA catch-all routing
//   './'  → desktop/dev builds           — relative paths, resolves correctly from
//             both file:// (Electron production/ASAR) and http:// (Vite dev server)
const BASE = (() => {
  const base = import.meta.env.BASE_URL ?? "./";
  return base.endsWith("/") ? base : `${base}/`;
})();

export function assetPath(path: string): string {
  const normalized = path.replace(/^\/+/, "");
  const optimized = normalized.startsWith("game-assets/") && normalized.endsWith(".png")
    ? `${normalized.slice(0, -4)}.webp`
    : normalized;

  return `${BASE}${optimized}`;
}

export function assetCssUrl(path: string): string {
  return `url("${assetPath(path)}")`;
}
