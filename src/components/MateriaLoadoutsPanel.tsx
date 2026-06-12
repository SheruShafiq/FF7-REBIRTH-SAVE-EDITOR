import AddIcon from "@mui/icons-material/Add";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import DownloadIcon from "@mui/icons-material/Download";
import SaveIcon from "@mui/icons-material/Save";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  MenuItem,
  Popover,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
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
import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import type { EquipmentMateriaSlotInfo } from "../domain/rebirth/equipmentMateriaSlots";
import { assetPath } from "../core/assets";
import { getMateriaVisualByIndex, getMateriaVisualByLabel } from "../domain/rebirth/inventoryVisualAssets";
import { characterName, materiaName, normalizeInclude } from "../domain/rebirth/materiaLoadouts";
import { localizeCharacterName, localizeContainer } from "../i18nUtils";
import { playSfx } from "../sfx";

const EMPTY = 0xffffffff;
const SLOT_COUNT = 8;
const MATERIA_BAR_LABEL_WIDTH = 56;
const MATERIA_SLOT_BUTTON_SIZE = 34;
const INACTIVE_MATERIA_SLOT_SIZE = 34;
type MessageSeverity = "error" | "info" | "success" | "warning";

interface MateriaLoadoutsPanelProps {
  editor: RebirthSaveEditor;
  onChange: () => void;
}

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

export function MateriaLoadoutsPanel({ editor, onChange }: MateriaLoadoutsPanelProps) {
  const { t } = useTranslation();
  const [profiles, setProfiles] = useState<MateriaLoadoutProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>("");
  const [sourceCharacterId, setSourceCharacterId] = useState(0);
  const [targets, setTargets] = useState<number[]>([0]);
  const [include, setInclude] = useState<LoadoutFieldSelection>(defaultInclude);
  const [profileName, setProfileName] = useState(() => t("materiaLoadouts.newMateriaLoadout"));
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<string>("");
  const [messageSeverity, setMessageSeverity] = useState<MessageSeverity>("success");
  const [applyPlan, setApplyPlan] = useState<LoadoutApplyPlan | null>(null);
  const [pendingImport, setPendingImport] = useState<MateriaLoadoutProfile[] | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MateriaLoadoutProfile | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, LoadoutConflictResolution>>({});
  const [inventoryRevision, setInventoryRevision] = useState(0);
  const [pendingApplyProfile, setPendingApplyProfile] = useState<MateriaLoadoutProfile | null>(null);
  const [characterDraft, setCharacterDraft] = useState<{
    armor?: number;
    armorInfo: EquipmentMateriaSlotInfo | undefined;
    armorMateria: MateriaSlotRecipe[];
    characterId: number;
    weapon?: number;
    weaponInfo: EquipmentMateriaSlotInfo | undefined;
    weaponMateria: MateriaSlotRecipe[];
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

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
        if (!alive) {
          return;
        }

        setProfiles(stored);
        setActiveProfileId(stored[0]?.id || "");
        setLoaded(true);
      })
      .catch((error) => {
        setMessageSeverity("error");
        setMessage(localizeLoadoutStoreError(error, t, "materiaLoadouts.loadError"));
        setLoaded(true);
      });

    return () => {
      alive = false;
    };
  }, [t]);

  useEffect(() => {
    if (!loaded) {
      return;
    }

    void saveMateriaLoadoutProfiles(profiles).catch((error) => {
      setMessageSeverity("error");
      setMessage(localizeLoadoutStoreError(error, t, "materiaLoadouts.saveError"));
    });
  }, [loaded, profiles, t]);

  function captureProfile(mode: "new" | "update"): void {
    const now = new Date().toISOString();
    const recipe = withInclude(editor.getCharacterLoadout(sourceCharacterId), include);

    if (mode === "update" && activeProfile) {
      setProfiles((current) => current.map((profile) => (
        profile.id === activeProfile.id
          ? { ...profile, name: profileName || profile.name, recipe, updatedAt: now }
          : profile
      )));
      setMessageSeverity("success");
      setMessage(t("materiaLoadouts.updated", { name: profileName || activeProfile.name }));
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
    setMessageSeverity("success");
    setMessage(t("materiaLoadouts.created", { name: profile.name }));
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
    if (!activeProfile) {
      return;
    }

    setProfiles((current) => current.map((profile) => (
      profile.id === activeProfile.id
        ? { ...profile, recipe: recipePatch(profile.recipe), updatedAt: new Date().toISOString() }
        : profile
    )));
  }

  function handleApplyRequest(): void {
    if (!activeProfile || targets.length === 0) {
      return;
    }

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
    if (!characterDraft) {
      return;
    }

    const { characterId, weaponMateria, armorMateria } = characterDraft;
    const now = new Date().toISOString();
    const include: LoadoutFieldSelection = {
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
        include: normalizeInclude(include),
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
    if (!profile || !applyPlan) {
      return;
    }

    const result = editor.applyLoadout(profile, applyPlan.targets, resolutions);

    onChange();
    setInventoryRevision((current) => current + 1);

    // Refresh character draft if we just applied to the previewed character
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
    setMessageSeverity("success");
    setMessage(t("materiaLoadouts.applySuccess", { applied: result.applied, created: result.created, skipped: result.skipped }));
    playSfx("confirm");
  }

  async function handleImport(file: File): Promise<void> {
    try {
      const imported = parseProfilesImport(await file.text(), t("materiaLoadouts.importedLoadout"));

      if (!imported.length) {
        setMessageSeverity("warning");
        setMessage(t("materiaLoadouts.noProfilesImported"));
        playSfx("cancel");
        return;
      }

      setPendingImport(imported);
      setMessageSeverity("info");
      setMessage(t("materiaLoadouts.importPreview", { count: imported.length, plural: imported.length === 1 ? "" : "s" }));
      playSfx("modal_open");
    } catch (error) {
      setMessageSeverity("error");
      setMessage(localizeLoadoutStoreError(error, t, "materiaLoadouts.unableToImport"));
      playSfx("cancel");
    }
  }

  function confirmDeleteProfile(): void {
    if (!pendingDelete) {
      return;
    }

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
    setMessageSeverity("success");
    setMessage(t("materiaLoadouts.deleted", { name: deleted.name }));
    playSfx("clear");
  }

  function confirmImport(): void {
    if (!pendingImport) {
      return;
    }

    setProfiles((current) => [...pendingImport, ...current]);
    setActiveProfileId(pendingImport[0]?.id || activeProfileId);
    setPendingImport(null);
    setMessageSeverity("success");
    setMessage(t("materiaLoadouts.importSuccess", { count: pendingImport.length, plural: pendingImport.length === 1 ? "" : "s" }));
    playSfx("file_load");
  }

  return (
    <Stack spacing={2}>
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

      {message && (
        <Alert severity={messageSeverity} onClose={() => setMessage("")}>
          {message}
        </Alert>
      )}

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "minmax(0, 1fr)", xl: "minmax(0, 2fr) minmax(300px, 360px)" },
          alignItems: "start",
        }}
      >
      <Card sx={{ overflow: "hidden", minWidth: 0 }}>
        <CardHeader
          title="Loadout Library / Build Editor"
          action={
            <Stack direction="row" spacing={0.5}>
              <Tooltip title={t("materiaLoadouts.importProfiles")}>
                <IconButton size="small" onClick={() => importInputRef.current?.click()}>
                  <UploadFileIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t("materiaLoadouts.exportJson")}>
                <span>
                  <IconButton size="small" disabled={!profiles.length} onClick={() => downloadProfilesJson(profiles)}>
                    <DownloadIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title={t("materiaLoadouts.exportCsv")}>
                <span>
                  <IconButton size="small" disabled={!profiles.length} onClick={() => downloadProfilesCsv(profiles)}>
                    <DownloadIcon fontSize="small" sx={{ opacity: 0.6 }} />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
          }
        />
        <CardContent sx={{ p: 0, "&:last-child": { pb: 0 } }}>
          <Stack
            direction={{ xs: "column", xl: "row" }}
            sx={{ minHeight: 360 }}
          >
            {/* â”€â”€ Left: profile list â”€â”€ */}
            <Stack
              sx={{
                width: { xs: "100%", xl: 240 },
                maxHeight: { xs: 260, xl: "none" },
                flexShrink: 0,
                borderRight: { xl: "1px solid rgba(165,231,255,0.12)" },
                borderBottom: { xs: "1px solid rgba(165,231,255,0.12)", xl: "none" },
              }}
            >
              <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid rgba(165,231,255,0.08)" }}>
                <Typography variant="overline" sx={{ opacity: 0.55, fontSize: 10 }}>
                  Loadout Library
                </Typography>
              </Box>
              {profiles.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ p: 2, fontStyle: "italic" }}>
                  {t("materiaLoadouts.noProfiles")}
                </Typography>
              ) : (
                <List disablePadding sx={{ flex: 1, overflowY: "auto" }}>
                  {profiles.map((profile) => (
                    <ListItem
                      key={profile.id}
                      disablePadding
                      secondaryAction={
                        <Tooltip title={t("materiaLoadouts.deleteProfile")}>
                          <IconButton
                            edge="end"
                            size="small"
                            aria-label={t("materiaLoadouts.deleteProfile")}
                            onClick={() => {
                              playSfx("modal_open");
                              setPendingDelete(profile);
                            }}
                            sx={{ opacity: 0.55, "&:hover": { opacity: 1, color: "error.main" } }}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      }
                    >
                      <ListItemButton
                        selected={profile.id === activeProfile?.id}
                        onClick={() => handleProfileSelect(profile.id)}
                        sx={{ pr: 6 }}
                      >
                        <ListItemText
                          primary={profile.name}
                          secondary={new Date(profile.updatedAt).toLocaleDateString()}
                          slotProps={{
                            primary: { sx: { fontSize: 14, fontWeight: profile.id === activeProfile?.id ? 600 : 400 } },
                            secondary: { sx: { fontSize: 11, opacity: 0.5 } },
                          }}
                        />
                      </ListItemButton>
                    </ListItem>
                  ))}
                </List>
              )}
              <Box sx={{ p: 1.5, borderTop: "1px solid rgba(165,231,255,0.08)", mt: "auto" }}>
                <Button
                  fullWidth
                  size="small"
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={() => {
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
                  }}
                >
                  {t("materiaLoadouts.newLoadout")}
                </Button>
              </Box>
            </Stack>

            {/* â”€â”€ Right: editor â”€â”€ */}
            <Stack spacing={2.5} sx={{ flex: 1, minWidth: 0, p: { xs: 1.5, sm: 2.5 } }}>
              <Typography variant="overline" sx={{ color: "primary.main", fontSize: 10 }}>
                Build Editor
              </Typography>
              {!activeProfile ? (
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1, opacity: 0.4 }}>
                  <Typography variant="body2">{t("materiaLoadouts.selectProfilePrompt")}</Typography>
                </Box>
              ) : (
                <>
                  {/* Name + capture from character */}
                  <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} sx={{ alignItems: { md: "flex-end" } }}>
                    <TextField
                      size="small"
                      label={t("materiaLoadouts.profileName")}
                      value={profileName}
                      onChange={(event) => setProfileName(event.target.value)}
                      sx={{ flex: 1 }}
                    />
                    <TextField
                      select
                      size="small"
                      label={t("materiaLoadouts.captureFrom")}
                      value={sourceCharacterId}
                      onChange={(event) => { playSfx("select"); setSourceCharacterId(Number(event.target.value)); }}
                      sx={{ minWidth: 180 }}
                    >
                      {characters.map((character) => (
                        <MenuItem key={character.key} value={character.key}>
                          {character.label}
                        </MenuItem>
                      ))}
                    </TextField>
                    <Tooltip title={t("materiaLoadouts.overwriteTooltip")}>
                      <Button size="small" variant="outlined" onClick={() => captureProfile("update")}>
                        {t("materiaLoadouts.capture")}
                      </Button>
                    </Tooltip>
                  </Stack>

                  {/* Materia editor */}
                  <RecipeEditor
                    equipmentOptions={equipmentOptions}
                    profile={activeProfile}
                    onRecipeChange={updateActiveProfile}
                  />

                  {/* Actions */}
                  <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
                    <Button
                      startIcon={<SaveIcon />}
                      variant="contained"
                      onClick={() => {
                        setProfiles((current) =>
                          current.map((p) =>
                            p.id === activeProfile.id
                              ? { ...p, name: profileName || p.name, updatedAt: new Date().toISOString() }
                              : p,
                          ),
                        );
                        setMessageSeverity("success");
                        setMessage(t("materiaLoadouts.saved", { name: profileName || activeProfile.name }));
                        playSfx("confirm");
                      }}
                    >
                      {t("materiaLoadouts.saveChanges")}
                    </Button>
                    <Button
                      startIcon={<AddIcon />}
                      variant="outlined"
                      onClick={() => captureProfile("new")}
                    >
                      {t("materiaLoadouts.captureAsNew")}
                    </Button>
                  </Stack>
                </>
              )}
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {/* â”€â”€ Apply â”€â”€ */}
      {activeProfile && (
        <Card sx={{ minWidth: 0 }}>
          <CardHeader
            title="Apply Panel"
            subheader={t("materiaLoadouts.subheader")}
            action={
              <Button
                variant="contained"
                size="small"
                disabled={targets.length === 0}
                onClick={handleApplyRequest}
                sx={{ mr: 0.5, mt: 0.5 }}
              >
                {t("materiaLoadouts.applyProfile")}
              </Button>
            }
            slotProps={{
              subheader: { sx: { fontSize: 11, opacity: 0.45, mt: 0.25, maxWidth: 460 } },
            }}
          />
          <CardContent>
            <TargetSelector characters={characters} targets={targets} onChange={handleTargetChange} />
            {characterDraft && (
              <CharacterCurrentBuild
                draft={characterDraft}
                equipmentOptions={equipmentOptions}
                onCommit={commitCharacterDraft}
                onDraftChange={(container, slot, option) => {
                  setCharacterDraft((current) => {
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
                }}
              />
            )}
          </CardContent>
        </Card>
      )}
      </Box>

      <ApplyReviewDialog
        conflicts={applyPlan?.conflicts || []}
        onApply={applyResolvedPlan}
        onClose={() => setApplyPlan(null)}
        open={!!applyPlan}
        resolutions={resolutions}
        setResolutions={setResolutions}
      />

      <ImportPreviewDialog
        onClose={() => setPendingImport(null)}
        onConfirm={confirmImport}
        open={!!pendingImport}
        profiles={pendingImport || []}
      />

      <Dialog open={!!pendingDelete} onClose={() => setPendingDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{t("materiaLoadouts.deleteTitle")}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {t("materiaLoadouts.deleteBody", { name: pendingDelete?.name ?? "" })}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { playSfx("cancel"); setPendingDelete(null); }}>{t("common.cancel")}</Button>
          <Button color="error" variant="contained" startIcon={<DeleteOutlineIcon />} onClick={confirmDeleteProfile}>
            {t("common.delete")}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function IncludeControls({ include, onChange }: { include: LoadoutFieldSelection; onChange: (include: LoadoutFieldSelection) => void }) {
  const { t } = useTranslation();
  const normalized = normalizeInclude(include);

  function setFlag(key: keyof LoadoutFieldSelection, value: boolean): void {
    playSfx(value ? "toggle_on" : "toggle_off");
    onChange({ ...normalized, [key]: value });
  }

  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
      <FormControlLabel
        control={
          <Checkbox
            size="small"
            checked={Boolean(normalized.weaponMateria)}
            onChange={(e) => setFlag("weaponMateria", e.target.checked)}
          />
        }
        label={<Typography variant="body2">{t("materiaLoadouts.weaponMateria")}</Typography>}
      />
      <FormControlLabel
        control={
          <Checkbox
            size="small"
            checked={Boolean(normalized.armorMateria)}
            onChange={(e) => setFlag("armorMateria", e.target.checked)}
          />
        }
        label={<Typography variant="body2">{t("materiaLoadouts.armorMateria")}</Typography>}
      />
    </Stack>
  );
}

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

function TargetSelector({ characters, targets, onChange }: { characters: Option[]; targets: number[]; onChange: (targets: number[]) => void }) {
  function toggle(characterId: number): void {
    const isSelected = targets.includes(characterId);
    const next = isSelected ? [] : [characterId];
    playSfx(next.length > 0 ? "toggle_on" : "toggle_off");
    onChange(next);
  }

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
        {characters.map((character) => {
          const isSelected = targets.includes(character.key);
          const portrait = CHARACTER_PORTRAITS[character.key];
          const firstName = character.label.split(" ")[0];

          return (
            <Box
              key={character.key}
              component="button"
              onClick={() => toggle(character.key)}
              aria-pressed={isSelected}
              aria-label={character.label}
              sx={{
                cursor: "pointer",
                background: "none",
                border: "none",
                padding: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "5px",
                outline: "none",
                "&:focus-visible .portrait-frame": {
                  boxShadow: "0 0 0 2px #82f4ff, 0 0 14px rgba(130,244,255,0.5)",
                },
              }}
            >
              {/* Portrait frame */}
              <Box
                className="portrait-frame"
                sx={{
                  width: 62,
                  height: 70,
                  overflow: "hidden",
                  borderRadius: "3px",
                  border: isSelected
                    ? "2px solid #82f4ff"
                    : "2px solid rgba(165,231,255,0.12)",
                  background: "rgba(0,4,16,0.8)",
                  position: "relative",
                  opacity: isSelected ? 1 : 0.35,
                  transition: "opacity 140ms, border-color 140ms, box-shadow 140ms",
                  boxShadow: isSelected
                    ? "0 0 18px rgba(130,244,255,0.45), inset 0 0 12px rgba(130,244,255,0.06)"
                    : "none",
                }}
              >
                {portrait && (
                  <Box
                    component="img"
                    src={assetPath(`game-assets/characters/portraits/${portrait}.png`)}
                    alt={character.label}
                    sx={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      objectPosition: "top center",
                      display: "block",
                    }}
                  />
                )}
                {/* Selected badge */}
                {isSelected && (
                  <Box sx={{
                    position: "absolute",
                    bottom: 3,
                    right: 3,
                    color: "#82f4ff",
                    lineHeight: 0,
                    filter: "drop-shadow(0 0 4px rgba(130,244,255,0.8))",
                  }}>
                    <CheckCircleIcon sx={{ fontSize: 16 }} />
                  </Box>
                )}
              </Box>
              {/* Name */}
              <Typography
                variant="caption"
                sx={{
                  fontSize: 10,
                  fontWeight: isSelected ? 600 : 400,
                  opacity: isSelected ? 0.9 : 0.35,
                  transition: "opacity 140ms",
                  letterSpacing: "0.04em",
                  textAlign: "center",
                  lineHeight: 1,
                }}
              >
                {firstName}
              </Typography>
            </Box>
          );
        })}
      </Stack>

    </Stack>
  );
}

function RecipeEditor({
  equipmentOptions,
  onRecipeChange,
  profile,
}: {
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

  function setInclude(include: LoadoutFieldSelection): void {
    onRecipeChange((current) => ({ ...current, include: normalizeInclude(include) }));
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
    <Stack spacing={2}>
      <IncludeControls include={recipe.include} onChange={setInclude} />
      <MateriaBar
        container="weapon"
        disabled={!recipe.include.weaponMateria}
        label={t("materiaLoadouts.weapon")}
        options={equipmentOptions.materia}
        slots={recipe.weaponMateria}
        onChange={(slot, opt) => setMateria("weapon", slot, opt)}
      />
      <MateriaBar
        container="armor"
        disabled={!recipe.include.armorMateria}
        label={t("materiaLoadouts.armor")}
        options={equipmentOptions.materia}
        slots={recipe.armorMateria}
        onChange={(slot, opt) => setMateria("armor", slot, opt)}
      />
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} sx={{ pt: 0.5 }}>
        <OptionField
          label={t("materiaLoadouts.accessory")}
          options={equipmentOptions.accessories}
          value={recipe.accessory ?? EMPTY}
          onChange={(value) => setEquipment("accessory", value)}
        />
        <OptionField
          label={t("materiaLoadouts.summon")}
          options={equipmentOptions.summons}
          value={recipe.summon ?? EMPTY}
          onChange={(value) => setEquipment("summon", value)}
        />
      </Stack>
    </Stack>
  );
}

function MateriaOrb({ materiaIndex, label, size = 28 }: { materiaIndex?: number; label?: string; size?: number }) {
  const visual = materiaIndex != null
    ? getMateriaVisualByIndex(materiaIndex)
    : label ? getMateriaVisualByLabel(label) : undefined;

  if (visual?.src) {
    return (
      <Box
        component="img"
        src={visual.src}
        alt=""
        sx={{
          width: size,
          height: size,
          flexShrink: 0,
          objectFit: "contain",
          display: "block",
          filter: visual ? `drop-shadow(0 0 4px ${visual.accent}99)` : "none",
        }}
      />
    );
  }

  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: "50%",
        flexShrink: 0,
        border: "1.5px solid rgba(165,231,255,0.18)",
        background: "rgba(0,0,0,0.5)",
      }}
    />
  );
}

function MateriaBar({
  container,
  disabled,
  label,
  options,
  slotInfo,
  slots,
  onChange,
}: {
  container: LoadoutMateriaContainer;
  disabled?: boolean;
  label: string;
  options: MateriaOption[];
  slotInfo?: EquipmentMateriaSlotInfo;
  slots: MateriaSlotRecipe[];
  onChange: (slot: number, option: MateriaOption) => void;
}) {
  const { t } = useTranslation();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const slotRefs = useRef<(HTMLElement | null)[]>(Array.from({ length: SLOT_COUNT }, () => null));
  const queryRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const normalizedSlots = useMemo(() => normalizeSlots(slots, container), [slots, container]);
  const emptyOption = options[0]; // always the "-" / EMPTY entry

  const slotGroups = useMemo(() => {
    if (!slotInfo) {
      // Profile editor: no equipment known, show all slots as unlinked singles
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

  const activeSlotCount = slotInfo?.totalSlots ?? SLOT_COUNT;

  const filteredOptions = useMemo(
    () => (query ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase())) : options),
    [options, query],
  );

  useEffect(() => {
    if (pickerSlot !== null) {
      const timer = setTimeout(() => queryRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
  }, [pickerSlot]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${highlightIdx}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlightIdx]);

  function openPicker(slotIndex: number, el: HTMLElement): void {
    setQuery("");
    setHighlightIdx(0);
    setPickerSlot(slotIndex);
    setAnchorEl(el);
    playSfx("select");
  }

  function closePicker(): void {
    const prev = pickerSlot;
    setPickerSlot(null);
    setAnchorEl(null);
    if (prev !== null) requestAnimationFrame(() => slotRefs.current[prev]?.focus());
  }

  function selectOption(option: MateriaOption): void {
    if (pickerSlot === null) return;
    onChange(pickerSlot, option);
    playSfx(option.key === EMPTY ? "clear" : "confirm");
    closePicker();
  }

  function handleSlotKeyDown(e: React.KeyboardEvent<HTMLElement>, slotIndex: number): void {
    switch (e.key) {
      case "Enter":
      case " ":
        e.preventDefault();
        openPicker(slotIndex, e.currentTarget);
        break;
      case "Delete":
      case "Backspace":
        e.preventDefault();
        onChange(slotIndex, emptyOption);
        playSfx("clear");
        break;
      case "ArrowRight":
        e.preventDefault();
        slotRefs.current[Math.min(activeSlotCount - 1, slotIndex + 1)]?.focus();
        break;
      case "ArrowLeft":
        e.preventDefault();
        slotRefs.current[Math.max(0, slotIndex - 1)]?.focus();
        break;
    }
  }

  function handlePickerKeyDown(e: React.KeyboardEvent): void {
    switch (e.key) {
      case "Escape":
        e.preventDefault();
        closePicker();
        break;
      case "ArrowDown":
        e.preventDefault();
        setHighlightIdx((i) => Math.min(filteredOptions.length - 1, i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlightIdx((i) => Math.max(0, i - 1));
        break;
      case "Enter":
        e.preventDefault();
        if (filteredOptions[highlightIdx]) selectOption(filteredOptions[highlightIdx]);
        break;
    }
  }

  function renderOrbButton(slotIndex: number, pairPartner?: number): React.ReactNode {
    const slot = normalizedSlots[slotIndex];
    const isSlotEmpty = slot.materiaId === EMPTY;
    const selected = isSlotEmpty ? null : (options.find((o) => o.key === slot.materiaId) ?? null);
    const visual = selected?.index != null ? getMateriaVisualByIndex(selected.index) : undefined;
    const isOpen = pickerSlot === slotIndex;

    // Linked pair glow: activates on both orbs when one slot has Support (blue) and the other has Magic (green)
    const partnerSlot = pairPartner !== undefined ? normalizedSlots[pairPartner] : null;
    const partnerSelected = partnerSlot && partnerSlot.materiaId !== EMPTY
      ? (options.find((o) => o.key === partnerSlot.materiaId) ?? null)
      : null;
    const partnerVisual = partnerSelected?.index != null ? getMateriaVisualByIndex(partnerSelected.index) : undefined;
    const isLinkedSupportActive = pairPartner !== undefined
      && !isSlotEmpty
      && partnerSlot?.materiaId !== EMPTY
      && (
        (visual?.tone === "blue" && partnerVisual?.tone === "green")
        || (visual?.tone === "green" && partnerVisual?.tone === "blue")
      );

    const supportRing = isLinkedSupportActive
      ? `0 0 0 2px #6eb8ff88, 0 0 14px #6eb8ff55, `
      : "";
    const baseShadow = visual ? `0 0 9px ${visual.accent}44` : "none";

    return (
      <Tooltip
        key={slotIndex}
        title={isSlotEmpty
          ? t("materiaLoadouts.slotEmptyTooltip", { slot: slotIndex + 1 })
          : t("materiaLoadouts.slotTooltip", { label: selected?.label, slot: slotIndex + 1 })}
        placement="top"
        disableInteractive
      >
        <Box
          component="button"
          ref={(el) => { slotRefs.current[slotIndex] = el as HTMLElement | null; }}
          disabled={disabled}
          onClick={(e) => openPicker(slotIndex, e.currentTarget as HTMLElement)}
          onKeyDown={(e) => handleSlotKeyDown(e as React.KeyboardEvent<HTMLElement>, slotIndex)}
          tabIndex={disabled ? -1 : 0}
          aria-label={isSlotEmpty ? t("materiaLoadouts.slotEmptyAria", { slot: slotIndex + 1 }) : t("materiaLoadouts.slotAria", { label: selected?.label, slot: slotIndex + 1 })}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          sx={{
            width: MATERIA_SLOT_BUTTON_SIZE,
            height: MATERIA_SLOT_BUTTON_SIZE,
            borderRadius: "50%",
            border: isOpen
              ? "2px solid #82f4ff"
              : `1.5px solid ${visual ? `${visual.accent}bb` : "rgba(165,231,255,0.22)"}`,
            background: "radial-gradient(circle at 50% 45%, rgba(6,16,42,0.95), rgba(0,0,0,0.85))",
            boxShadow: isOpen
              ? "0 0 20px rgba(130,244,255,0.60), 0 0 8px rgba(130,244,255,0.35)"
              : `${supportRing}${baseShadow}`,
            cursor: disabled ? "default" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "box-shadow 150ms, border-color 150ms",
            padding: 0,
            flexShrink: 0,
            outline: "none",
            opacity: disabled ? 0.38 : 1,
            "&:focus-visible": {
              boxShadow: "0 0 0 2px #82f4ff, 0 0 12px rgba(130,244,255,0.5)",
            },
            "&:hover:not([disabled])": {
              borderColor: visual ? visual.accent : "rgba(165,231,255,0.5)",
              boxShadow: visual ? `0 0 13px ${visual.accent}66` : "0 0 8px rgba(130,244,255,0.22)",
            },
          }}
        >
          {visual?.src ? (
            <Box sx={{ width: "100%", height: "100%", borderRadius: "50%", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Box
                component="img"
                src={visual.src}
                alt=""
                sx={{
                  width: "200%",
                  height: "200%",
                  objectFit: "contain",
                  display: "block",
                  pointerEvents: "none",
                }}
              />
            </Box>
          ) : (
            <Box sx={{
              width: 11,
              height: 11,
              borderRadius: "50%",
              background: "rgba(165,231,255,0.08)",
              border: "1px solid rgba(165,231,255,0.14)",
            }} />
          )}
        </Box>
      </Tooltip>
    );
  }

  function renderPairConnector(slotA: number, slotB: number): React.ReactNode {
    const slotAFilled = normalizedSlots[slotA].materiaId !== EMPTY;
    const slotBFilled = normalizedSlots[slotB].materiaId !== EMPTY;
    const slotAVisual = slotAFilled ? getMateriaVisualByIndex(options.find((o) => o.key === normalizedSlots[slotA].materiaId)?.index ?? -1) : undefined;
    const slotBVisual = slotBFilled ? getMateriaVisualByIndex(options.find((o) => o.key === normalizedSlots[slotB].materiaId)?.index ?? -1) : undefined;
    const isActive = slotAFilled && slotBFilled
      && ((slotAVisual?.tone === "blue" && slotBVisual?.tone === "green") || (slotAVisual?.tone === "green" && slotBVisual?.tone === "blue"));
    return (
      <Box sx={{
        width: 10,
        height: 5,
        borderRadius: 1,
        flexShrink: 0,
        background: isActive
          ? "linear-gradient(90deg, rgba(130,244,255,0.55), rgba(130,244,255,1.0), rgba(130,244,255,0.55))"
          : slotAFilled && slotBFilled
            ? "linear-gradient(90deg, rgba(130,244,255,0.30), rgba(130,244,255,0.60), rgba(130,244,255,0.30))"
            : "linear-gradient(90deg, rgba(130,244,255,0.08), rgba(130,244,255,0.22), rgba(130,244,255,0.08))",
        boxShadow: isActive ? "0 0 8px rgba(130,244,255,0.80)" : "none",
        transition: "background 150ms, box-shadow 150ms",
      }} />
    );
  }

  return (
    <Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: `${MATERIA_BAR_LABEL_WIDTH}px minmax(0, 1fr)` },
          alignItems: "center",
          gap: "4px 8px",
        }}
      >
        <Typography
          variant="overline"
          sx={{ opacity: disabled ? 0.3 : 0.65, fontSize: 10, lineHeight: 1 }}
        >
          {label}
        </Typography>

        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", minWidth: 0 }}>
          {slotGroups.map((group, gi) => (
            <Box key={gi} sx={{ display: "inline-flex", alignItems: "center", minHeight: MATERIA_SLOT_BUTTON_SIZE }}>
              {gi > 0 && (
                <Box sx={{ width: 8, height: 1, mr: 0.5, background: "rgba(165,231,255,0.06)", flexShrink: 0 }} />
              )}
              {group.kind === "pair" ? (
                <>
                  {renderOrbButton(group.slotA, group.slotB)}
                  {renderPairConnector(group.slotA, group.slotB)}
                  {renderOrbButton(group.slotB, group.slotA)}
                </>
              ) : (
                renderOrbButton(group.slot)
              )}
            </Box>
          ))}
          {slotInfo && Array.from({ length: SLOT_COUNT - slotInfo.totalSlots }, (_, i) => (
            <Box key={`inactive-${i}`} sx={{ display: "inline-flex", alignItems: "center", minHeight: MATERIA_SLOT_BUTTON_SIZE }}>
              <Box sx={{
                width: INACTIVE_MATERIA_SLOT_SIZE,
                height: INACTIVE_MATERIA_SLOT_SIZE,
                borderRadius: "50%",
                border: "1.5px solid rgba(165,231,255,0.10)",
                background: "rgba(0,0,0,0.25)",
                opacity: 0.25,
                flexShrink: 0,
              }} />
            </Box>
          ))}
        </Box>
      </Box>

      {/* Materia picker popover */}
      <Popover
        open={pickerSlot !== null && Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={closePicker}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          paper: {
            sx: {
              width: { xs: "calc(100vw - 32px)", sm: 320 },
              maxWidth: "calc(100vw - 32px)",
              background: "linear-gradient(160deg, rgba(0,18,50,0.99), rgba(0,5,18,1))",
              border: "1px solid rgba(130,244,255,0.28)",
              boxShadow: "0 10px 48px rgba(0,0,0,0.88)",
              borderRadius: 0,
              overflow: "hidden",
            },
          },
        }}
      >
        <Box onKeyDown={handlePickerKeyDown}>
          <Box sx={{ p: "8px 10px", borderBottom: "1px solid rgba(165,231,255,0.12)" }}>
            <TextField
              inputRef={queryRef}
              size="small"
              fullWidth
              placeholder={t("materiaLoadouts.searchMateria")}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setHighlightIdx(0); }}
              autoComplete="off"
            />
          </Box>
          <Box ref={listRef} sx={{ maxHeight: 320, overflowY: "auto" }} role="listbox">
            {filteredOptions.map((option, idx) => {
              const isEmptyOpt = option.key === EMPTY;
              const isHighlighted = idx === highlightIdx;
              return (
                <Box
                  key={option.key}
                  data-idx={idx}
                  onClick={() => selectOption(option)}
                  role="option"
                  aria-selected={isHighlighted}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    px: 1.5,
                    py: "6px",
                    cursor: "pointer",
                    borderLeft: isHighlighted ? "3px solid #82f4ff" : "3px solid transparent",
                    background: isHighlighted ? "rgba(130,244,255,0.10)" : "transparent",
                    transition: "background 60ms",
                    "&:hover": { background: "rgba(130,244,255,0.06)" },
                  }}
                >
                  <MateriaOrb materiaIndex={isEmptyOpt ? undefined : option.index} size={22} />
                  <Stack spacing={0} sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap sx={{ fontSize: 13 }}>
                      {option.label}
                    </Typography>
                    {!isEmptyOpt && option.ap !== undefined && (
                      <Typography variant="caption" sx={{ opacity: 0.5, fontSize: 11, lineHeight: 1.3 }}>
                        {option.ap >= 999999 ? t("materiaLoadouts.maxAp") : `${option.ap.toLocaleString()} AP`}
                      </Typography>
                    )}
                  </Stack>
                </Box>
              );
            })}
            {filteredOptions.length === 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: "center" }}>
                {t("materiaLoadouts.noMateriaFound")}
              </Typography>
            )}
          </Box>
        </Box>
      </Popover>
    </Box>
  );
}

function OptionField({ disabled, label, onChange, options, value }: { disabled?: boolean; label: string; onChange: (value: number) => void; options: Option[]; value: number }) {
  const selected = options.find((option) => option.key === value) || null;

  return (
    <Autocomplete
      disabled={disabled}
      getOptionLabel={(option) => option.label}
      isOptionEqualToValue={(a, b) => a.key === b.key}
      onChange={(_event, option) => option && onChange(option.key)}
      options={options}
      renderInput={(params) => <TextField {...params} label={label} />}
      size="small"
      sx={{ minWidth: 190, flex: 1 }}
      value={selected}
    />
  );
}

function ApplyReviewDialog({
  conflicts,
  onApply,
  onClose,
  open,
  resolutions,
  setResolutions,
}: {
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

  // Derive global strategy: the common value if all slots share one, otherwise "mixed"
  const globalStrategy = useMemo((): LoadoutConflictResolution | "mixed" => {
    if (!blocking.length) return "best-match";
    const values = new Set(blocking.map((c) => resolutions[c.id] || "best-match"));
    return values.size === 1 ? ([...values][0] as LoadoutConflictResolution) : "mixed";
  }, [blocking, resolutions]);

  function applyGlobalStrategy(strategy: LoadoutConflictResolution): void {
    const next = { ...resolutions };
    for (const conflict of blocking) {
      next[conflict.id] = strategy;
    }
    playSfx(strategy === "auto-create" || strategy === "skip" ? "toggle_on" : "select");
    setResolutions(next);
  }

  function setOverflowResolution(conflictId: string, value: "continue" | "skip"): void {
    const next = { ...resolutions };
    if (value === "skip") {
      next[conflictId] = "skip";
    } else {
      delete next[conflictId];
    }
    setResolutions(next);
  }

  const isDestructiveGlobal = globalStrategy === "auto-create" || globalStrategy === "skip";

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t("materiaLoadouts.applyReview")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {passiveWarnings.length > 0 && (
            <Alert severity="warning">
              {passiveWarnings.map((warning) => formatConflictMessage(t, warning)).join(" ")}
            </Alert>
          )}

          {overflowWarnings.map((conflict) => (
            <Box key={conflict.id} sx={{ border: "1px solid", borderColor: "warning.main", borderRadius: 0, p: 1.5 }}>
              <Typography variant="body2" sx={{ mb: 1.25 }}>
                {formatConflictMessage(t, conflict)}
              </Typography>
              <TextField
                select
                size="small"
                label={t("materiaLoadouts.overflowHandling")}
                value={resolutions[conflict.id] === "skip" ? "skip" : "continue"}
                onChange={(event) => setOverflowResolution(conflict.id, event.target.value as "continue" | "skip")}
                sx={{ minWidth: 220 }}
              >
                <MenuItem value="continue">{t("materiaLoadouts.conflict.continue")}</MenuItem>
                <MenuItem value="skip">{t("materiaLoadouts.conflict.skipOverflow")}</MenuItem>
              </TextField>
            </Box>
          ))}

          {blocking.length > 0 && (
            <Box>
              {/* Global strategy bar */}
              <Box
                sx={{
                  mb: 1.5,
                  p: 1.5,
                  background: isDestructiveGlobal
                    ? "rgba(255,100,0,0.06)"
                    : "rgba(130,244,255,0.04)",
                  border: "1px solid",
                  borderColor: isDestructiveGlobal
                    ? "rgba(255,140,60,0.35)"
                    : "rgba(165,231,255,0.14)",
                  borderRadius: 0,
                  transition: "background 200ms, border-color 200ms",
                }}
              >
                <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                  <Typography variant="overline" sx={{ opacity: 0.55, fontSize: 10, flexShrink: 0, lineHeight: 1 }}>
                    {t("materiaLoadouts.applyToAll", { count: blocking.length, plural: blocking.length === 1 ? "" : "s" })}
                  </Typography>
                  <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={globalStrategy === "mixed" ? null : globalStrategy}
                    onChange={(_e, value: LoadoutConflictResolution | null) => {
                      if (value) applyGlobalStrategy(value);
                    }}
                  >
                    <ToggleButton value="best-match">
                      {t("materiaLoadouts.conflict.bestMatch")}
                    </ToggleButton>
                    <ToggleButton value="replace">
                      {t("materiaLoadouts.conflict.replace")}
                    </ToggleButton>
                    <Divider orientation="vertical" flexItem sx={{ mx: 0.25, opacity: 0.3 }} />
                    <Tooltip title={t("materiaLoadouts.conflict.skipTooltip")} disableInteractive>
                      <ToggleButton value="skip" sx={{ opacity: 0.65 }}>
                        {t("materiaLoadouts.conflict.skip")}
                      </ToggleButton>
                    </Tooltip>
                    <Tooltip title={t("materiaLoadouts.conflict.createTooltip")} disableInteractive>
                      <ToggleButton value="auto-create" sx={{ opacity: 0.65 }}>
                        {t("materiaLoadouts.conflict.autoCreateShort")}
                      </ToggleButton>
                    </Tooltip>
                  </ToggleButtonGroup>
                  {globalStrategy === "mixed" && (
                    <Typography variant="caption" sx={{ opacity: 0.45, fontStyle: "italic", fontSize: 11 }}>
                      {t("materiaLoadouts.mixed")}
                    </Typography>
                  )}
                </Stack>
              </Box>

              {/* Per-slot overrides */}
              <Typography variant="overline" sx={{ opacity: 0.45, fontSize: 10, display: "block", mb: 1 }}>
                {t("materiaLoadouts.perSlotOverrides")}
              </Typography>
              <Stack spacing={1}>
                {blocking.map((conflict) => {
                  const resolution = resolutions[conflict.id] || "best-match";
                  const isDestructive = resolution === "auto-create" || resolution === "skip";
                  const differsFromGlobal = globalStrategy !== "mixed" && resolution !== globalStrategy;
                  return (
                    <Stack
                      key={conflict.id}
                      direction={{ xs: "column", sm: "row" }}
                      spacing={1}
                      sx={{
                        alignItems: { sm: "center" },
                        p: "8px 10px",
                        border: "1px solid",
                        borderColor: isDestructive
                          ? "rgba(255,140,60,0.35)"
                          : differsFromGlobal
                            ? "rgba(130,244,255,0.25)"
                            : "rgba(165,231,255,0.08)",
                        background: isDestructive
                          ? "rgba(255,100,0,0.04)"
                          : differsFromGlobal
                            ? "rgba(130,244,255,0.03)"
                            : "transparent",
                        transition: "background 150ms, border-color 150ms",
                        borderRadius: 0,
                      }}
                    >
                      <Typography variant="body2" sx={{ flex: 1, minWidth: 0, opacity: 0.8, fontSize: 13 }}>
                        {formatConflictMessage(t, conflict)}
                        {differsFromGlobal && (
                          <Box component="span" sx={{ ml: 0.75, fontSize: 11, opacity: 0.5, fontStyle: "italic" }}>
                            ({t("materiaLoadouts.override")})
                          </Box>
                        )}
                      </Typography>
                      <TextField
                        select
                        size="small"
                        value={resolution}
                        onChange={(event) => setResolutions({ ...resolutions, [conflict.id]: event.target.value as LoadoutConflictResolution })}
                        sx={{ minWidth: 220, flexShrink: 0 }}
                      >
                        <MenuItem value="best-match">{t("materiaLoadouts.conflict.bestMatch")}</MenuItem>
                        <MenuItem value="replace">{t("materiaLoadouts.conflict.replace")}</MenuItem>
                        <Divider />
                        <MenuItem value="skip" sx={{ opacity: 0.65 }}>{t("materiaLoadouts.conflict.skip")}</MenuItem>
                        <MenuItem value="auto-create" sx={{ opacity: 0.65 }}>{t("materiaLoadouts.conflict.autoCreate")}</MenuItem>
                      </TextField>
                    </Stack>
                  );
                })}
              </Stack>
            </Box>
          )}

          {!conflicts.length && (
            <Alert severity="success">{t("materiaLoadouts.conflict.noConflicts")}</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("common.cancel")}</Button>
        <Button variant="contained" onClick={onApply}>{t("materiaLoadouts.applyProfile")}</Button>
      </DialogActions>
    </Dialog>
  );
}

function ImportPreviewDialog({
  onClose,
  onConfirm,
  open,
  profiles,
}: {
  onClose: () => void;
  onConfirm: () => void;
  open: boolean;
  profiles: MateriaLoadoutProfile[];
}) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t("materiaLoadouts.reviewImport")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Alert severity="info">
            {t("materiaLoadouts.importParsed", { count: profiles.length, plural: profiles.length === 1 ? "" : "s" })}
          </Alert>
          <Stack spacing={0.75}>
            {profiles.slice(0, 8).map((profile) => (
              <Typography key={profile.id} variant="body2">
                {profile.name}
              </Typography>
            ))}
            {profiles.length > 8 && (
              <Typography variant="body2" color="text.secondary">
                {t("materiaLoadouts.moreProfiles", { count: profiles.length - 8 })}
              </Typography>
            )}
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("common.cancel")}</Button>
        <Button variant="contained" onClick={onConfirm}>{t("common.import")}</Button>
      </DialogActions>
    </Dialog>
  );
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

function CharacterCurrentBuild({
  draft,
  equipmentOptions,
  onCommit,
  onDraftChange,
}: {
  draft: {
    armor?: number;
    armorInfo: EquipmentMateriaSlotInfo | undefined;
    armorMateria: MateriaSlotRecipe[];
    characterId: number;
    weapon?: number;
    weaponInfo: EquipmentMateriaSlotInfo | undefined;
    weaponMateria: MateriaSlotRecipe[];
  };
  equipmentOptions: {
    armors: Option[];
    materia: MateriaOption[];
    weapons: Option[];
  };
  onCommit: () => void;
  onDraftChange: (container: LoadoutMateriaContainer, slot: number, option: MateriaOption) => void;
}) {
  const { t } = useTranslation();
  const weaponName = equipmentOptions.weapons.find((o) => o.key === draft.weapon)?.label;
  const armorName = equipmentOptions.armors.find((o) => o.key === draft.armor)?.label;

  return (
    <Stack spacing={1.5} sx={{ pt: 1.5, mt: 1.5, borderTop: "1px solid rgba(165,231,255,0.08)" }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
        <Typography variant="overline" sx={{ fontSize: 10, opacity: 0.55, letterSpacing: "0.08em" }}>
          {t("materiaLoadouts.currentBuild", { character: localizeCharacterName(t, draft.characterId, characterName(draft.characterId)) })}
        </Typography>
        <Button size="small" variant="outlined" onClick={onCommit} sx={{ fontSize: 11, py: 0.25 }}>
          {t("materiaLoadouts.commitEdits")}
        </Button>
      </Stack>
      <Box>
        {weaponName && (
          <Typography variant="caption" sx={{ fontSize: 11, opacity: 0.4, display: "block", mb: 0.5 }}>
            {weaponName}
          </Typography>
        )}
        <MateriaBar
          container="weapon"
          label={t("materiaLoadouts.weapon")}
          options={equipmentOptions.materia}
          slotInfo={draft.weaponInfo}
          slots={draft.weaponMateria}
          onChange={(slot, opt) => onDraftChange("weapon", slot, opt)}
        />
      </Box>
      <Box>
        {armorName && (
          <Typography variant="caption" sx={{ fontSize: 11, opacity: 0.4, display: "block", mb: 0.5 }}>
            {armorName}
          </Typography>
        )}
        <MateriaBar
          container="armor"
          label={t("materiaLoadouts.armor")}
          options={equipmentOptions.materia}
          slotInfo={draft.armorInfo}
          slots={draft.armorMateria}
          onChange={(slot, opt) => onDraftChange("armor", slot, opt)}
        />
      </Box>
    </Stack>
  );
}

function withInclude(recipe: CharacterLoadoutRecipe, include: LoadoutFieldSelection): CharacterLoadoutRecipe {
  return {
    ...recipe,
    include: normalizeInclude(include),
  };
}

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
  if (!resource || typeof resource === "string" || Array.isArray(resource)) {
    return [];
  }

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
