import GroupIcon from "@mui/icons-material/Group";
import ScienceIcon from "@mui/icons-material/Science";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import {
  PARTY_CHAR_STATUS_ABSENT,
  PARTY_CHAR_STATUS_LOCKED,
  PARTY_FORMATION_ACTIVE_SLOTS,
  PARTY_FORMATION_EMPTY_ID,
  PARTY_FORMATION_PLAYABLE_IDS,
} from "../domain/rebirth/partyFormation";
import { getCharacterVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";
import { localizeCharacterName } from "../i18nUtils";
import { playSfx } from "../sfx";

interface ActivePartyPanelProps {
  editor: RebirthSaveEditor;
  onChange: () => void;
}

export function ActivePartyPanel({ editor, onChange }: ActivePartyPanelProps) {
  const { t } = useTranslation();
  const [snapshotVersion, setSnapshotVersion] = useState(0);
  const snapshot = useMemo(() => {
    void snapshotVersion;
    return editor.getPartyFormation();
  }, [editor, snapshotVersion]);
  const characterNames = useMemo(() => {
    const resources = editor.getGameJson().resources?.partyCharacters;
    const names = new Map<number, string>();

    if (resources && typeof resources === "object" && !Array.isArray(resources)) {
      Object.entries(resources).forEach(([key, label]) => {
        names.set(Number(key), String(label));
      });
    }

    return names;
  }, [editor]);
  const characterOptions = useMemo(
    () => [
      ...PARTY_FORMATION_PLAYABLE_IDS.map((id) => ({
        id,
        label: localizeCharacterName(t, id, characterNames.get(id)),
      })),
      { id: PARTY_FORMATION_EMPTY_ID, label: t("common.empty") },
    ],
    [characterNames, t],
  );
  const active = snapshot.active.slice(0, PARTY_FORMATION_ACTIVE_SLOTS);
  const reserve = snapshot.reserve;
  const experimentalMembers = active.filter((character) => (
    character !== PARTY_FORMATION_EMPTY_ID &&
    (character === 7 || character === 8 ||
      snapshot.status[character] === PARTY_CHAR_STATUS_LOCKED ||
      snapshot.status[character] === PARTY_CHAR_STATUS_ABSENT)
  ));

  function refreshSnapshot(): void {
    setSnapshotVersion((version) => version + 1);
  }

  function applyFormation(formation: number[]): void {
    editor.applyPartyFormation(formation);
    refreshSnapshot();
    onChange();
    playSfx("select");
  }

  function handleSlotChange(slot: number, value: unknown): void {
    const nextCharacter = parseCharacterValue(value);
    const nextFormation = active.slice();

    if (nextCharacter === PARTY_FORMATION_EMPTY_ID) {
      for (let index = slot; index < nextFormation.length; index += 1) {
        nextFormation[index] = PARTY_FORMATION_EMPTY_ID;
      }
      applyFormation(nextFormation);
      return;
    }

    const previousCharacter = nextFormation[slot] ?? PARTY_FORMATION_EMPTY_ID;
    const duplicateSlot = nextFormation.findIndex((character, index) => index !== slot && character === nextCharacter);

    nextFormation[slot] = nextCharacter;
    if (duplicateSlot >= 0) {
      nextFormation[duplicateSlot] = previousCharacter;
    }

    applyFormation(nextFormation);
  }

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <GroupIcon fontSize="small" />
        <Typography variant="subtitle2">{t("activeParty.activeSlots")}</Typography>
        <Chip size="small" color="success" label="Verified party writer" variant="outlined" />
        <Chip size="small" color="primary" label={t("activeParty.leader", { name: characterLabel(active[0], characterNames, t) })} />
        <Chip size="small" label={t("activeParty.presetActive", { number: snapshot.presetIndex + 1 })} />
      </Stack>

      {experimentalMembers.length > 0 && (
        <Alert severity="info" icon={<ScienceIcon fontSize="small" />}>
          {t("activeParty.guestNotice", {
            names: experimentalMembers.map((character) => characterLabel(character, characterNames, t)).join(", "),
          })}
        </Alert>
      )}

      <Box
        sx={{
          border: "1px solid rgba(165, 231, 255, 0.18)",
          background: "linear-gradient(135deg, rgba(3, 24, 58, 0.58), rgba(0, 8, 24, 0.48))",
          p: { xs: 1.5, md: 2 },
        }}
      >
        <Typography variant="overline" sx={{ color: "primary.main", fontSize: 10, display: "block", mb: 1.5 }}>
          Formation Board
        </Typography>
        <Box
          sx={{
            display: "grid",
            gap: 1.5,
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          }}
        >
        {Array.from({ length: PARTY_FORMATION_ACTIVE_SLOTS }, (_, slot) => {
          const label = slot === 0 ? "Leader" : t("common.slot", { number: slot + 1 });
          const character = active[slot] ?? PARTY_FORMATION_EMPTY_ID;
          const visual = getActivePartyVisual(character);

          return (
            <Box
              key={label}
              data-testid={`active-party-slot-${slot}`}
              sx={{
                border: "1px solid rgba(165, 231, 255, 0.18)",
                background: "rgba(0, 8, 24, 0.36)",
                display: "grid",
                gap: 1.25,
                minWidth: 0,
                p: 1.5,
                minHeight: 174,
              }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
                <Avatar
                  src={visual?.src}
                  alt={character === PARTY_FORMATION_EMPTY_ID ? "" : characterLabel(character, characterNames, t)}
                  sx={{
                    bgcolor: "rgba(130, 244, 255, 0.08)",
                    border: "1px solid rgba(165, 231, 255, 0.32)",
                    height: 72,
                    width: 72,
                    boxShadow: slot === 0 ? "0 0 22px rgba(216, 189, 111, 0.22)" : "0 0 18px rgba(130, 244, 255, 0.12)",
                  }}
                >
                  <GroupIcon fontSize="small" />
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="overline" sx={{ color: "rgba(220, 245, 255, 0.48)", fontSize: 10 }}>
                    {label}
                  </Typography>
                  <Typography noWrap variant="body2">
                    {characterLabel(character, characterNames, t)}
                  </Typography>
                  {slot === 0 && <Chip size="small" color="secondary" label="Loads first" variant="outlined" sx={{ mt: 0.75 }} />}
                </Box>
              </Stack>

              <TextField
                select
                fullWidth
                label={label}
                size="small"
                value={character}
                onChange={(event) => handleSlotChange(slot, event.target.value)}
              >
                {characterOptions.map((option) => (
                  <MenuItem
                    key={option.id}
                    disabled={slot === 0 && option.id === PARTY_FORMATION_EMPTY_ID}
                    value={option.id}
                  >
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
          );
        })}
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1, mt: 2 }}>
          <Button size="small" variant="outlined" onClick={() => applyFormation([active[0] ?? 0, active[1] ?? 1, PARTY_FORMATION_EMPTY_ID])}>
            Two-member
          </Button>
          <Button size="small" variant="outlined" onClick={() => applyFormation([active[0] ?? 0, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID])}>
            Solo leader
          </Button>
          <Button size="small" variant="outlined" onClick={() => applyFormation([0, 1, 2])}>
            Story-safe
          </Button>
          <Button size="small" color="warning" variant="outlined" onClick={() => applyFormation([7, 8, active[0] === 7 || active[0] === 8 ? 0 : active[0]])}>
            Guest pair
          </Button>
        </Stack>
      </Box>

      <Box
        sx={{
          border: "1px solid rgba(165, 231, 255, 0.14)",
          background: "rgba(0, 8, 24, 0.28)",
          p: 1.5,
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Typography variant="overline" sx={{ color: "rgba(220, 245, 255, 0.48)", fontSize: 10 }}>
            {t("activeParty.reserveOrder")}
          </Typography>
          <Divider flexItem orientation="vertical" sx={{ borderColor: "rgba(165, 231, 255, 0.12)" }} />
          {reserve.length > 0 ? (
            reserve.map((character) => (
              <Chip
                key={character}
                size="small"
                avatar={<Avatar src={getActivePartyVisual(character)?.src} />}
                label={characterLabel(character, characterNames, t)}
              />
            ))
          ) : (
            <Typography variant="caption" color="text.secondary">
              {t("activeParty.noReserveData")}
            </Typography>
          )}
        </Stack>
      </Box>
      <Box
        sx={{
          border: "1px solid rgba(255, 180, 84, 0.18)",
          background: "rgba(120, 55, 0, 0.08)",
          p: 1.5,
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Typography variant="overline" sx={{ color: "rgba(255, 200, 100, 0.88)", fontSize: 10 }}>
            Special Characters
          </Typography>
          <Chip size="small" color="success" label="Zack verified" variant="outlined" />
          <Chip size="small" color="success" label="Sephiroth verified" variant="outlined" />
          <Typography variant="caption" color="text.secondary">
            Keep a backup before saving unusual guest formations.
          </Typography>
        </Stack>
      </Box>
    </Stack>
  );
}

function getActivePartyVisual(character: number): ReturnType<typeof getCharacterVisualByIndex> {
  return character === PARTY_FORMATION_EMPTY_ID ? undefined : getCharacterVisualByIndex(character);
}

function characterLabel(character: number, characterNames: Map<number, string>, t: ReturnType<typeof useTranslation>["t"]): string {
  if (character === PARTY_FORMATION_EMPTY_ID) {
    return t("common.empty");
  }

  return localizeCharacterName(t, character, characterNames.get(character));
}

function parseCharacterValue(value: unknown): number {
  if (typeof value === "number") {
    return value;
  }

  const raw = String(value).trim();
  const parsed = raw.startsWith("0x") ? Number.parseInt(raw.slice(2), 16) : Number(raw);

  return Number.isFinite(parsed) ? parsed : PARTY_FORMATION_EMPTY_ID;
}
