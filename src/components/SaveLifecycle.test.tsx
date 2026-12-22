import { cleanup, configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import App from "../App";

configure({ asyncUtilTimeout: 10_000 });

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

  it("opens the page a link asked for, and asks before unsaved edits are thrown away", async () => {
    window.history.replaceState(null, "", "/party");
    const user = userEvent.setup();
    const fixture = readFileSync(path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav"));
    render(<App />);
    await screen.findByRole("button", { name: /select save file/i });

    await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, new File([fixture], "ff7rebirth001.sav"));
    const title = await screen.findByRole("heading", { level: 1, name: "Active Party" });
    expect(window.location.pathname).toBe("/party");
    await waitFor(() => expect(title).toHaveFocus());
    expect(document.title).toBe("Active Party - FF7 Rebirth Save Editor");

    await user.click(screen.getByRole("button", { name: "Story-safe" }));
    await user.click(screen.getByRole("button", { name: /eject/i }));
    await user.click(await screen.findByRole("button", { name: "Keep Editing" }));
    expect(title).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /eject/i }));
    await user.click(await screen.findByRole("button", { name: "Discard Changes" }));
    expect(await screen.findByRole("button", { name: /select save file/i })).toBeInTheDocument();
  }, 40_000);
});
