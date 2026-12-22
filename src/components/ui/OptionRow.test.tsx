import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../../i18n";
import { InputProvider } from "../../input/InputProvider";
import { heldStep, parseNumberInput } from "./numberInput";
import { NumberRow, SelectRow, ToggleRow } from "./OptionRow";

const commit = vi.fn();
const back = vi.fn();

function Gil({ start = 500, max = 9_999_999 }: { start?: number; max?: number }) {
  const [value, setValue] = useState(start);
  return <NumberRow label="Gil" value={value} max={max} onCommit={(next) => { commit(next); setValue(next); }} />;
}

const OPTIONS = ["Cloud", "Barret", "Tifa"].map((label, value) => ({ label, value }));

function Leader({ onChange }: { onChange: (value: number) => void }) {
  const [value, setValue] = useState(0);
  return <SelectRow label="Leader" value={value} options={OPTIONS} onChange={(next) => { onChange(next); setValue(next); }} />;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.removeEventListener("game-back", back);
});

describe("parseNumberInput", () => {
  it.each([
    ["1,000,000", 1_000_000],
    ["1 000", 1000],
    ["１２３４", 1234],
    ["1.000.000", 1_000_000],
    ["50 %", 50],
    ["-3", -3],
  ])("reads %s", (text, value) => {
    expect(parseNumberInput(text, { suffix: "%" })).toEqual({ kind: "value", value });
  });

  it("keeps decimals only where they are allowed", () => {
    expect(parseNumberInput("1.5", { integer: false })).toEqual({ kind: "value", value: 1.5 });
  });

  it("tells empty from wrong", () => {
    expect(parseNumberInput("  ")).toEqual({ kind: "empty" });
    expect(parseNumberInput("12abc")).toEqual({ kind: "invalid" });
  });
});

describe("heldStep", () => {
  it("grows while the direction is held, but not on short ranges", () => {
    expect([0, 1300, 2500, 3700].map((ms) => heldStep(1, 9_999_999, ms))).toEqual([1, 10, 100, 1000]);
    expect(heldStep(1, 99, 10_000)).toBe(1);
  });
});

describe("NumberRow", () => {
  it("Esc puts the old number back and does not leave the page", async () => {
    window.addEventListener("game-back", back);
    render(<InputProvider><Gil /></InputProvider>);
    const user = userEvent.setup();

    await user.click(screen.getByRole("textbox", { name: "Gil" }));
    await user.keyboard("123456{Escape}");

    expect(commit).not.toHaveBeenCalled();
    expect(back).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveValue("500");
    expect(screen.getByRole("group", { name: "Gil" })).toHaveFocus();
  });

  it("Enter writes once", async () => {
    render(<Gil />);
    await userEvent.setup().type(screen.getByRole("textbox"), "{Control>}a{/Control}1,000{Enter}");
    expect(commit.mock.calls).toEqual([[1000]]);
  });

  it("an emptied field changes nothing", async () => {
    render(<Gil />);
    const user = userEvent.setup();
    await user.clear(screen.getByRole("textbox"));
    await user.tab();
    expect(commit).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveValue("500");
  });

  it("says when text is not a number or the number is too high", async () => {
    render(<Gil max={999} />);
    const user = userEvent.setup();
    const input = screen.getByRole("textbox");

    await user.clear(input);
    await user.type(input, "lots{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent(/type a number/);
    expect(input).toBeInvalid();
    expect(input).toHaveValue("lots");

    await user.clear(input);
    await user.type(input, "5000{Enter}");
    expect(commit.mock.calls).toEqual([[999]]);
    expect(screen.getByRole("status")).toHaveTextContent("999");
  });
});

describe("ToggleRow", () => {
  it("does not flip back and forth while Space is held", () => {
    render(<ToggleRow label="Auto" checked={false} onChange={commit} />);
    const row = screen.getByRole("switch", { name: "Auto" });
    fireEvent.keyDown(row, { key: " " });
    fireEvent.keyDown(row, { key: " ", repeat: true });
    fireEvent.keyDown(row, { key: " ", repeat: true });
    expect(commit).toHaveBeenCalledTimes(1);
  });
});

describe("SelectRow", () => {
  it("reads out the label with the value", () => {
    render(<Leader onChange={commit} />);
    expect(screen.getByRole("button", { name: "Leader Cloud" })).toBeInTheDocument();
  });

  it("Left and Right do not change the value", () => {
    render(<InputProvider><Leader onChange={commit} /></InputProvider>);
    screen.getByRole("button", { name: "Leader Cloud" }).focus();
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(commit).not.toHaveBeenCalled();
  });

  it("Esc closes only the list and puts the focus back on the row", async () => {
    window.addEventListener("game-back", back);
    render(<InputProvider><Leader onChange={commit} /></InputProvider>);
    const user = userEvent.setup();
    const row = screen.getByRole("button", { name: "Leader Cloud" });

    row.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("option", { name: "Cloud" })).toHaveFocus();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(row).toHaveFocus();
    expect(back).not.toHaveBeenCalled();
  });

  it("puts the focus back after a choice", async () => {
    render(<InputProvider><Leader onChange={commit} /></InputProvider>);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Leader Cloud" }));
    await user.click(screen.getByRole("option", { name: "Tifa" }));

    expect(commit.mock.calls).toEqual([[2]]);
    expect(screen.getByRole("button", { name: "Leader Tifa" })).toHaveFocus();
  });
});
