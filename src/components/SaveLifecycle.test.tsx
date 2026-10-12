import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import App from "../App";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("save lifecycle", () => {
  it("keeps the open save when a later file is invalid, and ejecting returns to the loader", async () => {
    const user = userEvent.setup();
    const fixture = readFileSync(path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav"));

    render(<App />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;

    await user.upload(input, new File([fixture], "ff7rebirth001.sav"));
    expect((await screen.findAllByText("Party & Builds", {}, { timeout: 10_000 })).length).toBeGreaterThan(0);

    await user.upload(input, new File([fixture], "not-a-save.sav"));
    // Give the (rejected) load a moment to settle; the editor must still be showing.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByRole("button", { name: /select save file/i })).not.toBeInTheDocument();
    expect(screen.getAllByText("Party & Builds").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: /eject/i }));
    expect(await screen.findByRole("button", { name: /select save file/i })).toBeInTheDocument();
  }, 30_000);
});
