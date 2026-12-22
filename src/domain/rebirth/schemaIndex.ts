/**
 * Builds a flat index of all schema items (bitflags entries and integer
 * variables) so that GlobalSearchPanel can search across the entire save.
 */

import { getCurrentGameJson } from "../../core/editorContext";
import type { FeatureSection } from "../../core/model";
import type { Item, ItemBitflag, ItemBitflags, ItemInt, ItemTabs } from "../../core/types";

function isNumericVariableItem(item: Item): item is ItemInt {
  return item.type === "variable" && item.dataType !== "boolean" && item.dataType !== "string";
}

export interface SchemaIndexEntry {
  sectionId: string;
  sectionLabel: string;
  /** Breadcrumb path from section down to the field, e.g. "Party > Cloud > Status". */
  path: string;
  /** Place in the schema, the `fieldKey` of the row that shows this field. */
  fieldKey: string;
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

/** Tabs such as the characters have no name of their own; it comes from a list of names. */
function tabName(parent: Item, index: number): string | undefined {
  const resource = parent.type === "tabs" ? (parent as ItemTabs).resource : undefined;
  const names = resource ? getCurrentGameJson().resources?.[resource] : undefined;
  return names && typeof names !== "string" && !Array.isArray(names) ? (names as Record<number, string>)[index] : undefined;
}

function* walkItems(
  items: Item[],
  sectionId: string,
  sectionLabel: string,
  breadcrumb: string[],
  trail = "",
  parent?: Item,
): Generator<SchemaIndexEntry> {
  for (const [position, item] of items.entries()) {
    const currentName = (item as unknown as { name?: string }).name ?? (parent && tabName(parent, position));
    const place = trail ? `${trail}.${position}` : String(position);

    if (item.type === "bitflags") {
      const bf = item as ItemBitflags;
      for (const flag of bf.flags) {
        if (flag.hidden) continue;
        yield {
          sectionId,
          sectionLabel,
          path: [...breadcrumb, currentName ?? ""].filter(Boolean).join(" › "),
          fieldKey: `${place}:${flag.offset}.${flag.bit}`,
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
        // Parts of a group (hours, minutes) share the row of the group.
        fieldKey: parent?.type === "group" ? trail : place,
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
        place,
        item,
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
