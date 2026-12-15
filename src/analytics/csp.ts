/**
 * Content-Security-Policy for the WEB build. Identical to the strict desktop
 * policy unless a Google Analytics measurement id is configured, in which
 * case exactly the origins gtag.js needs are appended and nothing else.
 *
 * Loaded by vite.config.ts through Node's native TypeScript loader, hence the
 * explicit `.ts` import extensions.
 */
import { STRICT_CSP_DIRECTIVES, serializeContentSecurityPolicy } from "../desktop/desktopSecurity.ts";
import { isValidGaMeasurementId } from "./config.ts";

/** The only additions the web policy may ever get. No 'unsafe-*', no wildcards beyond Google's hit hosts. */
export const GA_CSP_SOURCES: Readonly<Record<string, readonly string[]>> = {
  "script-src": ["https://www.googletagmanager.com"],
  "connect-src": [
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://www.googletagmanager.com",
  ],
  "img-src": ["https://*.google-analytics.com", "https://www.googletagmanager.com"],
};

export function buildWebContentSecurityPolicy(gaMeasurementId: string): string {
  if (!isValidGaMeasurementId(gaMeasurementId)) {
    return serializeContentSecurityPolicy(STRICT_CSP_DIRECTIVES);
  }

  return serializeContentSecurityPolicy(
    STRICT_CSP_DIRECTIVES.map(([directive, sources]) => {
      const extra = GA_CSP_SOURCES[directive];
      return [directive, extra ? `${sources} ${extra.join(" ")}` : sources] as const;
    }),
  );
}
