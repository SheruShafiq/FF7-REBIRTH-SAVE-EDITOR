import type { CharacterDraft } from "./shared";

/**
 * Edits to a character's current build that were not applied yet. They are kept
 * per open save, so leaving the page or picking another character loses nothing.
 */
const drafts = new WeakMap<object, Map<number, CharacterDraft>>();

export function keptDraft(openSave: object, characterId: number): CharacterDraft | undefined {
  return drafts.get(openSave)?.get(characterId);
}

export function keptDrafts(openSave: object): CharacterDraft[] {
  return [...(drafts.get(openSave)?.values() ?? [])];
}

export function keepDraft(openSave: object, draft: CharacterDraft): void {
  if (!drafts.has(openSave)) drafts.set(openSave, new Map());
  drafts.get(openSave)!.set(draft.characterId, draft);
}

export function dropDraft(openSave: object, characterId: number): void {
  drafts.get(openSave)?.delete(characterId);
}

export function sameMateria(a: CharacterDraft, b: CharacterDraft): boolean {
  const ids = (draft: CharacterDraft) => [...draft.weaponMateria, ...draft.armorMateria].map((slot) => slot.materiaId).join();
  return ids(a) === ids(b);
}
