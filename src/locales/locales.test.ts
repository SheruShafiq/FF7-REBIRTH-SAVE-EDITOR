import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "./en.json";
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
const enKeys = Object.keys(enFlat);
const jaKeys = Object.keys(jaFlat);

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

  it("have the same key sets", () => {
    const missingInJa = enKeys.filter((key) => !(key in jaFlat));
    const missingInEn = jaKeys.filter((key) => !(key in enFlat));
    expect(
      { missingInJa, missingInEn },
      `Locale key mismatch.\nMissing in ja.json:\n${missingInJa.join("\n") || "(none)"}\nMissing in en.json:\n${missingInEn.join("\n") || "(none)"}`,
    ).toEqual({ missingInJa: [], missingInEn: [] });
  });

  it.each([
    ["en", enFlat],
    ["ja", jaFlat],
  ] as const)("%s values are all non-empty strings", (_name, flat) => {
    const bad = Object.entries(flat)
      .filter(([, value]) => typeof value !== "string" || value.trim() === "")
      .map(([key]) => key);
    expect(bad, `Empty or non-string values:\n${bad.join("\n")}`).toEqual([]);
  });

  it("ja values use the same {{placeholders}} as en", () => {
    const mismatches: string[] = [];
    for (const key of enKeys) {
      const enValue = enFlat[key];
      const jaValue = jaFlat[key];
      if (typeof enValue !== "string" || typeof jaValue !== "string") continue;
      const expected = placeholders(enValue, true);
      const actual = placeholders(jaValue, false);
      if (expected.join("|") !== actual.join("|")) {
        mismatches.push(`${key}: en {${expected.join(", ")}} vs ja {${actual.join(", ")}}`);
      }
    }
    expect(mismatches, `Placeholder mismatches:\n${mismatches.join("\n")}`).toEqual([]);
  });
});
