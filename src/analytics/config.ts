/**
 * Analytics configuration. This file is also loaded by vite.config.ts through
 * Node's native TypeScript loader, so it must stay dependency-free and use
 * erasable syntax only.
 */

/**
 * Google Analytics 4 measurement id for the WEB build, e.g. "G-ABC123DEF4".
 *
 * While this is empty, analytics is fully inert everywhere: no consent
 * banner, no gtag.js, no cookies, and the web Content-Security-Policy stays
 * identical to the desktop one. Filling it in is the only code change needed
 * to switch web analytics on (the desktop build never has analytics).
 */
export const GA_MEASUREMENT_ID: string = "G-2QFJYK65ZN";

/** Only the public website counts visits; preview deployments and copies do not. */
export const ANALYTICS_HOSTNAME = "ff-7-rebirth-save-editor.vercel.app";

const GA_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/;

/** The id ends up in a script URL and in cookie names, so only the real GA4 shape is accepted. */
export function isValidGaMeasurementId(id: unknown): id is string {
  return typeof id === "string" && GA_MEASUREMENT_ID_PATTERN.test(id);
}
