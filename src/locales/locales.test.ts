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

describe("locale files", () => {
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
