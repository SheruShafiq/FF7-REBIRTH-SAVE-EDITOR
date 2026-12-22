/**
 * Builds a flat index of all schema items (bitflags entries and integer
 * variables) so that GlobalSearchPanel can search across the entire save.
 */

import type { FeatureSection } from "../../core/model";
import type { Item, ItemBitflag, ItemBitflags, ItemInt } from "../../core/types";

function isNumericVariableItem(item: Item): item is ItemInt {
  return item.type === "variable" && item.dataType !== "boolean" && item.dataType !== "string";
}

export interface SchemaIndexEntry {
  sectionId: string;
  sectionLabel: string;
  /** Breadcrumb path from section down to the field, e.g. "Party > Cloud > Status". */
  path: string;
  /** Display label of the specific field. */
  fieldLabel: string;
  /** Unique item id if available. */
  itemId?: string;
  /** Type tag for rendering in results. */
  kind: "bitflag" | "int";
  /** For bitflag entries: the parent ItemBitflags and specific flag. */
  bitflagsItem?: ItemBitflags;
  flag?: ItemBitflag;
  /** For integer fields: the ItemInt. */
  intItem?: ItemInt;
}

function* walkItems(
  items: Item[],
  sectionId: string,
  sectionLabel: string,
  breadcrumb: string[],
): Generator<SchemaIndexEntry> {
  for (const item of items) {
    // The pages hide these (children included), so a search hit would lead nowhere.
    if ("hidden" in item && item.hidden) continue;

    const currentName = (item as unknown as { name?: string }).name;

    if (item.type === "bitflags") {
      const bf = item as ItemBitflags;
      for (const flag of bf.flags) {
        if (flag.hidden) continue;
        yield {
          sectionId,
          sectionLabel,
          path: [...breadcrumb, currentName ?? ""].filter(Boolean).join(" › "),
          fieldLabel: flag.label ?? `bit@0x${flag.offset.toString(16)}:${flag.bit}`,
          itemId: (bf as unknown as { id?: string }).id,
          kind: "bitflag",
          bitflagsItem: bf,
          flag,
        };
      }
    } else if (isNumericVariableItem(item)) {
      const vi = item;
      const label = (vi as unknown as { name?: string }).name ?? `int@0x${vi.offset.toString(16)}`;
      const id = (vi as unknown as { id?: string }).id;
      yield {
        sectionId,
        sectionLabel,
        path: breadcrumb.filter(Boolean).join(" › "),
        fieldLabel: label,
        itemId: id,
        kind: "int",
        intItem: vi,
      };
    } else if ("items" in item) {
      yield* walkItems(
        (item as unknown as { items: Item[] }).items,
        sectionId,
        sectionLabel,
        currentName ? [...breadcrumb, currentName] : breadcrumb,
      );
    }
  }
}

export function buildSchemaIndex(sections: FeatureSection[]): SchemaIndexEntry[] {
  const index: SchemaIndexEntry[] = [];

  for (const section of sections) {
    if (section.kind !== "schema" || !section.items?.length) continue;
    for (const entry of walkItems(section.items, section.id, section.label, [])) {
      index.push(entry);
    }
  }

  return index;
}
