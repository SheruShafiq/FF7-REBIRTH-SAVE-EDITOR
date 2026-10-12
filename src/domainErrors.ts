/**
 * Maps the stable error messages exported by the domain layer to localized text.
 * Kept out of SaveProvider so the main bundle does not statically pull in the
 * (lazy-loaded) save editor module; only dialogs that already depend on it import this.
 */
import type { TFunction } from "i18next";

import { VALIDATION_CODE_KEYS } from "./providers/SaveProvider";
import { EQUIPPED_GEAR_DELETE_MESSAGE } from "./domain/rebirth/bulkInventory";
import { GILGAMESH_OUT_OF_RANGE_MESSAGE, GILGAMESH_UNKNOWN_PHASE_MESSAGE } from "./domain/rebirth/gilgameshPhases";
import { SAVE_VALIDATION_MESSAGES, SECTION_IMPORT_SIZE_MISMATCH_MESSAGE } from "./domain/rebirth/RebirthSaveEditor";

const MESSAGE_KEYS = new Map<string, string>([
  [EQUIPPED_GEAR_DELETE_MESSAGE, "inventoryTools.equippedGearDelete"],
  [GILGAMESH_OUT_OF_RANGE_MESSAGE, "experimentalProgress.gilgameshPhases.outOfRange"],
  [GILGAMESH_UNKNOWN_PHASE_MESSAGE, "experimentalProgress.gilgameshPhases.unknownPhase"],
  [SECTION_IMPORT_SIZE_MISMATCH_MESSAGE, "sectionImport.sizeMismatch"],
  ...(Object.keys(SAVE_VALIDATION_MESSAGES) as Array<keyof typeof SAVE_VALIDATION_MESSAGES>)
    .map((code): [string, string] => [SAVE_VALIDATION_MESSAGES[code], VALIDATION_CODE_KEYS[code]]),
]);

/** Localizes a known domain error message; unknown messages are returned unchanged. */
export function localizeDomainMessage(message: string, t: TFunction): string {
  const key = MESSAGE_KEYS.get(message);
  return key ? t(key) : message;
}

/** Localizes the message of a thrown value, falling back to its string form. */
export function localizeDomainError(error: unknown, t: TFunction): string {
  const message = error instanceof Error ? error.message : String(error);
  return localizeDomainMessage(message, t);
}
