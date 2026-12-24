import type { RebirthSaveEditor } from "./RebirthSaveEditor";

const ROLL_BACK = Symbol("roll back");

/** Runs an edit, keeps its result and puts every byte back, so a page can show what the edit would do. */
export function dryRun<T>(editor: RebirthSaveEditor, edit: () => T): T {
  let outcome: { value: T } | undefined;
  try {
    editor.transaction(() => {
      outcome = { value: edit() };
      throw ROLL_BACK;
    });
  } catch (error) {
    if (error !== ROLL_BACK) throw error;
  }
  return outcome!.value;
}
