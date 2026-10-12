import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NumberRow } from "../components/ui";
import { InputProvider } from "./InputProvider";
import { DescriptionProvider } from "./description";

afterEach(() => cleanup());

function renderRow(onBack: () => void, onTab: () => void) {
  window.addEventListener("game-back", onBack);
  window.addEventListener("game-tab-next", onTab);
  const view = render(
    <DescriptionProvider>
      <InputProvider>
        <div data-nav-scope="">
          <NumberRow label="Gil" value={5} onCommit={vi.fn()} />
          <button type="button" data-nav="">Other</button>
        </div>
      </InputProvider>
    </DescriptionProvider>,
  );
  return () => {
    window.removeEventListener("game-back", onBack);
    window.removeEventListener("game-tab-next", onTab);
    view.unmount();
  };
}

describe("InputProvider key handling", () => {
  it("does not emit game-back when Esc cancels a number field edit", () => {
    const onBack = vi.fn();
    const dispose = renderRow(onBack, vi.fn());
    const input = screen.getByRole("textbox");

    input.focus();
    fireEvent.keyDown(input, { key: "Escape" });

    expect(onBack).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(input);
    dispose();
  });

  it("does not emit game-back when the target is a text field that already blurred", () => {
    const onBack = vi.fn();
    const dispose = renderRow(onBack, vi.fn());
    const input = screen.getByRole("textbox");

    // activeElement is <body> by the time the window listener runs, but the event target was the input.
    fireEvent.keyDown(input, { key: "Escape" });

    expect(onBack).not.toHaveBeenCalled();
    dispose();
  });

  it("emits game-back for Esc outside text entry", () => {
    const onBack = vi.fn();
    const dispose = renderRow(onBack, vi.fn());
    const button = screen.getByRole("button", { name: "Other" });

    button.focus();
    fireEvent.keyDown(button, { key: "Escape" });

    expect(onBack).toHaveBeenCalledTimes(1);
    dispose();
  });

  it("leaves PageDown to text fields", () => {
    const onTab = vi.fn();
    const dispose = renderRow(vi.fn(), onTab);
    const input = screen.getByRole("textbox");

    input.focus();
    const notPrevented = fireEvent.keyDown(input, { key: "PageDown" });

    expect(onTab).not.toHaveBeenCalled();
    expect(notPrevented).toBe(true);
    dispose();
  });

  it("ignores modifier combinations such as Alt+ArrowLeft", () => {
    const dispose = renderRow(vi.fn(), vi.fn());
    const button = screen.getByRole("button", { name: "Other" });
    button.focus();

    expect(fireEvent.keyDown(button, { key: "ArrowLeft", altKey: true })).toBe(true);
    expect(fireEvent.keyDown(button, { key: "PageDown", ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(button, { key: "Escape", metaKey: true })).toBe(true);
    dispose();
  });
});
