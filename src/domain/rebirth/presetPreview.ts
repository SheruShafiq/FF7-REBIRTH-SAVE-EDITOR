import type { ItemInt } from "../../core/types";
import { dryRun } from "./dryRun";
import type { Preset, PresetPreview } from "./presets";
import type { RebirthSaveEditor } from "./RebirthSaveEditor";
import { buildSchemaIndex, type SchemaIndexEntry } from "./schemaIndex";

function readRaw(view: DataView, { dataType, offset }: ItemInt): number | undefined {
  if (offset < 0 || offset + 4 > view.byteLength) return undefined;
  switch (dataType) {
    case "uint8": return view.getUint8(offset);
    case "int8": return view.getInt8(offset);
    case "uint16": return view.getUint16(offset, true);
    case "int16": return view.getInt16(offset, true);
    case "uint32": return view.getUint32(offset, true);
    case "int32": return view.getInt32(offset, true);
    case "float32": return view.getFloat32(offset, true);
    default: return undefined;
  }
}

/** The value as the pages show it; some fields, such as a rank, are worked out from another number. */
function readShown(editor: RebirthSaveEditor, { bitflagsItem, flag, intItem }: SchemaIndexEntry): boolean | number {
  if (intItem) return editor.readInt(intItem);
  return editor.readBitflags(bitflagsItem!).some((candidate) => candidate.offset === flag!.offset && candidate.bit === flag!.bit && candidate.checked);
}

/** What a preset would change. Presets without a list of their own are tried on the open save and rolled back. */
export function previewPreset(editor: RebirthSaveEditor, preset: Preset): PresetPreview {
  if (preset.preview) return preset.preview(editor);

  const touched = dryRun(editor, () => {
    const beforeBytes = editor.snapshot();
    preset.apply(editor);
    const before = new DataView(beforeBytes);
    const after = editor.getSaveFile().dataView;

    // Also fields the pages hide: the list has to be complete.
    const found = buildSchemaIndex(editor.getFeatureSections(), () => false)
      .filter(({ flag, intItem }) => (flag
        ? ((before.getUint8(flag.offset) ^ after.getUint8(flag.offset)) >> flag.bit) & 1
        : intItem && readRaw(before, intItem) !== readRaw(after, intItem)))
      .map((entry) => ({ entry, after: readShown(editor, entry) }));
    // Never say "no changes" about bytes without a field; such a preset needs its own preview.
    if (!found.length && new Uint8Array(beforeBytes).some((byte, offset) => byte !== after.getUint8(offset))) {
      throw new Error("This preset changes data the editor has no name for.");
    }
    return found;
  });
  // The save is back to what it was, so this reads the old values.
  const changes = touched
    .map(({ entry, after }) => ({ after, before: readShown(editor, entry), label: [entry.path, entry.fieldLabel].filter(Boolean).join(" › ") }))
    .filter((change) => change.before !== change.after);
  return { alreadyApplied: 0, changes };
}
