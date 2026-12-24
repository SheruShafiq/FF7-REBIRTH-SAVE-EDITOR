import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "./en.json";
import es from "./es.json";
import ja from "./ja.json";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

function flatten(value: Json, prefix = "", out: Record<string, Json> = {}): Record<string, Json> {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out);
    }
  } else if (Array.isArray(value)) {
    value.forEach((child, index) => flatten(child, `${prefix}[${index}]`, out));
  } else {
    out[prefix] = value;
  }
  return out;
}

/**
 * Hand-rolled English plural helpers ({{plural}}, {{slotPlural}}, ...) are
 * intentionally absent from Japanese, which has no grammatical plural.
 */
function isPluralHelper(name: string): boolean {
  return /plural$/i.test(name);
}

function placeholders(text: string, ignorePluralHelpers: boolean): string[] {
  const names = new Set<string>();
  for (const match of text.matchAll(/\{\{\s*([^{},\s]+)[^{}]*\}\}/g)) {
    if (ignorePluralHelpers && isPluralHelper(match[1])) continue;
    names.add(match[1]);
  }
  return [...names].sort();
}

const enFlat = flatten(en as Json);
const jaFlat = flatten(ja as Json);
const esFlat = flatten(es as Json);
const enKeys = Object.keys(enFlat);

/** Every key that the source asks for by name, with the file it is in. */
function usedKeys(): Map<string, string> {
  const root = path.resolve(process.cwd(), "src");
  const used = new Map<string, string>();
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!/\.tsx?$/u.test(file) || /\.test\./u.test(file)) continue;
    const source = readFileSync(path.join(root, file), "utf8");
    for (const match of source.matchAll(/\b(?:t|tr|i18next\.t)\(\s*"([^"]+)"|\b(?:labelKey|descriptionKey|i18nKey|key): "([a-zA-Z]+(?:\.[a-zA-Z0-9_-]+)+)"/gu)) {
      used.set(match[1] ?? match[2], file);
    }
    // Keys chosen in a condition: t(open ? "a.b" : "a.c")
    for (const match of source.matchAll(/\bt\([^"`()]*\? "([^"]+)" : "([^"]+)"/gu)) {
      used.set(match[1], file).set(match[2], file);
    }
  }
  return used;
}

describe("locale files", () => {
  it("contain every text the source asks for", () => {
    const missing = [...usedKeys()]
      .filter(([key]) => !(key in enFlat) && !(`${key}_other` in enFlat))
      .map(([key, file]) => `${key} (${file})`);
    expect(missing, `Used in the source, but in neither language file:\n${missing.join("\n")}`).toEqual([]);
  });

  it.each([
    ["ja", jaFlat],
    ["es", esFlat],
  ] as const)("%s has the same key set as en", (name, flat) => {
    const missingInTranslation = enKeys.filter((key) => !(key in flat));
    const missingInEn = Object.keys(flat).filter((key) => !(key in enFlat));
    expect(
      { missingInTranslation, missingInEn },
      `Locale key mismatch.\nMissing in ${name}.json:\n${missingInTranslation.join("\n") || "(none)"}\nMissing in en.json:\n${missingInEn.join("\n") || "(none)"}`,
    ).toEqual({ missingInTranslation: [], missingInEn: [] });
  });

  it.each([
    ["en", enFlat],
    ["ja", jaFlat],
    ["es", esFlat],
  ] as const)("%s values are all non-empty strings", (_name, flat) => {
    const bad = Object.entries(flat)
      .filter(([, value]) => typeof value !== "string" || value.trim() === "")
      .map(([key]) => key);
    expect(bad, `Empty or non-string values:\n${bad.join("\n")}`).toEqual([]);
  });

  it.each([
    ["ja", jaFlat],
    ["es", esFlat],
  ] as const)("%s values use the same {{placeholders}} as en", (name, flat) => {
    const mismatches: string[] = [];
    for (const key of enKeys) {
      const enValue = enFlat[key];
      const value = flat[key];
      if (typeof enValue !== "string" || typeof value !== "string") continue;
      const expected = placeholders(enValue, true);
      const actual = placeholders(value, false);
      if (expected.join("|") !== actual.join("|")) {
        mismatches.push(`${key}: en {${expected.join(", ")}} vs ${name} {${actual.join(", ")}}`);
      }
    }
    expect(mismatches, `Placeholder mismatches:\n${mismatches.join("\n")}`).toEqual([]);
  });
});
