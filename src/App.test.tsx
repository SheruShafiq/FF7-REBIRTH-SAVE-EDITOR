import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import App from "./App";

describe("App", () => {
  it("renders the save loader", () => {
    render(<App />);

    expect(screen.getByRole("button", { name: /select save file/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /final fantasy vii rebirth/i })).toBeInTheDocument();
  });

  it("loads the Rebirth menu shell and reveals Experimental only in all-fields mode", async () => {
    const user = userEvent.setup();
    const fixturePath = path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav");
    const file = new File([readFileSync(fixturePath)], "ff7rebirth001.sav", {
      type: "application/octet-stream",
    });

    render(<App />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, file);

    // After loading, the Completion Dashboard is now the default view
    expect(await screen.findByText("World Intel")).toBeInTheDocument();
    expect(screen.getByText("Main Menu")).toBeInTheDocument();
    expect(screen.getAllByText("Cloud").length).toBeGreaterThan(0);
    expect(screen.queryByText("Experimental")).not.toBeInTheDocument();

    fireEvent.error(screen.getAllByAltText("Cloud")[0]);

    expect(screen.getByText("C")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "All Fields" }));
    await user.click(await screen.findByText("Experimental"));

    expect(await screen.findByText("Experimental Progress")).toBeInTheDocument();
    expect(screen.getAllByText("Quest / Story Candidates").length).toBeGreaterThan(0);
  });
});
