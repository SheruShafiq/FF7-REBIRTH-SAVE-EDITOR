/**
 * Route templates for analytics. Real URLs never leave the app: a path is
 * reduced to one of a fixed set of templates first, and the query string is
 * dropped except for the standard campaign (utm_*) parameters.
 */
import { APP_ROUTES } from "../app/routes";

/** A path that is safe to report: one of the app's own route patterns. */
export type RouteTemplate = string & { readonly __routeTemplate: unique symbol };

export const ROOT_ROUTE = "/" as RouteTemplate;
export const SECTION_ROUTE = "/section/:sectionId" as RouteTemplate;
export const UNKNOWN_ROUTE = "/:unknown" as RouteTemplate;

const STATIC_ROUTES: ReadonlySet<string> = new Set<string>(["/", ...APP_ROUTES.map((route) => route.path)]);

/** Section ids that ship with the app (so they say nothing about the user). */
const KNOWN_SECTION_IDS: ReadonlySet<string> = new Set<string>(
  APP_ROUTES.map((route) => route.sectionId).filter((id): id is string => typeof id === "string"),
);

const SECTION_PATH = /^\/section\/([^/]+)$/;

/** Campaign parameters Google Analytics understands; nothing else from the query string is kept. */
const UTM_KEYS: ReadonlySet<string> = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "utm_source_platform",
  "utm_creative_format",
  "utm_marketing_tactic",
]);
const UTM_VALUE_MAX_LENGTH = 100;

/** Maps a router pathname to its template. Anything unrecognised collapses to a placeholder. */
export function routeTemplate(pathname: unknown): RouteTemplate {
  if (typeof pathname !== "string") return UNKNOWN_ROUTE;

  // react-router matches case-insensitively and ignores a trailing slash.
  let path = pathname.split(/[?#]/, 1)[0].toLowerCase();
  if (path.length > 1) path = path.replace(/\/+$/, "");
  if (path === "") path = "/";

  if (STATIC_ROUTES.has(path)) return path as RouteTemplate;

  const section = SECTION_PATH.exec(path);
  if (section) {
    return KNOWN_SECTION_IDS.has(section[1]) ? (`/section/${section[1]}` as RouteTemplate) : SECTION_ROUTE;
  }

  return UNKNOWN_ROUTE;
}

export function isRouteTemplate(value: unknown): value is RouteTemplate {
  if (typeof value !== "string") return false;
  if (value === SECTION_ROUTE || value === UNKNOWN_ROUTE || STATIC_ROUTES.has(value)) return true;
  const section = SECTION_PATH.exec(value);
  return Boolean(section && KNOWN_SECTION_IDS.has(section[1]));
}

/**
 * The `page_location` reported for a page: origin + route template, plus any
 * utm_* parameters. Dialog parameters (`?bulk=`, `?import=`, `?diff=`) and
 * every other query key are dropped, as is the hash.
 */
export function buildPageLocation(origin: string, template: RouteTemplate, search = ""): string {
  const safeTemplate = isRouteTemplate(template) ? template : UNKNOWN_ROUTE;
  const kept = new URLSearchParams();

  try {
    for (const [key, value] of new URLSearchParams(search)) {
      if (UTM_KEYS.has(key) && !kept.has(key) && value) {
        kept.set(key, value.slice(0, UTM_VALUE_MAX_LENGTH));
      }
    }
  } catch {
    // Malformed query string: report the page without campaign parameters.
  }

  const query = kept.toString();
  return `${origin}${safeTemplate}${query ? `?${query}` : ""}`;
}

/** Only the referring site's origin is reported, never its path or query. */
export function sanitizeReferrer(referrer: unknown): string {
  if (typeof referrer !== "string" || !referrer) return "";
  try {
    const url = new URL(referrer);
    return url.protocol === "https:" || url.protocol === "http:" ? `${url.origin}/` : "";
  } catch {
    return "";
  }
}
