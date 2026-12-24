/**
 * The ONLY place analytics event names and their parameters are defined.
 *
 * Privacy rules for this file (enforced by events.test.ts):
 *  - every parameter is a fixed enum, a boolean, or a route template;
 *  - nothing here may carry save contents or anything derived from them
 *    (gil, levels, names, play time, item ids), file names or paths, loadout
 *    profile names, imported file content, error messages or stack traces.
 *
 * `sanitizeEvent` re-checks every value at runtime, so a wrong call site can
 * only ever drop an event, never leak a free-form string.
 */
import { isRouteTemplate, type RouteTemplate } from "./routes";

type ParamSpec = readonly string[] | "boolean" | "route";

export const EVENT_SCHEMA = {
  /** Once per page load. */
  app_open: {},
  save_load_ok: { input: ["picker", "drop", "native"] },
  save_load_failed: { code: ["empty", "invalidFilename", "invalidHeader", "oversized", "truncated", "other"] },
  feature_used: {
    feature: [
      "preset_apply",
      "bulk_add",
      "inventory_add",
      "inventory_delete",
      "section_import",
      "party_formation",
      "weapon_slot",
      "enemy_intel",
      "experimental",
      "gilgamesh_revert",
      "loadout_apply",
      "loadout_capture",
      "loadout_import",
      "loadout_export_json",
      "loadout_export_csv",
    ],
  },
  dialog_open: { dialog: ["bulk", "import", "diff"] },
  command_palette_action: {
    action: ["backup", "bulk-items", "bulk-materia", "bulk-weapons", "bulk-transmuter", "import", "diff"],
  },
  save_export: { mode: ["save", "save_as"], warned: "boolean" },
  backup_made: {},
  save_closed: {},
  language_switch: { to: ["en", "ja", "es"] },
  sfx_toggle: { state: ["on", "off"] },
  promo_click: { id: ["github", "x", "linkedin", "paypal"] },
  update_prompt: { action: ["shown", "reload", "download", "open_releases", "restart"] },
  app_error: { kind: ["render", "global"], route: "route" },
} as const satisfies Record<string, Record<string, ParamSpec>>;

type Schema = typeof EVENT_SCHEMA;

type ParamValue<Spec> = Spec extends readonly (infer Value)[]
  ? Value
  : Spec extends "boolean"
    ? boolean
    : Spec extends "route"
      ? RouteTemplate
      : never;

export type AnalyticsEventName = keyof Schema;

export type AnalyticsEventParams<Name extends AnalyticsEventName> = {
  -readonly [Key in keyof Schema[Name]]: ParamValue<Schema[Name][Key]>;
};

/** `track("app_open")` takes no params; `track("save_load_ok", { input })` requires them. */
export type TrackArgs<Name extends AnalyticsEventName> = keyof Schema[Name] extends never
  ? [params?: AnalyticsEventParams<Name>]
  : [params: AnalyticsEventParams<Name>];

export type FeatureId = AnalyticsEventParams<"feature_used">["feature"];
export type CommandPaletteActionId = AnalyticsEventParams<"command_palette_action">["action"];
export type SaveLoadFailureCode = AnalyticsEventParams<"save_load_failed">["code"];
export type SaveLoadInput = AnalyticsEventParams<"save_load_ok">["input"];

/** What an adapter receives: values already checked against EVENT_SCHEMA. */
export type AnalyticsPayload = Record<string, string | boolean>;

/** Sent with every event. */
export interface CommonParams {
  platform: "web" | "desktop";
  app_version: string;
  locale: "en" | "ja" | "es";
}

const SAVE_LOAD_FAILURE_CODES: readonly string[] = EVENT_SCHEMA.save_load_failed.code;

/** Maps a validation code to the fixed enum; anything unknown (or absent) becomes "other". */
export function toSaveLoadFailureCode(code: unknown): SaveLoadFailureCode {
  return typeof code === "string" && SAVE_LOAD_FAILURE_CODES.includes(code) ? (code as SaveLoadFailureCode) : "other";
}

/**
 * Returns the event's parameters reduced to exactly the schema's keys, or
 * null when the event is unknown or any value is outside its allowed set.
 * Extra keys are dropped.
 */
export function sanitizeEvent(name: unknown, params: unknown): AnalyticsPayload | null {
  if (typeof name !== "string" || !Object.hasOwn(EVENT_SCHEMA, name)) return null;

  const spec: Record<string, ParamSpec> = EVENT_SCHEMA[name as AnalyticsEventName];
  const input = params !== null && typeof params === "object" ? (params as Record<string, unknown>) : {};
  const clean: AnalyticsPayload = {};

  for (const [key, allowed] of Object.entries(spec)) {
    const value = Object.hasOwn(input, key) ? input[key] : undefined;

    if (allowed === "boolean") {
      if (typeof value !== "boolean") return null;
      clean[key] = value;
    } else if (allowed === "route") {
      if (!isRouteTemplate(value)) return null;
      clean[key] = value;
    } else {
      if (typeof value !== "string" || !allowed.includes(value)) return null;
      clean[key] = value;
    }
  }

  return clean;
}
