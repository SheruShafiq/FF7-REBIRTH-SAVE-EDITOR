import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * The packaged page is served from app://editor/ instead of file://. A file://
 * page may read every file on the PC; this address only reaches the app's own
 * dist folder.
 */
export const APP_SCHEME = "app";
export const APP_HOST = "editor";
export const APP_INDEX_URL = `${APP_SCHEME}://${APP_HOST}/index.html`;

const CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** The file in `root` that a request is for, or undefined when it points anywhere else. */
export function resolveAppFile(requestUrl: string, root: string): string | undefined {
  try {
    const url = new URL(requestUrl);

    if (url.protocol !== `${APP_SCHEME}:` || url.host !== APP_HOST) {
      return undefined;
    }

    const pathname = decodeURIComponent(url.pathname);

    if (pathname.includes("\0") || pathname.includes("\\") || pathname.includes(":")) {
      return undefined;
    }

    const filePath = path.join(root, pathname === "/" ? "index.html" : pathname);
    const relative = path.relative(root, filePath);

    return relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? filePath : undefined;
  } catch {
    return undefined;
  }
}

export async function serveAppFile(requestUrl: string, root: string, contentSecurityPolicy: string): Promise<Response> {
  const filePath = resolveAppFile(requestUrl, root);

  if (!filePath) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const body = await fs.readFile(filePath);

    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Length": String(body.byteLength),
        "Content-Security-Policy": contentSecurityPolicy,
        "Content-Type": CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
