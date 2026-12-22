import { describe, expect, it } from "vitest";

import { openTestSave } from "../../test/realEditor";
import { previewPreset } from "./presetPreview";
import { presets } from "./presets";

describe("previewPreset", () => {
  it("lists the changes of every guarded preset and leaves the save alone", () => {
    const editor = openTestSave();
    const before = Buffer.from(editor.snapshot());

    for (const preset of presets.filter((entry) => entry.risk === "guarded")) {
      const { changes, alreadyApplied } = previewPreset(editor, preset);
      expect(changes.length + alreadyApplied, preset.id).toBeGreaterThan(0);
    }
    const piano = previewPreset(editor, presets.find((preset) => preset.id === "piano-all-s-rank")!);
    expect(piano.changes).toContainEqual({ after: expect.any(Number), before: 0, label: "On Our Way" });

    expect(Buffer.from(editor.snapshot()).equals(before)).toBe(true);
    expect(editor.getSaveFile().dirty).toBe(false);
  }, 30_000);
});
