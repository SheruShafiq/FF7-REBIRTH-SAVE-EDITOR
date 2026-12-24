import { readFileSync } from "node:fs";
import path from "node:path";

import { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";

/** An editor with the test save open. */
export function openTestSave(): RebirthSaveEditor {
  const file = readFileSync(path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav"));
  const editor = new RebirthSaveEditor();
  editor.loadArrayBuffer("ff7rebirth001.sav", file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  return editor;
}
