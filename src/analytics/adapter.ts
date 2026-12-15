/**
 * The one interface every analytics backend sits behind. The core
 * (core.ts) decides IF anything may be sent; an adapter only knows HOW.
 *
 * The core calls an adapter only on the web build, in production, outside
 * automated browsers, and it calls `event` / `pageView` only while the user's
 * consent is "granted". Adapters must never throw into the app.
 */
import type { AnalyticsEventName, AnalyticsPayload, CommonParams } from "./events";
import type { RouteTemplate } from "./routes";

export interface AnalyticsContext {
  /** Template of the page the user is on (never the real URL). */
  route: RouteTemplate;
  common: CommonParams;
}

export interface AnalyticsAdapter {
  readonly id: string;
  /** Consent was given (now, or earlier and remembered). Idempotent. */
  enable(): void;
  /** No consent, or consent withdrawn: stop sending and remove identifiers. Idempotent. */
  disable(): void;
  event(name: AnalyticsEventName, params: AnalyticsPayload, context: AnalyticsContext): void;
  pageView(context: AnalyticsContext): void;
}
