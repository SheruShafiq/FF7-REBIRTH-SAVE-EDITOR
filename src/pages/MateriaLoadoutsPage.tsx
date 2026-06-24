/**
 * Materia Loadouts — full port of the proven panel: profile library with
 * import/export/delete, build editor with linked-slot materia orbs, portrait
 * target selector, direct character edit, and the conflict-review apply flow.
 * All transient messages now go through notistack.
 */
import type { TFunction } from "i18next";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  downloadProfilesCsv,
  downloadProfilesJson,
  loadMateriaLoadoutProfiles,
  parseProfilesImport,
  saveMateriaLoadoutProfiles,
} from "../adapters/materiaLoadoutStore";
import { Chip, DialogShell, GameButton, PillHeader, SelectRow, SubHeader, ToggleRow } from "../components/ui";
import type {
  CharacterLoadoutRecipe,
  LoadoutApplyConflict,
  LoadoutApplyPlan,
  LoadoutConflictResolution,
  LoadoutFieldSelection,
  LoadoutMateriaContainer,
  MateriaInventoryRecord,
  MateriaLoadoutProfile,
  MateriaSlotRecipe,
} from "../core/model";
import type { Resource } from "../core/types";
import type { EquipmentMateriaSlotInfo } from "../domain/rebirth/equipmentMateriaSlots";
import { assetPath } from "../core/assets";
import { getMateriaVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";
import { characterName, materiaName, normalizeInclude } from "../domain/rebirth/materiaLoadouts";
import { useHints } from "../input/hints";
import { localizeCharacterName, localizeContainer } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";

const EMPTY = 0xffffffff;
const SLOT_COUNT = 8;

interface Option {
  key: number;
  label: string;
}

interface MateriaOption extends Option {
  ap?: number;
  equippedBy?: number;
  index?: number;
  level?: number;
}

interface CharacterDraft {
  armor?: number;
  armorInfo: EquipmentMateriaSlotInfo | undefined;
  armorMateria: MateriaSlotRecipe[];
  characterId: number;
  weapon?: number;
  weaponInfo: EquipmentMateriaSlotInfo | undefined;
  weaponMateria: MateriaSlotRecipe[];
}

const defaultInclude: LoadoutFieldSelection = {
  accessory: false,
  armor: false,
  armorMateria: true,
  armorMateriaSlots: Array.from({ length: SLOT_COUNT }, () => true),
  summon: true,
  weapon: false,
  weaponMateria: true,
  weaponMateriaSlots: Array.from({ length: SLOT_COUNT }, () => true),
};

const CHARACTER_PORTRAITS: Record<number, string> = {
  0: "cloud",
  1: "barret",
  2: "tifa",
  3: "aerith",
  4: "red-xiii",
  5: "yuffie",
  6: "cait-sith",
  7: "zack",
  8: "sephiroth",
};

export default function MateriaLoadoutsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { editor, notifyChange } = useSave();
  const [profiles, setProfiles] = useState<MateriaLoadoutProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>("");
  const [sourceCharacterId, setSourceCharacterId] = useState(0);
  const [targets, setTargets] = useState<number[]>([0]);
  const [include, setInclude] = useState<LoadoutFieldSelection>(defaultInclude);
  const [profileName, setProfileName] = useState(() => t("materiaLoadouts.newMateriaLoadout"));
  const [loaded, setLoaded] = useState(false);
  const [applyPlan, setApplyPlan] = useState<LoadoutApplyPlan | null>(null);
  const [pendingImport, setPendingImport] = useState<MateriaLoadoutProfile[] | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MateriaLoadoutProfile | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, LoadoutConflictResolution>>({});
  const [inventoryRevision, setInventoryRevision] = useState(0);
  const [pendingApplyProfile, setPendingApplyProfile] = useState<MateriaLoadoutProfile | null>(null);
  const [characterDraft, setCharacterDraft] = useState<CharacterDraft | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.back", "Back") },
  ]);

  const resources = editor.getGameJson().resources || {};
  const characters = useMemo(() => resourceOptions(resources.partyCharacters).filter((option) => option.key !== 0x10), [resources.partyCharacters]);
  const materiaInventory = useMemo(() => {
    void inventoryRevision;
    return editor.getMateriaInventory();
  }, [editor, inventoryRevision]);
  const equipmentOptions = useMemo(() => ({
    accessories: resourceOptions(resources.accessories),
    armors: resourceOptions(resources.armors),
    materia: materiaOptions(materiaInventory),
    summons: resourceOptions(resources.summons),
    weapons: resourceOptions(resources.equippableWeaponNames),
  }), [materiaInventory, resources.accessories, resources.armors, resources.equippableWeaponNames, resources.summons]);
  const activeProfile = profiles.find((profile) => profile.id === activeProfileId) || profiles[0] || null;

  useEffect(() => {
    let alive = true;
    loadMateriaLoadoutProfiles()
      .then((stored) => {
        if (!alive) return;
        setProfiles(stored);
        setActiveProfileId(stored[0]?.id || "");
        setLoaded(true);
      })
      .catch((error) => {
        toast.error(localizeLoadoutStoreError(error, t, "materiaLoadouts.loadError"));
        setLoaded(true);
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  useEffect(() => {
    if (!loaded) return;
    void saveMateriaLoadoutProfiles(profiles).catch((error) => {
      toast.error(localizeLoadoutStoreError(error, t, "materiaLoadouts.saveError"));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, profiles, t]);

  function captureProfile(mode: "new" | "update"): void {
    const now = new Date().toISOString();
    const recipe = { ...editor.getCharacterLoadout(sourceCharacterId), include: normalizeInclude(include) };

    if (mode === "update" && activeProfile) {
      setProfiles((current) => current.map((profile) => (
        profile.id === activeProfile.id
          ? { ...profile, name: profileName || profile.name, recipe, updatedAt: now }
          : profile
      )));
      toast.success(t("materiaLoadouts.updated", { name: profileName || activeProfile.name }));
      playSfx("confirm");
      return;
    }

    const profile: MateriaLoadoutProfile = {
      createdAt: now,
      id: crypto.randomUUID(),
      name: profileName || `${localizeCharacterName(t, sourceCharacterId, characterName(sourceCharacterId))} ${t("materia.loadouts")}`,
      recipe,
      updatedAt: now,
    };

    setProfiles((current) => [profile, ...current]);
    setActiveProfileId(profile.id);
    setProfileName(profile.name);
    toast.success(t("materiaLoadouts.created", { name: profile.name }));
    playSfx("confirm");
  }

  function handleProfileSelect(profileId: string): void {
    const profile = profiles.find((entry) => entry.id === profileId);
    playSfx("select");
    setActiveProfileId(profileId);
    if (profile) {
      setProfileName(profile.name);
      setInclude(normalizeInclude(profile.recipe.include));
    }
  }

  function updateActiveProfile(recipePatch: (recipe: CharacterLoadoutRecipe) => CharacterLoadoutRecipe): void {
    if (!activeProfile) return;
    setProfiles((current) => current.map((profile) => (
      profile.id === activeProfile.id
        ? { ...profile, recipe: recipePatch(profile.recipe), updatedAt: new Date().toISOString() }
        : profile
    )));
  }

  function handleApplyRequest(): void {
    if (!activeProfile || targets.length === 0) return;

    const plan = editor.previewApplyLoadout(activeProfile, targets);
    const defaults = Object.fromEntries(
      plan.conflicts
        .filter((conflict) => conflict.severity === "blocking")
        .map((conflict) => [conflict.id, "best-match" as LoadoutConflictResolution]),
    );

    setPendingApplyProfile(activeProfile);
    setApplyPlan(plan);
    setResolutions(defaults);
    playSfx("modal_open");
  }

  function commitCharacterDraft(): void {
    if (!characterDraft) return;

    const { characterId, weaponMateria, armorMateria } = characterDraft;
    const now = new Date().toISOString();
    const directInclude: LoadoutFieldSelection = {
      accessory: false,
      armor: false,
      armorMateria: true,
      armorMateriaSlots: Array.from({ length: SLOT_COUNT }, () => true),
      summon: false,
      weapon: false,
      weaponMateria: true,
      weaponMateriaSlots: Array.from({ length: SLOT_COUNT }, () => true),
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

    const plan = editor.previewApplyLoadout(syntheticProfile, [characterId]);
    const defaults = Object.fromEntries(
      plan.conflicts
        .filter((conflict) => conflict.severity === "blocking")
        .map((conflict) => [conflict.id, "best-match" as LoadoutConflictResolution]),
    );

    setPendingApplyProfile(syntheticProfile);
    setApplyPlan(plan);
    setResolutions(defaults);
    playSfx("modal_open");
  }

  function handleTargetChange(next: number[]): void {
    setTargets(next);
    if (next.length === 1) {
      const loadout = editor.getCharacterLoadout(next[0]);
      setCharacterDraft({
        armor: loadout.armor,
        armorInfo: editor.getCharacterEquipmentSlotInfo(next[0], "armor"),
        armorMateria: normalizeSlots(loadout.armorMateria, "armor"),
        characterId: next[0],
        weapon: loadout.weapon,
        weaponInfo: editor.getCharacterEquipmentSlotInfo(next[0], "weapon"),
        weaponMateria: normalizeSlots(loadout.weaponMateria, "weapon"),
      });
    } else {
      setCharacterDraft(null);
    }
  }

  function applyResolvedPlan(): void {
    const profile = pendingApplyProfile;
    if (!profile || !applyPlan) return;

    const result = editor.applyLoadout(profile, applyPlan.targets, resolutions);

    notifyChange();
    setInventoryRevision((current) => current + 1);

    if (applyPlan.targets.length === 1 && characterDraft?.characterId === applyPlan.targets[0]) {
      const updatedLoadout = editor.getCharacterLoadout(applyPlan.targets[0]);
      setCharacterDraft({
        armor: updatedLoadout.armor,
        armorInfo: editor.getCharacterEquipmentSlotInfo(applyPlan.targets[0], "armor"),
        armorMateria: normalizeSlots(updatedLoadout.armorMateria, "armor"),
        characterId: applyPlan.targets[0],
        weapon: updatedLoadout.weapon,
        weaponInfo: editor.getCharacterEquipmentSlotInfo(applyPlan.targets[0], "weapon"),
        weaponMateria: normalizeSlots(updatedLoadout.weaponMateria, "weapon"),
      });
    }

    setApplyPlan(null);
    setPendingApplyProfile(null);
    toast.success(t("materiaLoadouts.applySuccess", { applied: result.applied, created: result.created, skipped: result.skipped }));
    playSfx("confirm");
  }

  async function handleImport(file: File): Promise<void> {
    try {
      const imported = parseProfilesImport(await file.text(), t("materiaLoadouts.importedLoadout"));
      if (!imported.length) {
        toast.info(t("materiaLoadouts.noProfilesImported"));
        playSfx("cancel");
        return;
      }
      setPendingImport(imported);
      playSfx("modal_open");
    } catch (error) {
      toast.error(localizeLoadoutStoreError(error, t, "materiaLoadouts.unableToImport"));
      playSfx("cancel");
    }
  }

  function confirmDeleteProfile(): void {
    if (!pendingDelete) return;

    const deleted = pendingDelete;
    const next = profiles.filter((profile) => profile.id !== deleted.id);
    setProfiles(next);

    if (deleted.id === activeProfile?.id) {
      const fallback = next[0] || null;
      setActiveProfileId(fallback?.id || "");
      if (fallback) {
        setProfileName(fallback.name);
        setInclude(normalizeInclude(fallback.recipe.include));
      } else {
        setProfileName(t("materiaLoadouts.newMateriaLoadout"));
        setInclude(normalizeInclude(defaultInclude));
      }
    }

    setPendingDelete(null);
    toast.success(t("materiaLoadouts.deleted", { name: deleted.name }));
    playSfx("clear");
  }

  function confirmImport(): void {
    if (!pendingImport) return;
    setProfiles((current) => [...pendingImport, ...current]);
    setActiveProfileId(pendingImport[0]?.id || activeProfileId);
    toast.success(t("materiaLoadouts.importSuccess", { count: pendingImport.length, plural: pendingImport.length === 1 ? "" : "s" }));
    setPendingImport(null);
    playSfx("file_load");
  }

  function createNewProfile(): void {
    const name = `${t("materiaLoadouts.newLoadout")} ${profiles.length + 1}`;
    const now = new Date().toISOString();
    const newProfile: MateriaLoadoutProfile = {
      createdAt: now,
      id: crypto.randomUUID(),
      name,
      recipe: {
        armorMateria: normalizeSlots([], "armor"),
        characterId: sourceCharacterId,
        include: normalizeInclude(defaultInclude),
        weaponMateria: normalizeSlots([], "weapon"),
      },
      updatedAt: now,
    };
    setProfiles((current) => [...current, newProfile]);
    setActiveProfileId(newProfile.id);
    setProfileName(name);
    playSfx("confirm");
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
                      onChange={(event) => setProfileName(event.target.value)}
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
                    onClick={() => {
                      setProfiles((current) =>
                        current.map((p) =>
                          p.id === activeProfile.id
                            ? { ...p, name: profileName || p.name, updatedAt: new Date().toISOString() }
                            : p,
                        ),
                      );
                      toast.success(t("materiaLoadouts.saved", { name: profileName || activeProfile.name }));
                      playSfx("confirm");
                    }}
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
                      onChange={(slot, option) => updateDraftSlot(setCharacterDraft, "weapon", slot, option)}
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
                      onChange={(slot, option) => updateDraftSlot(setCharacterDraft, "armor", slot, option)}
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

function updateDraftSlot(
  setDraft: React.Dispatch<React.SetStateAction<CharacterDraft | null>>,
  container: LoadoutMateriaContainer,
  slot: number,
  option: MateriaOption,
): void {
  setDraft((current) => {
    if (!current) return null;
    const key = container === "weapon" ? "weaponMateria" : "armorMateria";
    const slots = [...current[key]];
    slots[slot] = {
      ap: option.ap,
      container,
      level: option.level,
      materiaId: option.key,
      materiaIndex: option.index,
      name: option.label,
      slot,
    };
    return { ...current, [key]: slots };
  });
}

/* --- Recipe editor ----------------------------------------------------------------- */
function RecipeEditor({ equipmentOptions, onRecipeChange, profile }: {
  equipmentOptions: {
    accessories: Option[];
    armors: Option[];
    materia: MateriaOption[];
    summons: Option[];
    weapons: Option[];
  };
  onRecipeChange: (patcher: (recipe: CharacterLoadoutRecipe) => CharacterLoadoutRecipe) => void;
  profile: MateriaLoadoutProfile;
}) {
  const { t } = useTranslation();
  const recipe = normalizeRecipe(profile.recipe);

  function setIncludeFlag(key: keyof LoadoutFieldSelection, value: boolean): void {
    onRecipeChange((current) => ({ ...current, include: normalizeInclude({ ...normalizeInclude(current.include), [key]: value }) }));
  }

  function setEquipment(field: "accessory" | "summon", value: number): void {
    onRecipeChange((current) => ({ ...current, [field]: value }));
  }

  function setMateria(container: LoadoutMateriaContainer, slot: number, option: MateriaOption): void {
    onRecipeChange((current) => {
      const key = container === "weapon" ? "weaponMateria" : "armorMateria";
      const slots = normalizeSlots(current[key], container);
      slots[slot] = {
        ap: option.ap,
        container,
        level: option.level,
        materiaId: option.key,
        materiaIndex: option.index,
        name: option.label,
        slot,
      };
      return { ...current, [key]: slots };
    });
  }

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="rb-rows" style={{ maxWidth: 460 }}>
        <ToggleRow
          label={t("materiaLoadouts.weaponMateria")}
          checked={Boolean(recipe.include.weaponMateria)}
          onChange={(checked) => setIncludeFlag("weaponMateria", checked)}
        />
        <ToggleRow
          label={t("materiaLoadouts.armorMateria")}
          checked={Boolean(recipe.include.armorMateria)}
          onChange={(checked) => setIncludeFlag("armorMateria", checked)}
        />
      </div>

      <MateriaBar
        container="weapon"
        disabled={!recipe.include.weaponMateria}
        label={t("materiaLoadouts.weapon")}
        options={equipmentOptions.materia}
        slots={recipe.weaponMateria}
        onChange={(slot, option) => setMateria("weapon", slot, option)}
      />
      <MateriaBar
        container="armor"
        disabled={!recipe.include.armorMateria}
        label={t("materiaLoadouts.armor")}
        options={equipmentOptions.materia}
        slots={recipe.armorMateria}
        onChange={(slot, option) => setMateria("armor", slot, option)}
      />

      <div style={{ display: "grid", gap: 6, gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))" }}>
        <SelectRow
          label={t("materiaLoadouts.accessory")}
          value={recipe.accessory ?? EMPTY}
          options={equipmentOptions.accessories.map((option) => ({ value: option.key, label: option.label }))}
          onChange={(value) => setEquipment("accessory", value)}
        />
        <SelectRow
          label={t("materiaLoadouts.summon")}
          value={recipe.summon ?? EMPTY}
          options={equipmentOptions.summons.map((option) => ({ value: option.key, label: option.label }))}
          onChange={(value) => setEquipment("summon", value)}
        />
      </div>
    </div>
  );
}

/* --- Materia bar (orbs + linked pairs + dark picker) --------------------------------- */
function MateriaBar({ container, disabled, label, options, slotInfo, slots, onChange }: {
  container: LoadoutMateriaContainer;
  disabled?: boolean;
  label: string;
  options: MateriaOption[];
  slotInfo?: EquipmentMateriaSlotInfo;
  slots: MateriaSlotRecipe[];
  onChange: (slot: number, option: MateriaOption) => void;
}) {
  const { t } = useTranslation();
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const anchorRefs = useRef<(HTMLElement | null)[]>(Array.from({ length: SLOT_COUNT }, () => null));
  const popupRef = useRef<HTMLDivElement>(null);
  const emptyOption = options[0];

  const normalizedSlots = useMemo(() => normalizeSlots(slots, container), [slots, container]);

  const slotGroups = useMemo(() => {
    if (!slotInfo) {
      return Array.from({ length: SLOT_COUNT }, (_, i) => ({ kind: "single" as const, slot: i }));
    }
    const groups: Array<{ kind: "pair"; slotA: number; slotB: number } | { kind: "single"; slot: number }> = [];
    let idx = 0;
    for (const g of slotInfo.groupPattern) {
      if (g === "L") { groups.push({ kind: "pair", slotA: idx, slotB: idx + 1 }); idx += 2; }
      else { groups.push({ kind: "single", slot: idx }); idx += 1; }
    }
    return groups;
  }, [slotInfo]);

  const filteredOptions = useMemo(
    () => (query ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase())) : options),
    [options, query],
  );

  useEffect(() => {
    if (pickerSlot === null) return;
    const popup = popupRef.current;
    if (!popup) return;

    const anchor = anchorRefs.current[pickerSlot];
    const rect = anchor?.getBoundingClientRect();
    if (rect) {
      popup.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - popup.offsetWidth - 12))}px`;
      const top = rect.bottom + 6;
      popup.style.top = top + popup.offsetHeight > window.innerHeight - 8
        ? `${Math.max(8, rect.top - popup.offsetHeight - 6)}px`
        : `${top}px`;
    }
    popup.querySelector<HTMLInputElement>("input")?.focus();

    const onBack = (event: Event) => { event.preventDefault(); event.stopPropagation(); closePicker(); };
    popup.addEventListener("game-back", onBack);
    return () => popup.removeEventListener("game-back", onBack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickerSlot]);

  function openPicker(slotIndex: number): void {
    setQuery("");
    setPickerSlot(slotIndex);
    playSfx("select");
  }

  function closePicker(): void {
    const prev = pickerSlot;
    setPickerSlot(null);
    if (prev !== null) requestAnimationFrame(() => anchorRefs.current[prev]?.focus());
  }

  function selectOption(option: MateriaOption): void {
    if (pickerSlot === null) return;
    onChange(pickerSlot, option);
    playSfx(option.key === EMPTY ? "clear" : "confirm");
    closePicker();
  }

  function orbVisual(slotIndex: number) {
    const slot = normalizedSlots[slotIndex];
    if (slot.materiaId === EMPTY) return undefined;
    const selected = options.find((o) => o.key === slot.materiaId);
    const materiaIndex = selected?.index ?? slot.materiaIndex;

    return materiaIndex != null && materiaIndex !== EMPTY ? getMateriaVisualByIndex(materiaIndex) : undefined;
  }

  function renderOrb(slotIndex: number, pairPartner?: number) {
    const slot = normalizedSlots[slotIndex];
    const isSlotEmpty = slot.materiaId === EMPTY;
    const selected = isSlotEmpty ? null : (options.find((o) => o.key === slot.materiaId) ?? null);
    const selectedLabel = selected?.label ?? slot.name ?? materiaName(slot.materiaIndex);
    const visual = orbVisual(slotIndex);
    const partnerVisual = pairPartner !== undefined ? orbVisual(pairPartner) : undefined;
    const isLinkedSupportActive = pairPartner !== undefined && visual && partnerVisual
      && ((visual.tone === "blue" && partnerVisual.tone === "green") || (visual.tone === "green" && partnerVisual.tone === "blue"));

    return (
      <button
        key={slotIndex}
        type="button"
        ref={(el) => { anchorRefs.current[slotIndex] = el; }}
        className="rb-orb"
        data-nav=""
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={pickerSlot === slotIndex}
        aria-label={isSlotEmpty
          ? t("materiaLoadouts.slotEmptyAria", { slot: slotIndex + 1 })
          : t("materiaLoadouts.slotAria", { label: selectedLabel, slot: slotIndex + 1 })}
        title={isSlotEmpty
          ? t("materiaLoadouts.slotEmptyTooltip", { slot: slotIndex + 1 })
          : t("materiaLoadouts.slotTooltip", { label: selectedLabel, slot: slotIndex + 1 })}
        style={{
          "--rb-orb-accent": visual ? `${visual.accent}bb` : undefined,
          "--rb-orb-accent-strong": visual?.accent,
          "--rb-orb-glow": isLinkedSupportActive
            ? `0 0 0 2px #6eb8ff88, 0 0 14px #6eb8ff55${visual ? `, 0 0 9px ${visual.accent}44` : ""}`
            : visual ? `0 0 9px ${visual.accent}44` : undefined,
        } as React.CSSProperties}
        onClick={() => openPicker(slotIndex)}
        onKeyDown={(event) => {
          if (event.key === "Delete" || event.key === "Backspace") {
            event.preventDefault();
            onChange(slotIndex, emptyOption);
            playSfx("clear");
          }
        }}
      >
        {visual?.src ? (
          <span className="rb-orb__img-wrap"><img src={visual.src} alt="" /></span>
        ) : (
          <span className="rb-orb__empty" />
        )}
      </button>
    );
  }

  function renderLink(slotA: number, slotB: number) {
    const visualA = orbVisual(slotA);
    const visualB = orbVisual(slotB);
    const bothFilled = normalizedSlots[slotA].materiaId !== EMPTY && normalizedSlots[slotB].materiaId !== EMPTY;
    const isActive = bothFilled
      && ((visualA?.tone === "blue" && visualB?.tone === "green") || (visualA?.tone === "green" && visualB?.tone === "blue"));
    return <span className={`rb-orb-link${isActive ? " rb-orb-link--active" : bothFilled ? " rb-orb-link--filled" : ""}`} />;
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "56px minmax(0, 1fr)", alignItems: "center", gap: "4px 8px" }}>
      <span className="rb-faint" style={{ fontSize: 10.5, letterSpacing: "0.08em", textTransform: "uppercase", opacity: disabled ? 0.4 : 1 }}>
        {label}
      </span>
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, minWidth: 0 }}>
        {slotGroups.map((group, gi) => (
          <span key={gi} style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
            {group.kind === "pair" ? (
              <>
                {renderOrb(group.slotA, group.slotB)}
                {renderLink(group.slotA, group.slotB)}
                {renderOrb(group.slotB, group.slotA)}
              </>
            ) : (
              renderOrb(group.slot)
            )}
          </span>
        ))}
        {slotInfo && Array.from({ length: SLOT_COUNT - slotInfo.totalSlots }, (_, i) => (
          <span key={`inactive-${i}`} className="rb-orb rb-orb--inactive" aria-hidden />
        ))}
      </div>

      {pickerSlot !== null && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 1190 }} onClick={closePicker} />
          <div ref={popupRef} className="rb-darkpopup" role="listbox" data-nav-scope="">
            <div className="rb-darkpopup__search">
              <input
                data-nav=""
                placeholder={t("materiaLoadouts.searchMateria")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && filteredOptions[0]) {
                    event.preventDefault();
                    selectOption(filteredOptions[0]);
                  }
                }}
              />
            </div>
            <div className="rb-darkpopup__list">
              {filteredOptions.slice(0, 200).map((option) => {
                const isEmptyOpt = option.key === EMPTY;
                const visual = !isEmptyOpt && option.index != null ? getMateriaVisualByIndex(option.index) : undefined;
                return (
                  <button key={option.key} type="button" className="rb-darkpopup__option" data-nav="" onClick={() => selectOption(option)}>
                    {visual?.src ? (
                      <span className="rb-orb__img-wrap" style={{ width: 22, height: 22, flexShrink: 0 }}>
                        <img src={visual.src} alt="" />
                      </span>
                    ) : (
                      <span className="rb-orb__empty" style={{ flexShrink: 0 }} />
                    )}
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{option.label}</span>
                      {!isEmptyOpt && option.ap !== undefined && (
                        <span className="rb-darkpopup__caption">
                          {option.ap >= 999999 ? t("materiaLoadouts.maxAp") : `${option.ap.toLocaleString()} AP`}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
              {filteredOptions.length === 0 && (
                <p className="rb-muted" style={{ padding: 14, textAlign: "center", fontSize: 12.5 }}>{t("materiaLoadouts.noMateriaFound")}</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* --- Apply review dialog ------------------------------------------------------------ */
function ApplyReviewDialog({ conflicts, onApply, onClose, open, resolutions, setResolutions }: {
  conflicts: LoadoutApplyConflict[];
  onApply: () => void;
  onClose: () => void;
  open: boolean;
  resolutions: Record<string, LoadoutConflictResolution>;
  setResolutions: (value: Record<string, LoadoutConflictResolution>) => void;
}) {
  const { t } = useTranslation();
  const blocking = conflicts.filter((conflict) => conflict.severity === "blocking");
  const warnings = conflicts.filter((conflict) => conflict.severity === "warning");
  const passiveWarnings = warnings.filter((conflict) => conflict.type !== "overflow-capacity");
  const overflowWarnings = warnings.filter((conflict) => conflict.type === "overflow-capacity");

  const globalStrategy = useMemo((): LoadoutConflictResolution | "mixed" => {
    if (!blocking.length) return "best-match";
    const values = new Set(blocking.map((c) => resolutions[c.id] || "best-match"));
    return values.size === 1 ? ([...values][0] as LoadoutConflictResolution) : "mixed";
  }, [blocking, resolutions]);

  function applyGlobalStrategy(strategy: LoadoutConflictResolution): void {
    const next = { ...resolutions };
    for (const conflict of blocking) next[conflict.id] = strategy;
    playSfx(strategy === "auto-create" || strategy === "skip" ? "toggle_on" : "select");
    setResolutions(next);
  }

  function setOverflowResolution(conflictId: string, value: "continue" | "skip"): void {
    const next = { ...resolutions };
    if (value === "skip") next[conflictId] = "skip";
    else delete next[conflictId];
    setResolutions(next);
  }

  const strategyOptions: Array<{ value: LoadoutConflictResolution; label: string }> = [
    { value: "best-match", label: t("materiaLoadouts.conflict.bestMatch") },
    { value: "replace", label: t("materiaLoadouts.conflict.replace") },
    { value: "skip", label: t("materiaLoadouts.conflict.skip") },
    { value: "auto-create", label: t("materiaLoadouts.conflict.autoCreate") },
  ];

  return (
    <DialogShell
      open={open}
      width={620}
      title={t("materiaLoadouts.applyReview")}
      sfx={false}
      onClose={onClose}
      actions={(
        <>
          <GameButton sfx="cancel" onClick={onClose}>{t("common.cancel")}</GameButton>
          <GameButton variant="primary" sfx={null} onClick={onApply}>{t("materiaLoadouts.applyProfile")}</GameButton>
        </>
      )}
    >
      {passiveWarnings.length > 0 && (
        <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--rb-warn)" }}>
          ⚠ {passiveWarnings.map((warning) => formatConflictMessage(t, warning)).join(" ")}
        </p>
      )}

      {overflowWarnings.map((conflict) => (
        <div key={conflict.id} className="rb-panel rb-panel--pad" style={{ borderColor: "rgba(255, 180, 84, 0.4)", marginBottom: 10 }}>
          <p style={{ margin: "0 0 8px", fontSize: 12.5 }}>{formatConflictMessage(t, conflict)}</p>
          <SelectRow
            label={t("materiaLoadouts.overflowHandling")}
            value={resolutions[conflict.id] === "skip" ? "skip" : "continue"}
            options={[
              { value: "continue", label: t("materiaLoadouts.conflict.continue") },
              { value: "skip", label: t("materiaLoadouts.conflict.skipOverflow") },
            ]}
            onChange={(value) => setOverflowResolution(conflict.id, value as "continue" | "skip")}
          />
        </div>
      ))}

      {blocking.length > 0 && (
        <>
          <SubHeader>{t("materiaLoadouts.applyToAll", { count: blocking.length, plural: blocking.length === 1 ? "" : "s" })}</SubHeader>
          <div className="rb-tabs" role="tablist">
            {strategyOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                className="rb-tab"
                data-nav=""
                aria-selected={globalStrategy === option.value}
                onClick={() => applyGlobalStrategy(option.value)}
              >
                {option.label}
              </button>
            ))}
            {globalStrategy === "mixed" && <span className="rb-faint" style={{ fontSize: 11, alignSelf: "center" }}>{t("materiaLoadouts.mixed")}</span>}
          </div>

          <SubHeader>{t("materiaLoadouts.perSlotOverrides")}</SubHeader>
          <div className="rb-rows">
            {blocking.map((conflict) => {
              const resolution = resolutions[conflict.id] || "best-match";
              return (
                <SelectRow
                  key={conflict.id}
                  label={formatConflictMessage(t, conflict)}
                  value={resolution}
                  options={strategyOptions}
                  onChange={(value) => setResolutions({ ...resolutions, [conflict.id]: value })}
                />
              );
            })}
          </div>
        </>
      )}

      {!conflicts.length && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--rb-green)" }}>✓ {t("materiaLoadouts.conflict.noConflicts")}</p>
      )}
    </DialogShell>
  );
}

/* --- helpers (logic unchanged) -------------------------------------------------------- */
function normalizeRecipe(recipe: CharacterLoadoutRecipe): CharacterLoadoutRecipe {
  return {
    ...recipe,
    armorMateria: normalizeSlots(recipe.armorMateria, "armor"),
    include: normalizeInclude(recipe.include),
    weaponMateria: normalizeSlots(recipe.weaponMateria, "weapon"),
  };
}

function normalizeSlots(slots: MateriaSlotRecipe[], container: LoadoutMateriaContainer): MateriaSlotRecipe[] {
  return Array.from({ length: SLOT_COUNT }, (_, slot) => slots.find((entry) => entry.slot === slot) || {
    container,
    materiaId: EMPTY,
    name: "-",
    slot,
  });
}

function resourceOptions(resource: unknown): Option[] {
  if (!resource || typeof resource === "string" || Array.isArray(resource)) return [];
  return Object.entries(resource as Resource)
    .map(([key, label]) => ({ key: Number(key), label: String(label) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function materiaOptions(records: MateriaInventoryRecord[]): MateriaOption[] {
  return [
    { key: EMPTY, label: "-" },
    ...records.map((record) => ({
      ap: record.ap,
      equippedBy: record.equippedBy,
      index: record.index,
      key: record.id,
      label: `${record.name || materiaName(record.index)} Lv ${record.level}${record.equippedBy !== 0x10 ? ` (${characterName(record.equippedBy)})` : ""}`,
      level: record.level,
    })),
  ];
}

function localizeLoadoutStoreError(error: unknown, t: TFunction, fallbackKey: string): string {
  const message = error instanceof Error ? error.message : undefined;
  if (message === "The loadout profile file does not contain a profiles array." || error instanceof SyntaxError) {
    return t("materiaLoadouts.profileFileInvalid");
  }
  return message || t(fallbackKey);
}

function formatConflictMessage(t: TFunction, conflict: LoadoutApplyConflict): string {
  const container = conflict.container ? localizeContainer(t, conflict.container) : "";
  const character = localizeCharacterName(t, conflict.characterId, characterName(conflict.characterId));
  const materia = conflict.materia?.name || t("materia.title");
  const slotLabel = conflict.materia
    ? t("materiaLoadouts.slotLabel", { container: localizeContainer(t, conflict.materia.container), slot: conflict.materia.slot + 1 })
    : "";

  if (conflict.type === "missing-materia") {
    return t("materiaLoadouts.conflict.missing", { materia, slotLabel });
  }

  if (conflict.type === "materia-in-use" && conflict.currentOwner !== undefined) {
    const owner = localizeCharacterName(t, conflict.currentOwner, characterName(conflict.currentOwner));
    const planned = /already planned/u.test(conflict.message);
    return planned
      ? t("materiaLoadouts.conflict.inUsePlanned", {
        container,
        materia,
        owner,
        slot: (conflict.slot ?? 0) + 1,
        slotLabel,
      })
      : t("materiaLoadouts.conflict.equippedBy", { materia, owner, slotLabel });
  }

  if (conflict.type === "unverified-capacity") {
    return t("materiaLoadouts.conflict.unverifiedCapacity", { character, container });
  }

  if (conflict.type === "overflow-capacity") {
    const match = conflict.message.match(/^(.+) (weapon|armor) gear \((.+)\) has (\d+) materia slots? \((.+)\)\. Recipe slots? ([\d, ]+) would overflow\.$/u);
    if (match) {
      return t("materiaLoadouts.conflict.overflow", {
        character: localizeCharacterName(t, conflict.characterId, match[1]),
        container: localizeContainer(t, match[2] as LoadoutMateriaContainer),
        gear: match[3],
        pattern: match[5],
        plural: Number(match[4]) === 1 ? "" : "s",
        slotPlural: match[6].includes(",") ? "s" : "",
        slots: match[6],
        totalSlots: match[4],
      });
    }
  }

  return conflict.message;
}
