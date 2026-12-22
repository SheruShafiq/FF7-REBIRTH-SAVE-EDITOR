/** Localized descriptions of weapon/armor/accessory/summon assignments that a loadout apply will skip. */
import type { TFunction } from "i18next";

import type { LoadoutGearConflict } from "../../core/model";
import { characterName } from "../../domain/rebirth/materiaLoadouts";
import { localizeCharacterName } from "../../i18nUtils";

const REASON_KEYS: Record<LoadoutGearConflict["reason"], string> = {
  "empty-armor": "emptyArmor",
  "empty-weapon": "emptyWeapon",
  "in-use": "inUse",
  missing: "missing",
  "needs-recapture": "needsRecapture",
  "out-of-stock": "outOfStock",
  "wrong-character": "wrongCharacter",
  "wrong-kind": "wrongKind",
};

function parts(t: TFunction, conflict: LoadoutGearConflict) {
  return {
    character: localizeCharacterName(t, conflict.characterId, characterName(conflict.characterId)),
    field: t(`materiaLoadouts.${conflict.field}`),
  };
}

/** "Skipped: Cloud's Weapon (0x1a) — not in this save" */
export function formatGearConflict(t: TFunction, conflict: LoadoutGearConflict): string {
  const owner = conflict.currentOwner === undefined
    ? ""
    : localizeCharacterName(t, conflict.currentOwner, characterName(conflict.currentOwner));
  return t("materiaLoadouts.gearConflict.line", {
    ...parts(t, conflict),
    item: conflict.itemName
      ?? (conflict.instanceId === 0xffffffff ? t("common.empty") : `0x${conflict.instanceId.toString(16)}`),
    reason: t(`materiaLoadouts.gearConflict.reason.${REASON_KEYS[conflict.reason]}`, { owner }),
  });
}

/** "Cloud's Weapon, Tifa's Armor" for the post-apply toast. */
export function summarizeGearConflicts(t: TFunction, language: string, conflicts: readonly LoadoutGearConflict[]): string {
  const labels = conflicts.map((conflict) => t("materiaLoadouts.gearConflict.short", parts(t, conflict)));
  return new Intl.ListFormat(language, { style: "long", type: "conjunction" }).format(labels);
}
