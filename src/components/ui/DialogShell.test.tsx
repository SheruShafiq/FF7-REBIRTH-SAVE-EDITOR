import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DialogShell } from "./DialogShell";

afterEach(() => cleanup());

function Harness({ open = true }: { open?: boolean }) {
  return (
    <DialogShell open={open} title="Things" onClose={() => undefined} actions={<button type="button" data-nav="">Last</button>}>
      <button type="button" data-nav="">First</button>
    </DialogShell>
  );
}

describe("DialogShell", () => {
  it("is labelled by its title and modal", () => {
    render(<Harness />);
    const dialog = screen.getByRole("dialog", { name: "Things" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  it("does not steal focus when the parent re-renders with a new onClose", () => {
    const { rerender } = render(<Harness />);
    const last = screen.getByRole("button", { name: "Last" });
    last.focus();
    rerender(<Harness />);
    expect(document.activeElement).toBe(last);
  });

  it("traps Tab inside the dialog and restores focus on close", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();

    const { rerender } = render(<Harness />);
    // The header close button is the first tab stop; initial focus lands on the body.
    const close = screen.getByRole("button", { name: "Close" });
    const body = screen.getByRole("button", { name: "First" });
    const last = screen.getByRole("button", { name: "Last" });
    expect(document.activeElement).toBe(body);

    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    rerender(<Harness open={false} />);
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
