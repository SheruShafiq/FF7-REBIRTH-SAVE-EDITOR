import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../i18n";
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { createMemoryStorage } from "../test/memoryStorage";
import { openTestSave } from "../test/realEditor";
import MateriaLoadoutsPage from "./MateriaLoadoutsPage";

const toast = { achievement: vi.fn(), error: vi.fn(), info: vi.fn(), success: vi.fn() };
const store: { editor: RebirthSaveEditor; sections: unknown[] } = { editor: undefined!, sections: [] };

vi.mock("../providers/SaveProvider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../providers/SaveProvider")>()),
  useSave: () => ({ editor: store.editor, notifyChange: vi.fn(), revision: 0, sections: store.sections }),
}));
vi.mock("../providers/toastContext", () => ({ useToast: () => toast }));

beforeEach(() => {
  vi.stubGlobal("localStorage", createMemoryStorage());
  store.editor = openTestSave();
  store.sections = [];
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

async function openCloud(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  const create = await screen.findAllByRole("button", { name: /new loadout/i });
  await user.click(create[0]);
  // Cloud is preselected as the target; choosing him again shows his current build.
  const cloud = await screen.findByRole("button", { name: /^Cloud/, pressed: true });
  await user.click(cloud);
  await user.click(cloud);
  return screen.getByText(/current build/i).closest(".rb-panel")!;
}

const filled = (panel: HTMLElement) => Array.from(panel.querySelectorAll<HTMLElement>(".rb-orb:not(:disabled)")).find((orb) => /Lv/.test(orb.getAttribute("aria-label") ?? ""))!;

describe("Materia Loadouts: current build", () => {
  it("keeps a filled slot when its picker is opened and confirmed without a choice", async () => {
    const user = userEvent.setup();
    render(<MateriaLoadoutsPage />);
    const orb = filled(await openCloud(user));
    const label = orb.getAttribute("aria-label");

    await user.click(orb);
    await user.keyboard("{Enter}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(orb).toHaveAttribute("aria-label", label);
    expect(orb).toHaveFocus();
  }, 20_000);

  it("keeps edits that were not applied when the page is left and opened again", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<MateriaLoadoutsPage />);
    const orb = filled(await openCloud(user));
    const label = orb.getAttribute("aria-label")!;

    await user.click(orb);
    await user.click(screen.getByRole("option", { name: "Empty" }));
    expect(screen.getByText("Not applied yet")).toBeInTheDocument();

    unmount();
    expect(toast.info).toHaveBeenCalledWith(expect.stringContaining("Cloud"));

    render(<MateriaLoadoutsPage />);
    await waitFor(() => expect(screen.getByText("Not applied yet")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: label })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByText("Not applied yet")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
  }, 20_000);
});
