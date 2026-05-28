import AddIcon from "@mui/icons-material/Add";
import DownloadIcon from "@mui/icons-material/Download";
import SaveIcon from "@mui/icons-material/Save";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";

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
import { characterName, materiaName, normalizeInclude } from "../domain/rebirth/materiaLoadouts";
import { playSfx } from "../sfx";

const EMPTY = 0xffffffff;
const SLOT_COUNT = 8;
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
  const [profiles, setProfiles] = useState<MateriaLoadoutProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>("");
  const [sourceCharacterId, setSourceCharacterId] = useState(0);
  const [targets, setTargets] = useState<number[]>([0]);
  const [include, setInclude] = useState<LoadoutFieldSelection>(defaultInclude);
  const [profileName, setProfileName] = useState("New Materia Loadout");
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<string>("");
  const [messageSeverity, setMessageSeverity] = useState<MessageSeverity>("success");
  const [applyPlan, setApplyPlan] = useState<LoadoutApplyPlan | null>(null);
  const [pendingImport, setPendingImport] = useState<MateriaLoadoutProfile[] | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, LoadoutConflictResolution>>({});
  const [inventoryRevision, setInventoryRevision] = useState(0);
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
  const currentBuild = editor.getCharacterLoadout(sourceCharacterId);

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
        setMessage(error instanceof Error ? error.message : "Unable to load materia loadout profiles.");
        setLoaded(true);
      });

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) {
      return;
    }

    void saveMateriaLoadoutProfiles(profiles).catch((error) => {
      setMessageSeverity("error");
      setMessage(error instanceof Error ? error.message : "Unable to save materia loadout profiles.");
    });
  }, [loaded, profiles]);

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
      setMessage(`Updated ${profileName || activeProfile.name}.`);
      playSfx("confirm");
      return;
    }

    const profile: MateriaLoadoutProfile = {
      createdAt: now,
      id: crypto.randomUUID(),
      name: profileName || `${characterName(sourceCharacterId)} Loadout`,
      recipe,
      updatedAt: now,
    };

    setProfiles((current) => [profile, ...current]);
    setActiveProfileId(profile.id);
    setProfileName(profile.name);
    setMessageSeverity("success");
    setMessage(`Created ${profile.name}.`);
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

    setApplyPlan(plan);
    setResolutions(defaults);
    playSfx("modal_open");
  }

  function applyResolvedPlan(): void {
    if (!activeProfile || !applyPlan) {
      return;
    }

    const result = editor.applyLoadout(activeProfile, applyPlan.targets, resolutions);

    onChange();
    setInventoryRevision((current) => current + 1);
    setApplyPlan(null);
    setMessageSeverity("success");
    setMessage(`Applied loadout: ${result.applied} fields changed, ${result.created} materia created, ${result.skipped} skipped.`);
    playSfx("confirm");
  }

  async function handleImport(file: File): Promise<void> {
    try {
      const imported = parseProfilesImport(await file.text());

      if (!imported.length) {
        setMessageSeverity("warning");
        setMessage("No loadout profiles were found in that file.");
        playSfx("cancel");
        return;
      }

      setPendingImport(imported);
      setMessageSeverity("info");
      setMessage(`Previewing ${imported.length} profile${imported.length === 1 ? "" : "s"} for import.`);
      playSfx("modal_open");
    } catch (error) {
      setMessageSeverity("error");
      setMessage(error instanceof Error ? error.message : "Unable to import materia loadout profiles.");
      playSfx("cancel");
    }
  }

  function confirmImport(): void {
    if (!pendingImport) {
      return;
    }

    setProfiles((current) => [...pendingImport, ...current]);
    setActiveProfileId(pendingImport[0]?.id || activeProfileId);
    setPendingImport(null);
    setMessageSeverity("success");
    setMessage(`Imported ${pendingImport.length} profile${pendingImport.length === 1 ? "" : "s"}.`);
    playSfx("file_load");
  }

  return (
    <Stack spacing={2.5} className="materia-loadouts-panel">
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

      <Alert severity="info">
        Profiles are saved locally. Browser profiles can be lost when site data is cleared; desktop profiles live in the app data folder and can be removed during uninstall or manual cleanup.
      </Alert>

      {message && (
        <Alert severity={messageSeverity} onClose={() => setMessage("")}>
          {message}
        </Alert>
      )}

      <Box className="loadout-surface">
        <Stack direction={{ xs: "column", lg: "row" }} spacing={2}>
          <Stack spacing={1.5} sx={{ flex: "0 0 280px" }}>
            <Typography variant="subtitle2">Profiles</Typography>
            <Stack spacing={0.75}>
              {profiles.map((profile) => (
                <Button
                  key={profile.id}
                  variant={profile.id === activeProfile?.id ? "contained" : "outlined"}
                  onClick={() => handleProfileSelect(profile.id)}
                  sx={{ justifyContent: "flex-start" }}
                >
                  {profile.name}
                </Button>
              ))}
              {!profiles.length && (
                <Typography variant="body2" color="text.secondary">
                  Capture a character build to create your first profile.
                </Typography>
              )}
            </Stack>
            <Divider />
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
              <Button size="small" startIcon={<UploadFileIcon />} variant="outlined" onClick={() => importInputRef.current?.click()}>
                Import
              </Button>
              <Button size="small" startIcon={<DownloadIcon />} variant="outlined" disabled={!profiles.length} onClick={() => downloadProfilesJson(profiles)}>
                JSON
              </Button>
              <Button size="small" startIcon={<DownloadIcon />} variant="outlined" disabled={!profiles.length} onClick={() => downloadProfilesCsv(profiles)}>
                CSV
              </Button>
            </Stack>
          </Stack>

          <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
              <TextField
                select
                size="small"
                label="Source character"
                value={sourceCharacterId}
                onChange={(event) => { playSfx("select"); setSourceCharacterId(Number(event.target.value)); }}
                sx={{ minWidth: 220 }}
              >
                {characters.map((character) => (
                  <MenuItem key={character.key} value={character.key}>
                    {character.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                label="Profile name"
                value={profileName}
                onChange={(event) => setProfileName(event.target.value)}
                sx={{ flex: 1 }}
              />
            </Stack>

            <IncludeControls include={include} onChange={setInclude} />

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <Button startIcon={<AddIcon />} variant="contained" onClick={() => captureProfile("new")}>
                Capture as New
              </Button>
              <Button startIcon={<SaveIcon />} variant="outlined" disabled={!activeProfile} onClick={() => captureProfile("update")}>
                Update Selected
              </Button>
            </Stack>

            <CurrentBuildPreview recipe={currentBuild} />
          </Stack>
        </Stack>
      </Box>

      {activeProfile && (
        <Box className="loadout-surface">
          <Stack spacing={2}>
            <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} sx={{ alignItems: { md: "center" } }}>
              <Box sx={{ flex: 1 }}>
                <Typography variant="subtitle2">Edit & Apply: {activeProfile.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  Only checked fields are applied. Empty materia slots clear the target slot.
                </Typography>
              </Box>
              <Button variant="contained" onClick={handleApplyRequest}>
                Apply to Targets
              </Button>
            </Stack>

            <TargetSelector characters={characters} targets={targets} onChange={setTargets} />

            <RecipeEditor
              equipmentOptions={equipmentOptions}
              profile={activeProfile}
              onRecipeChange={updateActiveProfile}
            />
          </Stack>
        </Box>
      )}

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
    </Stack>
  );
}

function IncludeControls({ include, onChange }: { include: LoadoutFieldSelection; onChange: (include: LoadoutFieldSelection) => void }) {
  const normalized = normalizeInclude(include);

  function setFlag(key: keyof LoadoutFieldSelection, value: boolean): void {
    playSfx(value ? "toggle_on" : "toggle_off");
    onChange({ ...normalized, [key]: value });
  }

  function setSlot(container: LoadoutMateriaContainer, slot: number, value: boolean): void {
    const key = container === "weapon" ? "weaponMateriaSlots" : "armorMateriaSlots";
    const slots = [...(normalized[key] || Array.from({ length: SLOT_COUNT }, () => true))];

    slots[slot] = value;
    playSfx(value ? "toggle_on" : "toggle_off");
    onChange({ ...normalized, [key]: slots });
  }

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
        {[
          ["weapon", "Weapon"],
          ["armor", "Armor"],
          ["accessory", "Accessory"],
          ["summon", "Summon"],
          ["weaponMateria", "Weapon Materia"],
          ["armorMateria", "Armor Materia"],
        ].map(([key, label]) => (
          <FormControlLabel
            key={key}
            control={<Checkbox checked={Boolean(normalized[key as keyof LoadoutFieldSelection])} onChange={(event) => setFlag(key as keyof LoadoutFieldSelection, event.target.checked)} />}
            label={label}
          />
        ))}
      </Stack>
      {normalized.weaponMateria && (
        <SlotIncludeControls
          label="Weapon slots"
          slots={normalized.weaponMateriaSlots || []}
          onToggle={(slot, value) => setSlot("weapon", slot, value)}
        />
      )}
      {normalized.armorMateria && (
        <SlotIncludeControls
          label="Armor slots"
          slots={normalized.armorMateriaSlots || []}
          onToggle={(slot, value) => setSlot("armor", slot, value)}
        />
      )}
    </Stack>
  );
}

function SlotIncludeControls({ label, onToggle, slots }: { label: string; onToggle: (slot: number, value: boolean) => void; slots: boolean[] }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <ToggleButtonGroup size="small" value={slots.map((enabled, slot) => (enabled ? slot : -1)).filter((slot) => slot !== -1)}>
        {Array.from({ length: SLOT_COUNT }, (_, slot) => (
          <ToggleButton key={slot} value={slot} selected={slots[slot] ?? true} onClick={() => onToggle(slot, !(slots[slot] ?? true))}>
            {slot + 1}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Stack>
  );
}

function CurrentBuildPreview({ recipe }: { recipe: CharacterLoadoutRecipe }) {
  const filledWeapon = recipe.weaponMateria.filter((slot) => slot.materiaId !== EMPTY).length;
  const filledArmor = recipe.armorMateria.filter((slot) => slot.materiaId !== EMPTY).length;

  return (
    <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
      <Chip label={`Weapon materia ${filledWeapon}/8`} />
      <Chip label={`Armor materia ${filledArmor}/8`} />
      <Chip label={`Summon ${recipe.summon === EMPTY ? "-" : recipe.summon}`} />
    </Stack>
  );
}

function TargetSelector({ characters, targets, onChange }: { characters: Option[]; targets: number[]; onChange: (targets: number[]) => void }) {
  function toggle(characterId: number): void {
    const next = targets.includes(characterId)
      ? targets.filter((target) => target !== characterId)
      : [...targets, characterId].sort((a, b) => a - b);

    playSfx(next.includes(characterId) ? "toggle_on" : "toggle_off");
    onChange(next);
  }

  return (
    <Stack spacing={1}>
      <Typography variant="body2" color="text.secondary">Targets</Typography>
      <ToggleButtonGroup size="small" value={targets}>
        {characters.map((character) => (
          <ToggleButton key={character.key} value={character.key} selected={targets.includes(character.key)} onClick={() => toggle(character.key)}>
            {character.label.replace(" Strife", "").replace(" Wallace", "").replace(" Gainsborough", "").replace(" Kisaragi", "")}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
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
  const recipe = normalizeRecipe(profile.recipe);

  function setInclude(include: LoadoutFieldSelection): void {
    onRecipeChange((current) => ({ ...current, include: normalizeInclude(include) }));
  }

  function setEquipment(field: "accessory" | "armor" | "summon" | "weapon", value: number): void {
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

  function setSlotInclude(container: LoadoutMateriaContainer, slot: number, value: boolean): void {
    onRecipeChange((current) => {
      const nextInclude = normalizeInclude(current.include);
      const key = container === "weapon" ? "weaponMateriaSlots" : "armorMateriaSlots";
      const slots = [...(nextInclude[key] || Array.from({ length: SLOT_COUNT }, () => true))];

      slots[slot] = value;

      return { ...current, include: { ...nextInclude, [key]: slots } };
    });
  }

  return (
    <Stack spacing={2}>
      <IncludeControls include={recipe.include} onChange={setInclude} />
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
        <OptionField disabled={!recipe.include.weapon} label="Weapon" options={equipmentOptions.weapons} value={recipe.weapon ?? EMPTY} onChange={(value) => setEquipment("weapon", value)} />
        <OptionField disabled={!recipe.include.armor} label="Armor" options={equipmentOptions.armors} value={recipe.armor ?? EMPTY} onChange={(value) => setEquipment("armor", value)} />
        <OptionField disabled={!recipe.include.accessory} label="Accessory" options={equipmentOptions.accessories} value={recipe.accessory ?? EMPTY} onChange={(value) => setEquipment("accessory", value)} />
        <OptionField disabled={!recipe.include.summon} label="Summon" options={equipmentOptions.summons} value={recipe.summon ?? EMPTY} onChange={(value) => setEquipment("summon", value)} />
      </Stack>
      <MateriaSlotGrid
        container="weapon"
        disabled={!recipe.include.weaponMateria}
        includeSlots={recipe.include.weaponMateriaSlots || []}
        options={equipmentOptions.materia}
        slots={recipe.weaponMateria}
        title="Weapon Materia"
        onChange={setMateria}
        onSlotIncludeChange={setSlotInclude}
      />
      <MateriaSlotGrid
        container="armor"
        disabled={!recipe.include.armorMateria}
        includeSlots={recipe.include.armorMateriaSlots || []}
        options={equipmentOptions.materia}
        slots={recipe.armorMateria}
        title="Armor Materia"
        onChange={setMateria}
        onSlotIncludeChange={setSlotInclude}
      />
    </Stack>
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

function MateriaSlotGrid({
  container,
  disabled,
  includeSlots,
  onChange,
  onSlotIncludeChange,
  options,
  slots,
  title,
}: {
  container: LoadoutMateriaContainer;
  disabled?: boolean;
  includeSlots: boolean[];
  onChange: (container: LoadoutMateriaContainer, slot: number, option: MateriaOption) => void;
  onSlotIncludeChange: (container: LoadoutMateriaContainer, slot: number, value: boolean) => void;
  options: MateriaOption[];
  slots: MateriaSlotRecipe[];
  title: string;
}) {
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">{title}</Typography>
      <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } }}>
        {normalizeSlots(slots, container).map((slot) => {
          const selected = options.find((option) => option.key === slot.materiaId) || options[0];
          const included = includeSlots[slot.slot] ?? true;

          return (
            <Stack key={`${container}-${slot.slot}`} direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
              <FormControlLabel
                control={<Checkbox checked={included} disabled={disabled} onChange={(event) => onSlotIncludeChange(container, slot.slot, event.target.checked)} />}
                label={`Slot ${slot.slot + 1}`}
                sx={{ flex: "0 0 92px", mr: 0 }}
              />
              <Autocomplete
                disabled={disabled || !included}
                getOptionLabel={(option) => option.label}
                isOptionEqualToValue={(a, b) => a.key === b.key}
                onChange={(_event, option) => option && onChange(container, slot.slot, option)}
                options={options}
                renderInput={(params) => <TextField {...params} label="Materia" />}
                size="small"
                sx={{ flex: 1, minWidth: 0 }}
                value={selected}
              />
            </Stack>
          );
        })}
      </Box>
    </Stack>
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
  const blocking = conflicts.filter((conflict) => conflict.severity === "blocking");
  const warnings = conflicts.filter((conflict) => conflict.severity === "warning");
  const passiveWarnings = warnings.filter((conflict) => conflict.type !== "overflow-capacity");
  const overflowWarnings = warnings.filter((conflict) => conflict.type === "overflow-capacity");

  function setOverflowResolution(conflictId: string, value: "continue" | "skip"): void {
    const next = { ...resolutions };

    if (value === "skip") {
      next[conflictId] = "skip";
    } else {
      delete next[conflictId];
    }

    setResolutions(next);
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Review Loadout Apply</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {passiveWarnings.length > 0 && (
            <Alert severity="warning">
              {passiveWarnings.map((warning) => warning.message).join(" ")}
            </Alert>
          )}
          {overflowWarnings.map((conflict) => (
            <Box key={conflict.id} sx={{ border: 1, borderColor: "warning.main", borderRadius: 1, p: 1.25 }}>
              <Typography variant="body2" sx={{ mb: 1 }}>
                {conflict.message}
              </Typography>
              <TextField
                select
                size="small"
                label="Overflow"
                value={resolutions[conflict.id] === "skip" ? "skip" : "continue"}
                onChange={(event) => setOverflowResolution(conflict.id, event.target.value as "continue" | "skip")}
                sx={{ minWidth: 190 }}
              >
                <MenuItem value="continue">Continue anyway</MenuItem>
                <MenuItem value="skip">Skip overflow slots</MenuItem>
              </TextField>
            </Box>
          ))}
          {blocking.map((conflict) => (
            <Box key={conflict.id} sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.25 }}>
              <Typography variant="body2" sx={{ mb: 1 }}>
                {conflict.message}
              </Typography>
              <TextField
                select
                size="small"
                label="Resolution"
                value={resolutions[conflict.id] || "best-match"}
                onChange={(event) => setResolutions({ ...resolutions, [conflict.id]: event.target.value as LoadoutConflictResolution })}
                sx={{ minWidth: 190 }}
              >
                <MenuItem value="best-match">Best match</MenuItem>
                <MenuItem value="auto-create">Auto create</MenuItem>
                <MenuItem value="replace">Replace / move exact</MenuItem>
                <MenuItem value="skip">Skip slot</MenuItem>
              </TextField>
            </Box>
          ))}
          {!conflicts.length && (
            <Alert severity="success">No conflicts detected. The loadout can be applied directly.</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={onApply}>Apply</Button>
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
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Review Loadout Import</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Alert severity="info">
            {profiles.length} profile{profiles.length === 1 ? "" : "s"} parsed successfully. Import adds them to the local profile library.
          </Alert>
          <Stack spacing={0.75}>
            {profiles.slice(0, 8).map((profile) => (
              <Typography key={profile.id} variant="body2">
                {profile.name}
              </Typography>
            ))}
            {profiles.length > 8 && (
              <Typography variant="body2" color="text.secondary">
                +{profiles.length - 8} more
              </Typography>
            )}
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={onConfirm}>Import</Button>
      </DialogActions>
    </Dialog>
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
