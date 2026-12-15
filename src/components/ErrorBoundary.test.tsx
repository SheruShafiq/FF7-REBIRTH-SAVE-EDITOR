import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { saveEditedFile } from "../adapters/fileAdapter";
import { track } from "../analytics";
import { ErrorBoundary } from "./ErrorBoundary";

vi.mock("../analytics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../analytics")>()),
  track: vi.fn(),
}));

vi.mock("../adapters/fileAdapter", () => ({
  saveEditedFile: vi.fn(async (filename: string) => ({ canceled: false, filename, saved: true })),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function Bomb({ explode }: { explode: boolean }) {
  if (explode) throw new Error("render exploded");
  return <p>all good</p>;
}

function Harness({ getRecoverySave }: { getRecoverySave?: () => { bytes: ArrayBuffer; filename: string } | null }) {
  const [explode, setExplode] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setExplode(false)}>defuse</button>
      <ErrorBoundary getRecoverySave={getRecoverySave}>
        <Bomb explode={explode} />
      </ErrorBoundary>
    </>
  );
}

describe("ErrorBoundary", () => {
  it("tells analytics only that a render crashed and on which route, never the error itself", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(<Harness />);

    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("app_error", { kind: "render", route: "/" });
    expect(JSON.stringify(vi.mocked(track).mock.calls)).not.toMatch(/render exploded|Error|stack|\.tsx?/);
  });

  it("shows a recovery screen and downloads the in-memory save", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const user = userEvent.setup();
    const bytes = new Uint8Array([1, 2, 3]).buffer;

    render(<Harness getRecoverySave={() => ({ bytes, filename: "ff7rebirth001.sav" })} />);

    expect(screen.getByRole("alert")).toHaveTextContent("render exploded");
    await user.click(screen.getByRole("button", { name: /download current save/i }));

    expect(saveEditedFile).toHaveBeenCalledWith("ff7rebirth001.sav", bytes, true);
  });

  it("recovers with Try again once the cause is gone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const user = userEvent.setup();

    render(<Harness />);

    expect(screen.queryByRole("button", { name: /download current save/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "defuse" }));
    await user.click(screen.getByRole("button", { name: /try again/i }));

    expect(screen.getByText("all good")).toBeInTheDocument();
  });
});
