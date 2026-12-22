import { describe, expect, it } from "vitest";

import { getPartialValue, makeOperations } from "./format";
import type { IntOperation } from "./types";

const part = (to: "minutes" | "seconds" | "milliseconds"): IntOperation => ({ convert: { from: "seconds", to } });

describe("time values", () => {
  it("shows every race time (stored in hundredths of a second) exactly", () => {
    const hundredths: IntOperation = { "/": 100 };
    const wrong: number[] = [];

    for (let raw = 0; raw < 60_000; raw += 1) {
      const minutes = makeOperations(raw, [hundredths, part("minutes")]);
      const seconds = makeOperations(raw, [hundredths, part("seconds")]);
      const milliseconds = makeOperations(raw, [hundredths, part("milliseconds")]);

      if ((minutes * 60 + seconds) * 100 + milliseconds / 10 !== raw) wrong.push(raw);
    }

    expect(wrong).toEqual([]);
  });

  it("reads typed thousandths back unchanged from a decimal field", () => {
    const operations = [part("milliseconds")];
    const wrong: number[] = [];

    for (let typed = 0; typed < 1000; typed += 1) {
      for (const whole of [0, 2, 59, 83]) {
        const stored = Math.fround(getPartialValue(Math.fround(whole + 0.25), makeOperations(typed, operations, true), operations));
        if (makeOperations(stored, operations) !== typed) wrong.push(whole * 1000 + typed);
      }
    }

    expect(wrong).toEqual([]);
  });

  it("keeps the other parts when one part of a race time is typed", () => {
    const wrong: number[] = [];

    for (let raw = 0; raw < 6_000; raw += 7) {
      const operations: IntOperation[] = [{ "/": 100 }, part("milliseconds")];
      const next = getPartialValue(raw, makeOperations(120, operations, true), operations);

      if (next !== Math.floor(raw / 100) * 100 + 12) wrong.push(raw);
    }

    expect(wrong).toEqual([]);
  });
});
