import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Item, ItemSection } from "../../core/types";
import type { RebirthSaveEditor } from "../../domain/rebirth/RebirthSaveEditor";
import { SchemaEditor } from "./SchemaEditor";

afterEach(() => cleanup());

describe("SchemaEditor", () => {
  it("applies prepared hidden state to section items before rendering", () => {
    const items: Item[] = [
      {
        id: "abilities-0-0",
        name: "Cloud abilities",
        type: "section",
        items: [{ type: "message", message: "Cloud-only ability block" }],
      },
      {
        id: "abilities-1-0",
        name: "Barret abilities",
        type: "section",
        items: [{ type: "message", message: "Barret ability block" }],
      },
    ];
    const editor = {
      prepareItem(item: Item): Item {
        if ("id" in item && item.id === "abilities-1-0") {
          return { ...(item as ItemSection), hidden: true };
        }

        return item;
      },
    } as unknown as RebirthSaveEditor;

    render(
      <SchemaEditor
        editor={editor}
        items={items}
        onChange={vi.fn()}
        query=""
        showHidden={false}
      />,
    );

    expect(screen.getByText("Cloud-only ability block")).toBeInTheDocument();
    expect(screen.queryByText("Barret ability block")).not.toBeInTheDocument();
  });
});
