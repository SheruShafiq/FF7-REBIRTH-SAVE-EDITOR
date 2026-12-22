import { cleanup, configure, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import App from "./App";

// Pages load on demand, and their first import is slow while other tests run.
configure({ asyncUtilTimeout: 10_000 });

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("App", () => {
  it("renders the save loader with the developer promo", () => {
    render(<App />);

    expect(screen.getByRole("button", { name: /select save file/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /final fantasy vii rebirth/i })).toBeInTheDocument();
    expect(screen.getByText(/want an app built like this one/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /github/i })).toHaveAttribute("href", "https://github.com/SheruShafiq");
    // What a new player needs to know before choosing a file.
    expect(screen.getByText(/FINAL FANTASY VII REBIRTH.Steam/)).toBeInTheDocument();
    expect(screen.getByText(/nothing is uploaded/i)).toBeInTheDocument();
  });

  it("loads a save into the overview and reaches party, experimental, and operations pages", async () => {
    const user = userEvent.setup();
    const fixturePath = path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav");
    const file = new File([readFileSync(fixturePath)], "ff7rebirth001.sav", {
      type: "application/octet-stream",
    });

    render(<App />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, file);

    // Landing page after load is the Overview, with the side menu alongside.
    // The editor chunk is loaded on demand, and its first import is slow under vitest's transform.
    expect((await screen.findAllByText("Party & Builds", {}, { timeout: 10_000 })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /active party/i }).length).toBeGreaterThan(0);
    // The load screen itself is gone once a save is open.
    expect(screen.queryByRole("button", { name: /select save file/i })).not.toBeInTheDocument();

    // Sections are opened from the persistent side menu (links).
    const openFromMenu = async (name: RegExp) => {
      await user.click(screen.getAllByRole("link", { name })[0]);
    };
    const backToMenu = async () => {
      await user.click(await screen.findByRole("link", { name: /overview/i }));
      await screen.findAllByText("Party & Builds");
    };

    // Active Party page (verified writer).
    await openFromMenu(/active party/i);
    expect(await screen.findByText("Active Slots")).toBeInTheDocument();
    expect(screen.getByText("Reserve Order")).toBeInTheDocument();
    expect(document.querySelector('[data-testid="active-party-slot-0"]')).not.toBeNull();
    await backToMenu();

    // Experimental gets its own page with deferred candidate scanning.
    await openFromMenu(/experimental/i);
    const scanButton = await screen.findByRole("button", { name: /scan progress candidates/i });
    expect(scanButton).toBeInTheDocument();
    await user.click(scanButton);
    expect((await screen.findAllByText(/candidate/i)).length).toBeGreaterThan(0);
    await backToMenu();

    // Operations page surfaces presets and reset flows.
    await openFromMenu(/^operations/i);
    expect(await screen.findByText("Safe Presets")).toBeInTheDocument();
  }, 40_000);
});
