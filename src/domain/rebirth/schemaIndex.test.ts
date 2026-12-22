import { describe, expect, it } from "vitest";

import { openFixture } from "../../test/saveFixtures";
import { buildSchemaIndex } from "./schemaIndex";

describe("search index", () => {
  it("leaves out everything the pages hide", () => {
    const index = buildSchemaIndex(openFixture("late").getFeatureSections());

    expect(index.length).toBeGreaterThan(5_000);
    expect(index.filter((entry) => entry.intItem?.hidden || entry.flag?.hidden || entry.bitflagsItem?.hidden)).toEqual([]);
    expect(index.some((entry) => entry.fieldLabel.includes("???"))).toBe(false);
    expect(index.some((entry) => entry.fieldLabel === "Quantity")).toBe(true);
  });
});
