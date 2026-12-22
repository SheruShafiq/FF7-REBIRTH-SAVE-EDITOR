import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../i18n";
import { EquippedGearDeleteError } from "../domain/rebirth/bulkInventory";
import { InventoryManagerDialog } from "./InventoryManagerDialog";

const toast = { achievement: vi.fn(), error: vi.fn(), info: vi.fn(), success: vi.fn() };
const notifyChange = vi.fn();
const deleteInventoryEntry = vi.fn();
const editor = {
  addInventoryEntry: vi.fn(),
  deleteInventoryEntry,
  getInventorySnapshot: () => ({ items: [], materia: [], weapons: [{ index: 0, slot: 0 }] }),
};

vi.mock("../providers/SaveProvider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../providers/SaveProvider")>()),
  useSave: () => ({ editor, notifyChange, revision: 0 }),
}));
// jsdom has no layout, so the real virtualizer renders no rows.
vi.mock("./ui/VirtualList", () => ({
  VirtualList: ({ items, renderItem }: { items: unknown[]; renderItem: (item: unknown, index: number) => ReactNode }) => (
    <div>{items.map((item, index) => <div key={index}>{renderItem(item, index)}</div>)}</div>
  ),
}));
vi.mock("../providers/toastContext", () => ({ useToast: () => toast }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function deleteFirstWeapon(): Promise<void> {
  const user = userEvent.setup();
  render(<InventoryManagerDialog defaultKind="weapon" open onClose={() => undefined} />);
  await user.click((await screen.findAllByRole("button", { name: /^Delete .+, slot 1$/ }))[0]);
  const buttons = await screen.findAllByRole("button", { name: "Delete" });
  await user.click(buttons[buttons.length - 1]);
}

describe("InventoryManagerDialog delete", () => {
  it("names the characters when the gear is equipped and leaves the save untouched", async () => {
    deleteInventoryEntry.mockImplementation(() => {
      throw new EquippedGearDeleteError("weapon", 0, [0, 2]);
    });

    await deleteFirstWeapon();

    expect(toast.error).toHaveBeenCalledTimes(1);
    const message = toast.error.mock.calls[0][0] as string;
    expect(message).toContain("Cloud");
    expect(message).toContain("Tifa");
    expect(message).toMatch(/equipped/i);
    expect(toast.success).not.toHaveBeenCalled();
    expect(notifyChange).not.toHaveBeenCalled();
  });

  it("localizes other domain errors and refreshes the view", async () => {
    deleteInventoryEntry.mockImplementation(() => {
      throw new Error("boom");
    });

    await deleteFirstWeapon();

    expect(toast.error).toHaveBeenCalledWith("boom");
    expect(notifyChange).toHaveBeenCalledTimes(1);
  });
});
