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

  it("treats Esc in an empty search field as Back, but only leaves a field that has text", () => {
    const onBack = vi.fn();
    window.addEventListener("game-back", onBack);
    const view = render(
      <DescriptionProvider>
        <InputProvider>
          <div data-nav-scope="">
            <input aria-label="search" data-nav="" defaultValue="" />
            <input aria-label="filled" data-nav="" defaultValue="cloud" />
          </div>
        </InputProvider>
      </DescriptionProvider>,
    );

    const filled = screen.getByRole("textbox", { name: "filled" });
    filled.focus();
    fireEvent.keyDown(filled, { key: "Escape" });
    expect(onBack).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(filled);

    const empty = screen.getByRole("textbox", { name: "search" });
    empty.focus();
    fireEvent.keyDown(empty, { key: "Escape" });
    expect(onBack).toHaveBeenCalledTimes(1);

    window.removeEventListener("game-back", onBack);
    view.unmount();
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

describe("controller", () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
  const pad = { axes: [0, 0, 0, 0], buttons, id: "Xbox 360 Controller (XInput STANDARD GAMEPAD)" };
  const frames = (count = 3) => new Promise<void>((resolve) => {
    const step = (left: number) => (left ? requestAnimationFrame(() => step(left - 1)) : resolve());
    step(count);
  });

  afterEach(() => {
    buttons.forEach((button) => { button.pressed = false; });
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, "getGamepads");
  });

  async function press(index: number): Promise<void> {
    buttons[index].pressed = true;
    await frames();
    buttons[index].pressed = false;
    await frames();
  }

  function mount(dialog = false) {
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
    const onSave = vi.fn();
    window.addEventListener("game-save", onSave);
    const view = render(<InputProvider><div {...(dialog ? { "data-nav-scope": "" } : {})}><button type="button" data-nav="">Other</button></div></InputProvider>);
    return { onSave, dispose: () => { window.removeEventListener("game-save", onSave); view.unmount(); } };
  }

  it("saves with the button the hint bar shows, but not through a dialog", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const page = mount();
    await press(3);
    expect(page.onSave).toHaveBeenCalledTimes(1);
    page.dispose();

    const dialog = mount(true);
    await press(3);
    expect(dialog.onSave).not.toHaveBeenCalled();
    dialog.dispose();
  });

  it("ignores buttons pressed for the game, until they are released", async () => {
    const hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    const page = mount();
    buttons[3].pressed = true;
    await frames();
    hasFocus.mockReturnValue(true);
    await frames();
    expect(page.onSave).not.toHaveBeenCalled();

    buttons[3].pressed = false;
    await frames();
    await press(3);
    expect(page.onSave).toHaveBeenCalledTimes(1);
    page.dispose();
  });
});
