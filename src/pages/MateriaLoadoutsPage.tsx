/**
 * Materia Loadouts — profile library with import/export/delete, build editor
 * with linked-slot materia orbs, portrait target selector, direct character
 * edit, and the conflict-review apply flow. Persistence lives in
 * useLoadoutProfiles; the editor widgets live in ./materiaLoadouts.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { downloadProfilesCsv, downloadProfilesJson, newProfileId } from "../adapters/materiaLoadoutStore";
import { track } from "../analytics";
import { Badge, DialogShell, EmptyState, GameButton, IconButton, Icons, ListRow, PageHeader, Panel, SectionTitle, SelectRow } from "../components/ui";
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
import { dropDraft, keepDraft, keptDraft, keptDrafts, sameMateria } from "./materiaLoadouts/characterDrafts";
import { summarizeGearConflicts } from "./materiaLoadouts/gearConflicts";
import { EquipmentRepairNotice } from "./materiaLoadouts/EquipmentRepairNotice";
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
import "./pages-c.css";

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function MateriaLoadoutsPage() {
  const { i18n, t } = useTranslation();
  const toast = useToast();
  const { editor, notifyChange, revision, sections } = useSave();
  const library = useLoadoutProfiles();
  const { profiles, activeProfile } = library;
  const [sourceCharacterId, setSourceCharacterId] = useState(0);
  const [targets, setTargets] = useState<number[]>(() => [keptDrafts(sections)[0]?.characterId ?? 0]);
  const [nameDraft, setNameDraft] = useState<{ id: string; value: string } | null>(null);
  const [applyPlan, setApplyPlan] = useState<LoadoutApplyPlan | null>(null);
  const [pendingImport, setPendingImport] = useState<MateriaLoadoutProfile[] | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MateriaLoadoutProfile | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, LoadoutConflictResolution>>({});
  const [pendingApplyProfile, setPendingApplyProfile] = useState<MateriaLoadoutProfile | null>(null);
  const [characterDraft, setCharacterDraft] = useState<CharacterDraft | null>(() => keptDrafts(sections)[0] ?? null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.overview", "Overview") },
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
  const equipmentOptions = useMemo(() => {
    const items = editor.getEquipmentTypeIndexes("item");

    return {
      accessories: resourceOptions(resources.accessories, items),
      armors: resourceOptions(resources.armors, items),
      materia: materiaOptions(materiaInventory),
      summons: resourceOptions(resources.summons, new Map(materiaInventory.map((entry) => [entry.id, entry.index]))),
      weapons: resourceOptions(resources.equippableWeaponNames, editor.getEquipmentTypeIndexes("weapon")),
    };
  }, [editor, materiaInventory, resources.accessories, resources.armors, resources.equippableWeaponNames, resources.summons]);

  const draftIsUnapplied = Boolean(characterDraft && keptDraft(sections, characterDraft.characterId));

  // Leaving is fine, the edits stay here; but the player should know they are not in the save.
  useEffect(() => () => {
    const names = keptDrafts(sections).map((draft) => localizeCharacterName(t, draft.characterId, characterName(draft.characterId)));
    if (names.length) toast.info(t("materiaLoadouts.draftKept", { characters: names.join(", ") }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the page closes
  }, []);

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
      track("feature_used", { feature: "loadout_capture" });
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
    track("feature_used", { feature: "loadout_capture" });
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

  function saveProfileName(): void {
    const name = nameDraft?.value.trim();
    setNameDraft(null);
    if (!nameDraft || !name || name === activeProfile?.name) return;
    library.updateProfile(nameDraft.id, (profile) => ({ ...profile, name, updatedAt: new Date().toISOString() }));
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
      accessory: false,
      armor: false,
      armorMateriaSlots: Array.from({ length: 8 }, () => true),
      summon: false,
      weapon: false,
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
      setCharacterDraft(keptDraft(sections, next[0]) ?? buildCharacterDraft(editor, next[0]));
    } catch (error) {
      setCharacterDraft(null);
      toast.error(errorMessage(error, t("materiaLoadouts.captureFailed", { defaultValue: "Unable to read that character's loadout." })));
    }
  }

  function updateDraftSlot(container: LoadoutMateriaContainer, slot: number, option: MateriaOption): void {
    if (!characterDraft) return;
    const key = container === "weapon" ? "weaponMateria" : "armorMateria";
    const slots = [...characterDraft[key]];
    slots[slot] = slotFromOption(container, slot, option);
    const draft = { ...characterDraft, [key]: slots };
    if (sameMateria(draft, buildCharacterDraft(editor, draft.characterId))) dropDraft(sections, draft.characterId);
    else keepDraft(sections, draft);
    setCharacterDraft(draft);
  }

  function discardCharacterDraft(): void {
    if (!characterDraft) return;
    dropDraft(sections, characterDraft.characterId);
    setCharacterDraft(buildCharacterDraft(editor, characterDraft.characterId));
    playSfx("cancel");
  }

  function applyResolvedPlan(): void {
    const profile = pendingApplyProfile;
    if (!profile || !applyPlan) return;

    try {
      const result = editor.applyLoadout(profile, applyPlan.targets, resolutions);
      if (applyPlan.targets.length === 1 && characterDraft?.characterId === applyPlan.targets[0]) {
        dropDraft(sections, applyPlan.targets[0]);
        setCharacterDraft(buildCharacterDraft(editor, applyPlan.targets[0]));
      }
      setApplyPlan(null);
      setPendingApplyProfile(null);
      track("feature_used", { feature: "loadout_apply" });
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
    track("feature_used", { feature: "loadout_import" });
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

  // Tried on a copy again after every choice, so the list always shows what Apply will do.
  const applyOutcome = useMemo(() => {
    if (!applyPlan || !pendingApplyProfile) return null;
    return editor.previewApplyLoadout(pendingApplyProfile, applyPlan.targets, resolutions);
  }, [applyPlan, editor, pendingApplyProfile, resolutions]);

  const pageTitle = t("sections.materiaLoadouts", "Materia Loadouts");

  if (library.status !== "ready") {
    return (
      <div className="rb-page">
        <PageHeader title={pageTitle} />
        <Panel>
          {library.status === "loading" ? (
            <p className="rb-note" role="status">{t("materiaLoadouts.loading", { defaultValue: "Loading loadouts…" })}</p>
          ) : (
            <div className="rb-stack rb-stack--sm" role="alert">
              <div className="rb-callout-box rb-callout-box--danger">
                <Icons.AlertTriangle size={16} aria-hidden />
                <span>{library.loadError}</span>
              </div>
              <p className="rb-note">
                {t("materiaLoadouts.loadFailedNote", {
                  defaultValue: "Your stored loadouts have not been changed, and nothing will be saved until they load successfully.",
                })}
              </p>
              <div className="rb-cluster">
                <GameButton variant="primary" size="sm" icon={Icons.RotateCcw} onClick={library.retryLoad}>
                  {t("materiaLoadouts.retryLoad", { defaultValue: "Retry" })}
                </GameButton>
              </div>
            </div>
          )}
        </Panel>
      </div>
    );
  }

  const selectedCharacterCount = targets.length;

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

      <PageHeader
        title={pageTitle}
        badges={<Badge tone="warning" icon={Icons.Eye}>{t("materiaLoadouts.previewApply", "Preview apply")}</Badge>}
        description={t("materiaLoadouts.pageDescription", {
          defaultValue: "Save materia builds as loadouts, edit them, and re-apply them to any character. Every apply is previewed for conflicts first.",
        })}
        meta={t("materiaLoadouts.savedCount", { defaultValue: "{{count}} saved loadouts", count: profiles.length })}
        actions={(
          <>
            <GameButton icon={Icons.Upload} description={t("materiaLoadouts.importProfiles")} onClick={() => importInputRef.current?.click()}>
              {t("materiaLoadouts.importProfiles")}
            </GameButton>
            <GameButton icon={Icons.Download} disabled={!profiles.length} description={t("materiaLoadouts.exportJson")} onClick={() => { downloadProfilesJson(profiles); track("feature_used", { feature: "loadout_export_json" }); }}>
              {t("materiaLoadouts.exportJsonShort", { defaultValue: "Export JSON" })}
            </GameButton>
            <GameButton icon={Icons.FileDown} disabled={!profiles.length} description={t("materiaLoadouts.exportCsv")} onClick={() => { downloadProfilesCsv(profiles); track("feature_used", { feature: "loadout_export_csv" }); }}>
              {t("materiaLoadouts.exportCsvShort", { defaultValue: "Export CSV" })}
            </GameButton>
          </>
        )}
      />

      <EquipmentRepairNotice />

      <div className="rb-split pc-split">
        {/* Profile library */}
        <Panel
          title={t("materiaLoadouts.libraryShort", { defaultValue: "Library" })}
          aside={profiles.length > 0 ? profiles.length : undefined}
        >
          {profiles.length === 0 ? (
            <p className="rb-note">{t("materiaLoadouts.noProfiles")}</p>
          ) : (
            <div className="rb-list">
              {profiles.map((profile) => (
                <div key={profile.id} className="pc-profile">
                  <ListRow
                    name={profile.name}
                    meta={new Date(profile.updatedAt).toLocaleDateString()}
                    selected={profile.id === activeProfile?.id}
                    onClick={() => handleProfileSelect(profile.id)}
                  />
                  <IconButton
                    icon={Icons.Trash2}
                    label={t("materiaLoadouts.deleteNamed", { name: profile.name })}
                    sfx="modal_open"
                    onClick={() => setPendingDelete(profile)}
                  />
                </div>
              ))}
            </div>
          )}
          <GameButton className="pc-block-btn" icon={Icons.Plus} sfx={null} onClick={createNewProfile}>
            {t("materiaLoadouts.newLoadout")}
          </GameButton>
        </Panel>

        {/* Build editor + apply */}
        <div className="rb-stack">
          <Panel title={t("materiaLoadouts.buildEditor", "Build Editor")} aside={activeProfile ? profileName : undefined}>
            {!activeProfile ? (
              <EmptyState
                icon={Icons.Gem}
                title={t("materiaLoadouts.emptyTitle", { defaultValue: "No loadouts yet" })}
                action={(
                  <GameButton variant="primary" icon={Icons.Plus} sfx={null} onClick={createNewProfile}>
                    {t("materiaLoadouts.newLoadout")}
                  </GameButton>
                )}
              >
                {t("materiaLoadouts.emptyBody", {
                  defaultValue: "A loadout is a saved materia build. Create one, then capture a character's current materia into it, or import profiles from a file.",
                })}
              </EmptyState>
            ) : (
              <>
                <div className="pc-form-row">
                  <label className="rb-field pc-field">
                    <span className="rb-field__label">{t("materiaLoadouts.profileName")}</span>
                    <input
                      className="rb-input"
                      data-nav=""
                      value={profileName}
                      onChange={(event) => setNameDraft({ id: activeProfile.id, value: event.target.value })}
                      onBlur={saveProfileName}
                    />
                  </label>
                  <div className="rb-field pc-field pc-field--wide">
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
                  <GameButton icon={Icons.Download} sfx={null} description={t("materiaLoadouts.overwriteTooltip")} onClick={() => captureProfile("update")}>
                    {t("materiaLoadouts.capture")}
                  </GameButton>
                </div>

                <RecipeEditor
                  equipmentOptions={equipmentOptions}
                  profile={activeProfile}
                  onRecipeChange={updateActiveProfile}
                />

                <div className="rb-cluster">
                  <GameButton variant="primary" icon={Icons.Save} sfx={null} onClick={saveActiveProfileChanges}>
                    {t("materiaLoadouts.saveChanges")}
                  </GameButton>
                  <GameButton icon={Icons.Plus} sfx={null} onClick={() => captureProfile("new")}>
                    {t("materiaLoadouts.captureAsNew")}
                  </GameButton>
                </div>
              </>
            )}
          </Panel>

          {activeProfile && (
            <Panel
              title={t("materiaLoadouts.applyPanel", "Apply Build")}
              actions={(
                <GameButton variant="primary" size="sm" icon={Icons.Check} sfx={null} disabled={targets.length === 0} onClick={handleApplyRequest}>
                  {t("materiaLoadouts.applyProfile")}
                </GameButton>
              )}
            >
              <p className="rb-note">{t("materiaLoadouts.subheader")}</p>

              <SectionTitle aside={t("materiaLoadouts.targetsSelected", { defaultValue: "{{count}} selected", count: selectedCharacterCount })}>
                {t("materiaLoadouts.targets", { defaultValue: "Apply to" })}
              </SectionTitle>
              <div className="pc-targets">
                <div className="pc-targets__tools">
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
                </div>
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
                <>
                  <SectionTitle
                    aside={(
                      <span className="rb-cluster">
                        {draftIsUnapplied && <Badge tone="warning">{t("materiaLoadouts.notApplied")}</Badge>}
                        {draftIsUnapplied && <GameButton size="sm" variant="ghost" sfx={null} onClick={discardCharacterDraft}>{t("materiaLoadouts.discardEdits")}</GameButton>}
                        <GameButton size="sm" variant={draftIsUnapplied ? "primary" : "default"} sfx={null} onClick={commitCharacterDraft}>{t("materiaLoadouts.commitEdits")}</GameButton>
                      </span>
                    )}
                  >
                    {t("materiaLoadouts.currentBuild", { character: localizeCharacterName(t, characterDraft.characterId, characterName(characterDraft.characterId)) })}
                  </SectionTitle>
                  <div className="pc-bars">
                    <div>
                      {equipmentOptions.weapons.find((o) => o.key === characterDraft.weapon)?.label && (
                        <span className="pc-gear">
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
                        <span className="pc-gear">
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
                </>
              )}
            </Panel>
          )}
        </div>
      </div>

      {/* Apply review dialog */}
      <ApplyReviewDialog
        changes={applyOutcome?.changes ?? []}
        conflicts={applyPlan?.conflicts.filter((conflict) => conflict.severity === "blocking") ?? []}
        gearConflicts={applyPlan?.gearConflicts ?? []}
        warnings={applyOutcome?.warnings ?? []}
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
            <GameButton variant="primary" icon={Icons.Upload} sfx={null} onClick={confirmImport}>{t("common.import")}</GameButton>
          </>
        )}
      >
        <div className="rb-stack">
          <p className="rb-note">
            {t("materiaLoadouts.importParsed", { count: pendingImport?.length ?? 0, plural: (pendingImport?.length ?? 0) === 1 ? "" : "s" })}
          </p>
          <div className="rb-stack rb-stack--sm">
            {(pendingImport ?? []).slice(0, 8).map((profile) => (
              <span key={profile.id} className="pc-import-item">
                <Icons.Gem size={14} aria-hidden />
                {profile.name}
              </span>
            ))}
            {(pendingImport?.length ?? 0) > 8 && (
              <span className="rb-note">
                {t("materiaLoadouts.moreProfiles", { count: (pendingImport?.length ?? 0) - 8 })}
              </span>
            )}
          </div>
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
            <GameButton variant="danger" icon={Icons.Trash2} sfx={null} onClick={confirmDeleteProfile}>{t("common.delete")}</GameButton>
          </>
        )}
      >
        <p className="rb-note">{t("materiaLoadouts.deleteBody", { name: pendingDelete?.name ?? "" })}</p>
      </DialogShell>
    </div>
  );
}
