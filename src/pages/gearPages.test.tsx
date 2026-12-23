import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSyncExternalStore, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../i18n";
import { BulkInventoryDialog } from "../components/BulkInventoryDialog";
import { SaveDiffDialog } from "../components/SaveDiffDialog";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { openTestSave } from "../test/realEditor";
import OperationsPage from "./OperationsPage";
import PartyPage from "./PartyPage";
import WeaponsPage from "./WeaponsPage";

const toast = { achievement: vi.fn(), error: vi.fn(), info: vi.fn(), success: vi.fn() };
const listeners = new Set<() => void>();
const store: { editor: RebirthSaveEditor; revision: number; snapshotBytes: ArrayBuffer | null } = { editor: undefined!, revision: 0, snapshotBytes: null };

function changed(): void {
  store.revision += 1;
  listeners.forEach((listener) => listener());
}

vi.mock("../providers/SaveProvider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../providers/SaveProvider")>()),
  useSave: () => {
    const revision = useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => store.revision);
    return {
      createBackup: vi.fn(),
      editor: store.editor,
      notifyChange: changed,
      revision,
      setSnapshotBytes: (bytes: ArrayBuffer) => { store.snapshotBytes = bytes; changed(); },
      snapshotBytes: store.snapshotBytes,
    };
  },
}));
vi.mock("../providers/toastContext", () => ({ useToast: () => toast }));
// jsdom has no layout, so the real virtualizer renders no rows.
vi.mock("../components/ui/VirtualList", () => ({
  VirtualList: ({ items, renderItem }: { items: unknown[]; renderItem: (item: unknown, index: number) => ReactNode }) => (
    <div>{items.map((item, index) => <div key={index}>{renderItem(item, index)}</div>)}</div>
  ),
}));

const bytesOf = (editor: RebirthSaveEditor) => Buffer.from(editor.export({ markClean: false }));
const party = () => store.editor.getPartyFormation().active.slice(0, 3);

beforeEach(() => {
  store.editor = openTestSave();
  store.snapshotBytes = null;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Weapons page", () => {
  it("does not delete a carried weapon and says who carries it", async () => {
    const user = userEvent.setup();
    const before = bytesOf(store.editor);
    render(<MemoryRouter><WeaponsPage /></MemoryRouter>);

    await user.click(screen.getByRole("button", { name: "Delete Buster Sword, row 1" }));

    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Zack"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(bytesOf(store.editor).equals(before)).toBe(true);
  });

  it("asks before it deletes a spare weapon", async () => {
    const user = userEvent.setup();
    const { slot } = store.editor.addInventoryEntry({ index: store.editor.getWeaponSlotIndex(0), kind: "weapon", quantity: 1 });
    render(<MemoryRouter><WeaponsPage /></MemoryRouter>);

    await user.click(screen.getByRole("button", { name: `Delete Buster Sword, row ${slot! + 1}` }));
    expect(store.editor.getWeaponSlotIndex(slot!)).not.toBe(0xffffffff);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));

    expect(store.editor.getWeaponSlotIndex(slot!)).toBe(0xffffffff);
  });

  it("offers a carried weapon only weapons of the same character", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><WeaponsPage /></MemoryRouter>);

    await user.click(screen.getByRole("button", { name: /^Row 1: Buster Sword, equipped by/ }));

    expect(screen.queryByRole("option", { name: "Leather Gloves" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
  });
});

describe("Active Party page", () => {
  it("says who moves to the reserve when a party mod put more than three in the party", async () => {
    const view = store.editor.getSaveFile().dataView;
    // Everyone from Cloud to Yuffie fights, in slots 0 to 5.
    for (let character = 0; character < 6; character += 1) {
      view.setUint8(0x10e21c + character, 1);
      view.setUint8(0x122ef8 + character, character);
    }
    render(<PartyPage />);

    const notice = screen.getByText(/This save has 6 party members/);
    expect(notice.textContent).toMatch(/Aerith.*Red XIII.*Yuffie.*will move to the reserve/);

    await userEvent.click(screen.getByRole("button", { name: /Story-safe/ }));
    await userEvent.click(screen.getByRole("button", { name: /Solo leader/ }));
    expect(screen.queryByText(/party members, probably/)).toBeNull();
  });

  it("swaps two members only when one is chosen, and says so", async () => {
    const user = userEvent.setup();
    store.editor.applyPartyFormation([0, 1, 2]);
    render(<PartyPage />);

    await user.click(screen.getByRole("button", { name: /^Slot 2/ }));
    await user.click(screen.getByRole("option", { name: "Tifa" }));

    expect(party()).toEqual([0, 2, 1]);
    expect(toast.info).toHaveBeenCalledWith("Tifa and Barret changed places.");
  });

  it("moves the third member up when the second slot is emptied", async () => {
    const user = userEvent.setup();
    store.editor.applyPartyFormation([0, 1, 2]);
    render(<PartyPage />);

    await user.click(screen.getByRole("button", { name: /^Slot 2/ }));
    await user.click(screen.getByRole("option", { name: "Empty" }));

    expect(party().slice(0, 2)).toEqual([0, 2]);
  });
});

describe("Bulk Add", () => {
  it("shows what it would add before it writes, and keeps the category in the result", async () => {
    const user = userEvent.setup();
    const before = bytesOf(store.editor);
    render(<BulkInventoryDialog open category="weapons" onClose={() => undefined} />);

    const added = Number(/Adds (\d+)/.exec(screen.getByRole("status").textContent!)![1]);
    expect(added).toBeGreaterThan(0);
    expect(bytesOf(store.editor).equals(before)).toBe(true);
    expect(store.editor.getSaveFile().dirty).toBe(false);

    await user.click(screen.getByRole("button", { name: "Add All" }));
    expect(await screen.findByText(new RegExp(`Weapons: ${added} added`))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add All" })).toBeDisabled();
  }, 20_000);
});

describe("Save Diff", () => {
  it("explains a wrong file and keeps working", async () => {
    render(<SaveDiffDialog open onClose={() => undefined} />);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;

    await userEvent.setup().upload(input, new File(["notes"], "notes.sav"));

    expect(await screen.findByRole("alert")).toHaveTextContent(/smaller than/);
    expect(store.snapshotBytes).toBeNull();
  });

  it("compares with a save under any file name", async () => {
    render(<SaveDiffDialog open onClose={() => undefined} />);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;

    await userEvent.setup().upload(input, new File([store.editor.snapshot()], "my old save.sav"));

    await waitFor(() => expect(store.snapshotBytes).not.toBeNull());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("Operations page", () => {
  it.each(["Piano: All Pieces Top Rank (★)", "All Challenges: Headline Flags"])("lists the changes of %s without writing them", async (name) => {
    const user = userEvent.setup();
    const before = bytesOf(store.editor);
    render(<MemoryRouter><OperationsPage /></MemoryRouter>);

    await user.click(screen.getByRole("button", { name: `Apply: ${name}` }));

    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelectorAll(".pb-change").length + Number(/already in the target state/.test(dialog.textContent!))).toBeGreaterThan(0);
    expect(bytesOf(store.editor).equals(before)).toBe(true);
  }, 20_000);
});
