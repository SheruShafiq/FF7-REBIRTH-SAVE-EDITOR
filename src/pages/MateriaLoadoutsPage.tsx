/**
 * Materia Loadouts — profile library with import/export/delete, build editor
 * with linked-slot materia orbs, portrait target selector, direct character
 * edit, and the conflict-review apply flow. Persistence lives in
 * useLoadoutProfiles; the editor widgets live in ./materiaLoadouts.
 */
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { downloadProfilesCsv, downloadProfilesJson, newProfileId } from "../adapters/materiaLoadoutStore";
import { Chip, DialogShell, GameButton, PillHeader, SelectRow, SubHeader } from "../components/ui";
import type {
  CharacterLoadoutRecipe,
  LoadoutApplyPlan,
  LoadoutConflictResolution,
  LoadoutMateriaContainer,
  MateriaLoadoutProfile,
} from "../core/model";
import { assetPath } from "../core/assets";
import { characterName, normalizeInclude } from "../domain/rebirth/materiaLoadouts";
import { useHints } from "../input/hints";
import { localizeCharacterName } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";
import { ApplyReviewDialog } from "./materiaLoadouts/ApplyReviewDialog";
import { summarizeGearConflicts } from "./materiaLoadouts/gearConflicts";
import { MateriaBar } from "./materiaLoadouts/MateriaBar";
import { RecipeEditor } from "./materiaLoadouts/RecipeEditor";
import {
  buildApplyPlan,
  buildCharacterDraft,
  CHARACTER_PORTRAITS,
  type CharacterDraft,
  defaultInclude,
  type MateriaOption,
  materiaOptions,
  normalizeSlots,
  resourceOptions,
  slotFromOption,
} from "./materiaLoadouts/shared";
import { useLoadoutProfiles } from "./materiaLoadouts/useLoadoutProfiles";

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function MateriaLoadoutsPage() {
  const { i18n, t } = useTranslation();
  const toast = useToast();
  const { editor, notifyChange, revision } = useSave();
  const library = useLoadoutProfiles();
  const { profiles, activeProfile } = library;
  const [sourceCharacterId, setSourceCharacterId] = useState(0);
  const [targets, setTargets] = useState<number[]>([0]);
  const [nameDraft, setNameDraft] = useState<{ id: string; value: string } | null>(null);
  const [applyPlan, setApplyPlan] = useState<LoadoutApplyPlan | null>(null);
  const [pendingImport, setPendingImport] = useState<MateriaLoadoutProfile[] | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MateriaLoadoutProfile | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, LoadoutConflictResolution>>({});
  const [pendingApplyProfile, setPendingApplyProfile] = useState<MateriaLoadoutProfile | null>(null);
  const [characterDraft, setCharacterDraft] = useState<CharacterDraft | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.back", "Back") },
  ]);

  // The name field edits a draft that belongs to one profile; everything else
  // (name, include flags) is derived from the active profile.
  const profileName = activeProfile
    ? (nameDraft?.id === activeProfile.id ? nameDraft.value : activeProfile.name)
    : t("materiaLoadouts.newMateriaLoadout");
  const include = activeProfile ? normalizeInclude(activeProfile.recipe.include) : defaultInclude;

  const resources = editor.getGameJson().resources || {};
  const characters = useMemo(() => resourceOptions(resources.partyCharacters).filter((option) => option.key !== 0x10), [resources.partyCharacters]);
  // `revision` is the global save revision: any edit anywhere refreshes the inventory.
  const materiaInventory = useMemo(() => {
    void revision;
    return editor.getMateriaInventory();
  }, [editor, revision]);
  const equipmentOptions = useMemo(() => ({
    accessories: resourceOptions(resources.accessories),
    armors: resourceOptions(resources.armors),
    materia: materiaOptions(materiaInventory),
    summons: resourceOptions(resources.summons),
    weapons: resourceOptions(resources.equippableWeaponNames),
  }), [materiaInventory, resources.accessories, resources.armors, resources.equippableWeaponNames, resources.summons]);

  function captureProfile(mode: "new" | "update"): void {
    const now = new Date().toISOString();
    let recipe: CharacterLoadoutRecipe;
    try {
      recipe = { ...editor.getCharacterLoadout(sourceCharacterId), include: normalizeInclude(include) };
    } catch (error) {
      toast.error(errorMessage(error, t("materiaLoadouts.captureFailed", { defaultValue: "Unable to read that character's loadout." })));
      return;
    }

    if (mode === "update" && activeProfile) {
      library.updateProfile(activeProfile.id, (profile) => (
        { ...profile, name: profileName || profile.name, recipe, updatedAt: now }
      ));
      setNameDraft(null);
      toast.success(t("materiaLoadouts.updated", { name: profileName || activeProfile.name }));
      playSfx("confirm");
      return;
    }

    const profile: MateriaLoadoutProfile = {
      createdAt: now,
      id: newProfileId(),
      name: profileName || `${localizeCharacterName(t, sourceCharacterId, characterName(sourceCharacterId))} ${t("materia.loadouts")}`,
      recipe,
      updatedAt: now,
    };

    library.addProfile(profile);
    setNameDraft(null);
    toast.success(t("materiaLoadouts.created", { name: profile.name }));
    playSfx("confirm");
  }

  function saveActiveProfileChanges(): void {
    if (!activeProfile) return;
    library.updateProfile(activeProfile.id, (profile) => (
      { ...profile, name: profileName || profile.name, updatedAt: new Date().toISOString() }
    ));
    setNameDraft(null);
    toast.success(t("materiaLoadouts.saved", { name: profileName || activeProfile.name }));
    playSfx("confirm");
  }

  function handleProfileSelect(profileId: string): void {
    playSfx("select");
    library.setActiveProfileId(profileId);
    setNameDraft(null);
  }

  function updateActiveProfile(recipePatch: (recipe: CharacterLoadoutRecipe) => CharacterLoadoutRecipe): void {
    if (!activeProfile) return;
    library.updateProfile(activeProfile.id, (profile) => (
      { ...profile, recipe: recipePatch(profile.recipe), updatedAt: new Date().toISOString() }
    ));
  }

  function openApplyReview(profile: MateriaLoadoutProfile, applyTargets: number[]): void {
    try {
      const { plan, resolutions: defaults } = buildApplyPlan(editor, profile, applyTargets);
      setPendingApplyProfile(profile);
      setApplyPlan(plan);
      setResolutions(defaults);
      playSfx("modal_open");
    } catch (error) {
      toast.error(errorMessage(error, t("materiaLoadouts.previewFailed", { defaultValue: "Unable to preview this loadout." })));
      playSfx("cancel");
    }
  }

  function handleApplyRequest(): void {
    if (!activeProfile || targets.length === 0) return;
    openApplyReview(activeProfile, targets);
  }

  function commitCharacterDraft(): void {
    if (!characterDraft) return;

    const { characterId, weaponMateria, armorMateria } = characterDraft;
    const now = new Date().toISOString();
    const directInclude = {
      ...defaultInclude,
      armorMateriaSlots: Array.from({ length: 8 }, () => true),
      summon: false,
      weaponMateriaSlots: Array.from({ length: 8 }, () => true),
    };

    const syntheticProfile: MateriaLoadoutProfile = {
      createdAt: now,
      id: `direct-edit-${characterId}`,
      name: t("materiaLoadouts.directEdit", { character: localizeCharacterName(t, characterId, characterName(characterId)) }),
      recipe: {
        armorMateria,
        characterId,
        include: normalizeInclude(directInclude),
        weaponMateria,
      },
      updatedAt: now,
    };

    openApplyReview(syntheticProfile, [characterId]);
  }

  function handleTargetChange(next: number[]): void {
    setTargets(next);
    if (next.length !== 1) {
      setCharacterDraft(null);
      return;
    }
    try {
      setCharacterDraft(buildCharacterDraft(editor, next[0]));
    } catch (error) {
      setCharacterDraft(null);
      toast.error(errorMessage(error, t("materiaLoadouts.captureFailed", { defaultValue: "Unable to read that character's loadout." })));
    }
  }

  function updateDraftSlot(container: LoadoutMateriaContainer, slot: number, option: MateriaOption): void {
    setCharacterDraft((current) => {
      if (!current) return null;
      const key = container === "weapon" ? "weaponMateria" : "armorMateria";
      const slots = [...current[key]];
      slots[slot] = slotFromOption(container, slot, option);
      return { ...current, [key]: slots };
    });
  }

  function applyResolvedPlan(): void {
    const profile = pendingApplyProfile;
    if (!profile || !applyPlan) return;

    try {
      const result = editor.applyLoadout(profile, applyPlan.targets, resolutions);
      if (applyPlan.targets.length === 1 && characterDraft?.characterId === applyPlan.targets[0]) {
        setCharacterDraft(buildCharacterDraft(editor, applyPlan.targets[0]));
      }
      setApplyPlan(null);
      setPendingApplyProfile(null);
      const counts = { applied: result.applied, created: result.created, skipped: result.skipped };
      if (result.gearConflicts?.length) {
        toast.info(t("materiaLoadouts.applySuccessGear", { ...counts, gear: summarizeGearConflicts(t, i18n.language, result.gearConflicts) }));
      } else {
        toast.success(t("materiaLoadouts.applySuccess", counts));
      }
      playSfx("confirm");
    } catch (error) {
      toast.error(errorMessage(error, t("materiaLoadouts.applyFailed", { defaultValue: "Unable to apply this loadout." })));
      playSfx("cancel");
    } finally {
      // Bytes may have changed even when the apply threw part-way through.
      notifyChange();
    }
  }

  async function handleImport(file: File): Promise<void> {
    const imported = await library.readImportFile(file);
    if (!imported) {
      playSfx("cancel");
      return;
    }
    setPendingImport(imported);
    playSfx("modal_open");
  }

  function confirmDeleteProfile(): void {
    if (!pendingDelete) return;

    const deleted = pendingDelete;
    library.deleteProfile(deleted.id);
    setNameDraft(null);
    setPendingDelete(null);
    toast.success(t("materiaLoadouts.deleted", { name: deleted.name }));
    playSfx("clear");
  }

  function confirmImport(): void {
    if (!pendingImport) return;
    const added = library.commitImport(pendingImport);
    setNameDraft(null);
    toast.success(t("materiaLoadouts.importSuccess", { count: added.length, plural: added.length === 1 ? "" : "s" }));
    setPendingImport(null);
    playSfx("file_load");
  }

  function createNewProfile(): void {
    const name = `${t("materiaLoadouts.newLoadout")} ${profiles.length + 1}`;
    const now = new Date().toISOString();
    library.addProfile({
      createdAt: now,
      id: newProfileId(),
      name,
      recipe: {
        armorMateria: normalizeSlots([], "armor"),
        characterId: sourceCharacterId,
        include: normalizeInclude(defaultInclude),
        weaponMateria: normalizeSlots([], "weapon"),
      },
      updatedAt: now,
    }, "end");
    setNameDraft(null);
    playSfx("confirm");
  }

  if (library.status !== "ready") {
    return (
      <div className="rb-page">
        <div className="rb-page__head">
          <PillHeader>{t("sections.materiaLoadouts", "Materia Loadouts")}</PillHeader>
        </div>
        <div className="rb-panel rb-panel--pad" role={library.status === "failed" ? "alert" : "status"}>
          {library.status === "loading" ? (
            <p className="rb-muted" style={{ margin: 0 }}>{t("materiaLoadouts.loading", { defaultValue: "Loading loadouts…" })}</p>
          ) : (
            <div style={{ display: "grid", gap: 10, justifyItems: "start" }}>
              <p style={{ margin: 0, color: "var(--rb-red)" }}>{library.loadError}</p>
              <p className="rb-muted" style={{ margin: 0, fontSize: 12.5 }}>
                {t("materiaLoadouts.loadFailedNote", {
                  defaultValue: "Your stored loadouts have not been changed, and nothing will be saved until they load successfully.",
                })}
              </p>
              <GameButton variant="primary" size="sm" onClick={library.retryLoad}>
                {t("materiaLoadouts.retryLoad", { defaultValue: "Retry" })}
              </GameButton>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rb-page">
      <input
        ref={importInputRef}
        hidden
        type="file"
        accept=".json,.csv,application/json,text/csv"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleImport(file);
          if (importInputRef.current) importInputRef.current.value = "";
        }}
      />

      <div className="rb-page__head">
        <PillHeader>{t("sections.materiaLoadouts", "Materia Loadouts")}</PillHeader>
        <Chip tone="green">✓ {t("materiaLoadouts.previewApply", "Preview apply")}</Chip>
        <div className="rb-page__head-actions">
          <GameButton size="sm" variant="ghost" description={t("materiaLoadouts.importProfiles")} onClick={() => importInputRef.current?.click()}>
            ⇪ {t("materiaLoadouts.importProfiles")}
          </GameButton>
          <GameButton size="sm" variant="ghost" disabled={!profiles.length} description={t("materiaLoadouts.exportJson")} onClick={() => downloadProfilesJson(profiles)}>
            ⇩ JSON
          </GameButton>
          <GameButton size="sm" variant="ghost" disabled={!profiles.length} description={t("materiaLoadouts.exportCsv")} onClick={() => downloadProfilesCsv(profiles)}>
            ⇩ CSV
          </GameButton>
        </div>
      </div>

      <div className="rb-split" style={{ gridTemplateColumns: "minmax(220px, 280px) minmax(0, 1fr)" }}>
        {/* Profile library */}
        <div className="rb-split__list">
          <SubHeader>{t("materiaLoadouts.library", "Loadout Library")}</SubHeader>
          {profiles.length === 0 ? (
            <p className="rb-muted" style={{ fontSize: 12.5, fontStyle: "italic" }}>{t("materiaLoadouts.noProfiles")}</p>
          ) : (
            <div className="rb-list">
              {profiles.map((profile) => (
                <div key={profile.id} style={{ display: "flex", gap: 4 }}>
                  <button
                    type="button"
                    className="rb-list-row"
                    data-nav=""
                    aria-selected={profile.id === activeProfile?.id}
                    style={{ flex: 1, gridTemplateColumns: "minmax(0,1fr) auto" }}
                    onClick={() => handleProfileSelect(profile.id)}
                  >
                    <span className="rb-list-row__name">{profile.name}</span>
                    <span className="rb-list-row__meta" style={{ fontSize: 10.5 }}>
                      {new Date(profile.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                  <GameButton
                    size="sm"
                    variant="ghost"
                    sfx="modal_open"
                    aria-label={t("materiaLoadouts.deleteProfile")}
                    description={t("materiaLoadouts.deleteProfile")}
                    onClick={() => setPendingDelete(profile)}
                  >
                    ✕
                  </GameButton>
                </div>
              ))}
            </div>
          )}
          <div style={{ marginTop: 10 }}>
            <GameButton size="sm" sfx={null} style={{ width: "100%" }} onClick={createNewProfile}>
              ＋ {t("materiaLoadouts.newLoadout")}
            </GameButton>
          </div>
        </div>

        {/* Build editor + apply */}
        <div style={{ minWidth: 0, display: "grid", gap: 16 }}>
          <div className="rb-panel rb-panel--pad">
            <SubHeader>{t("materiaLoadouts.buildEditor", "Build Editor")}</SubHeader>
            {!activeProfile ? (
              <p className="rb-muted" style={{ textAlign: "center", padding: 26 }}>{t("materiaLoadouts.selectProfilePrompt")}</p>
            ) : (
              <div style={{ display: "grid", gap: 14 }}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
                  <label style={{ flex: "1 1 220px", display: "grid", gap: 4 }}>
                    <span className="rb-faint" style={{ fontSize: 11 }}>{t("materiaLoadouts.profileName")}</span>
                    <input
                      className="rb-darkpopup__search-input"
                      data-nav=""
                      value={profileName}
                      onChange={(event) => setNameDraft({ id: activeProfile.id, value: event.target.value })}
                      style={{
                        padding: "8px 12px",
                        background: "rgba(8, 14, 28, 0.8)",
                        border: "1px solid var(--rb-border-soft)",
                        color: "var(--rb-text)",
                        fontFamily: "var(--rb-font)",
                        fontSize: 13,
                        outline: "none",
                      }}
                    />
                  </label>
                  <div style={{ flex: "1 1 220px" }}>
                    <SelectRow
                      label={t("materiaLoadouts.captureFrom")}
                      value={sourceCharacterId}
                      options={characters.map((character) => ({
                        value: character.key,
                        label: character.label,
                        icon: CHARACTER_PORTRAITS[character.key] ? assetPath(`game-assets/characters/portraits/${CHARACTER_PORTRAITS[character.key]}.png`) : undefined,
                      }))}
                      onChange={setSourceCharacterId}
                    />
                  </div>
                  <GameButton size="sm" sfx={null} description={t("materiaLoadouts.overwriteTooltip")} onClick={() => captureProfile("update")}>
                    {t("materiaLoadouts.capture")}
                  </GameButton>
                </div>

                <RecipeEditor
                  equipmentOptions={equipmentOptions}
                  profile={activeProfile}
                  onRecipeChange={updateActiveProfile}
                />

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <GameButton
                    variant="primary"
                    size="sm"
                    sfx={null}
                    onClick={saveActiveProfileChanges}
                  >
                    {t("materiaLoadouts.saveChanges")}
                  </GameButton>
                  <GameButton size="sm" sfx={null} onClick={() => captureProfile("new")}>
                    ＋ {t("materiaLoadouts.captureAsNew")}
                  </GameButton>
                </div>
              </div>
            )}
          </div>

          {activeProfile && (
            <div className="rb-panel rb-panel--pad">
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <SubHeader>{t("materiaLoadouts.applyPanel", "Apply Build")}</SubHeader>
                <span className="rb-faint" style={{ fontSize: 11.5, flex: 1, minWidth: 200 }}>{t("materiaLoadouts.subheader")}</span>
                <GameButton variant="primary" size="sm" sfx={null} disabled={targets.length === 0} onClick={handleApplyRequest}>
                  {t("materiaLoadouts.applyProfile")}
                </GameButton>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "12px 0" }}>
                <GameButton
                  size="sm"
                  sfx={null}
                  disabled={targets.length === characters.length}
                  onClick={() => {
                    playSfx("toggle_on");
                    handleTargetChange(characters.map((character) => character.key));
                  }}
                >
                  {t("common.all", "All")}
                </GameButton>
                <GameButton
                  size="sm"
                  sfx={null}
                  disabled={targets.length === 0}
                  onClick={() => {
                    playSfx("toggle_off");
                    handleTargetChange([]);
                  }}
                >
                  {t("common.clear", "Clear")}
                </GameButton>
                {characters.map((character) => {
                  const isSelected = targets.includes(character.key);
                  const portrait = CHARACTER_PORTRAITS[character.key];
                  return (
                    <button
                      key={character.key}
                      type="button"
                      className="rb-portrait-toggle"
                      data-nav=""
                      aria-pressed={isSelected}
                      aria-label={character.label}
                      onClick={() => {
                        const next = isSelected
                          ? targets.filter((target) => target !== character.key)
                          : [...targets, character.key];
                        playSfx(next.length > 0 ? "toggle_on" : "toggle_off");
                        handleTargetChange(next);
                      }}
                    >
                      <span className="rb-portrait-toggle__frame">
                        {portrait && <img src={assetPath(`game-assets/characters/portraits/${portrait}.png`)} alt={character.label} />}
                      </span>
                      <span className="rb-portrait-toggle__name">{character.label.split(" ")[0]}</span>
                    </button>
                  );
                })}
              </div>

              {characterDraft && (
                <div style={{ borderTop: "1px solid var(--rb-border-soft)", paddingTop: 12, display: "grid", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className="rb-faint" style={{ fontSize: 11, letterSpacing: "0.06em", flex: 1 }}>
                      {t("materiaLoadouts.currentBuild", { character: localizeCharacterName(t, characterDraft.characterId, characterName(characterDraft.characterId)) })}
                    </span>
                    <GameButton size="sm" sfx={null} onClick={commitCharacterDraft}>{t("materiaLoadouts.commitEdits")}</GameButton>
                  </div>
                  <div>
                    {equipmentOptions.weapons.find((o) => o.key === characterDraft.weapon)?.label && (
                      <span className="rb-faint" style={{ fontSize: 11, display: "block", marginBottom: 4 }}>
                        {equipmentOptions.weapons.find((o) => o.key === characterDraft.weapon)?.label}
                      </span>
                    )}
                    <MateriaBar
                      container="weapon"
                      label={t("materiaLoadouts.weapon")}
                      options={equipmentOptions.materia}
                      slotInfo={characterDraft.weaponInfo}
                      slots={characterDraft.weaponMateria}
                      onChange={(slot, option) => updateDraftSlot("weapon", slot, option)}
                    />
                  </div>
                  <div>
                    {equipmentOptions.armors.find((o) => o.key === characterDraft.armor)?.label && (
                      <span className="rb-faint" style={{ fontSize: 11, display: "block", marginBottom: 4 }}>
                        {equipmentOptions.armors.find((o) => o.key === characterDraft.armor)?.label}
                      </span>
                    )}
                    <MateriaBar
                      container="armor"
                      label={t("materiaLoadouts.armor")}
                      options={equipmentOptions.materia}
                      slotInfo={characterDraft.armorInfo}
                      slots={characterDraft.armorMateria}
                      onChange={(slot, option) => updateDraftSlot("armor", slot, option)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Apply review dialog */}
      <ApplyReviewDialog
        conflicts={applyPlan?.conflicts || []}
        gearConflicts={applyPlan?.gearConflicts || []}
        onApply={applyResolvedPlan}
        onClose={() => setApplyPlan(null)}
        open={!!applyPlan}
        resolutions={resolutions}
        setResolutions={setResolutions}
      />

      {/* Import preview */}
      <DialogShell
        open={!!pendingImport}
        title={t("materiaLoadouts.reviewImport")}
        onClose={() => setPendingImport(null)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => setPendingImport(null)}>{t("common.cancel")}</GameButton>
            <GameButton variant="primary" sfx={null} onClick={confirmImport}>{t("common.import")}</GameButton>
          </>
        )}
      >
        <p className="rb-muted" style={{ marginTop: 0 }}>
          {t("materiaLoadouts.importParsed", { count: pendingImport?.length ?? 0, plural: (pendingImport?.length ?? 0) === 1 ? "" : "s" })}
        </p>
        <div style={{ display: "grid", gap: 4 }}>
          {(pendingImport ?? []).slice(0, 8).map((profile) => (
            <span key={profile.id} style={{ fontSize: 13 }}>◇ {profile.name}</span>
          ))}
          {(pendingImport?.length ?? 0) > 8 && (
            <span className="rb-faint" style={{ fontSize: 12 }}>
              {t("materiaLoadouts.moreProfiles", { count: (pendingImport?.length ?? 0) - 8 })}
            </span>
          )}
        </div>
      </DialogShell>

      {/* Delete confirm */}
      <DialogShell
        open={!!pendingDelete}
        title={t("materiaLoadouts.deleteTitle")}
        onClose={() => setPendingDelete(null)}
        actions={(
          <>
            <GameButton sfx="cancel" onClick={() => setPendingDelete(null)}>{t("common.cancel")}</GameButton>
            <GameButton variant="danger" sfx={null} onClick={confirmDeleteProfile}>{t("common.delete")}</GameButton>
          </>
        )}
      >
        <p className="rb-muted" style={{ margin: 0 }}>{t("materiaLoadouts.deleteBody", { name: pendingDelete?.name ?? "" })}</p>
      </DialogShell>
    </div>
  );
}
