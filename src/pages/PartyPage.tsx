/**
 * Active Party editor — verified party writer. Equipment-screen style slot
 * cards with portraits, quick formations, reserve order, and guest support
 * (Zack/Sephiroth verified in game 2026-06-12).
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Chip, GameButton, PillHeader, SelectRow, SubHeader } from "../components/ui";
import {
  PARTY_CHAR_STATUS_ABSENT,
  PARTY_CHAR_STATUS_LOCKED,
  PARTY_FORMATION_ACTIVE_SLOTS,
  PARTY_FORMATION_EMPTY_ID,
  PARTY_FORMATION_PLAYABLE_IDS,
} from "../domain/rebirth/partyFormation";
import { getCharacterVisualByIndex } from "../domain/rebirth/inventoryVisualAssets";
import { useHints } from "../input/hints";
import { localizeCharacterName } from "../i18nUtils";
import { useSave } from "../providers/SaveProvider";
import { playSfx } from "../sfx";

export default function PartyPage() {
  const { t } = useTranslation();
  const { editor, notifyChange } = useSave();
  const [snapshotVersion, setSnapshotVersion] = useState(0);

  const snapshot = useMemo(() => {
    void snapshotVersion;
    return editor.getPartyFormation();
  }, [editor, snapshotVersion]);

  const characterNames = useMemo(() => {
    const resources = editor.getGameJson().resources?.partyCharacters;
    const names = new Map<number, string>();
    if (resources && typeof resources === "object" && !Array.isArray(resources)) {
      Object.entries(resources).forEach(([key, label]) => names.set(Number(key), String(label)));
    }
    return names;
  }, [editor]);

  useHints([
    { action: "navigate", label: t("hints.navigate", "Navigate") },
    { action: "adjust", label: t("hints.adjust", "Change member") },
    { action: "confirm", label: t("hints.confirm", "Confirm") },
  ]);

  const active = snapshot.active.slice(0, PARTY_FORMATION_ACTIVE_SLOTS);
  const reserve = snapshot.reserve;
  const experimentalMembers = active.filter((character) => (
    character !== PARTY_FORMATION_EMPTY_ID &&
    (character === 7 || character === 8 ||
      snapshot.status[character] === PARTY_CHAR_STATUS_LOCKED ||
      snapshot.status[character] === PARTY_CHAR_STATUS_ABSENT)
  ));

  const characterOptions = useMemo(
    () => [
      ...PARTY_FORMATION_PLAYABLE_IDS.map((id) => ({
        value: id,
        label: localizeCharacterName(t, id, characterNames.get(id)),
        icon: getCharacterVisualByIndex(id)?.src,
      })),
      { value: PARTY_FORMATION_EMPTY_ID, label: t("common.empty"), icon: undefined },
    ],
    [characterNames, t],
  );

  function characterLabel(character: number): string {
    if (character === PARTY_FORMATION_EMPTY_ID) return t("common.empty");
    return localizeCharacterName(t, character, characterNames.get(character));
  }

  function applyFormation(formation: number[]): void {
    editor.applyPartyFormation(formation);
    setSnapshotVersion((version) => version + 1);
    notifyChange();
    playSfx("select");
  }

  function handleSlotChange(slot: number, nextCharacter: number): void {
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
    <div className="rb-page">
      <div className="rb-page__head">
        <PillHeader>{t("sections.activeParty", "Active Party")}</PillHeader>
        <Chip tone="green">✓ {t("activeParty.verifiedWriter", "Verified party writer")}</Chip>
        <Chip tone="cyan">{t("activeParty.presetActive", { number: snapshot.presetIndex + 1 })}</Chip>
        <Chip tone="gold">{t("activeParty.leader", { name: characterLabel(active[0]) })}</Chip>
      </div>

      {experimentalMembers.length > 0 && (
        <p className="rb-muted" style={{ margin: "0 0 12px", fontSize: 12.5 }}>
          ⚗ {t("activeParty.guestNotice", { names: experimentalMembers.map(characterLabel).join(", ") })}
        </p>
      )}

      <SubHeader>{t("activeParty.activeSlots")}</SubHeader>
      <div className="rb-grid" style={{ marginBottom: 16 }}>
        {Array.from({ length: PARTY_FORMATION_ACTIVE_SLOTS }, (_, slot) => {
          const character = active[slot] ?? PARTY_FORMATION_EMPTY_ID;
          const visual = character === PARTY_FORMATION_EMPTY_ID ? undefined : getCharacterVisualByIndex(character);
          const slotLabel = slot === 0 ? t("activeParty.leaderSlot", "Leader") : t("common.slot", { number: slot + 1 });

          return (
            <div key={slot} data-testid={`active-party-slot-${slot}`} className="rb-panel rb-panel--pad" style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ position: "relative", flexShrink: 0 }}>
                  {visual?.src ? (
                    <img
                      src={visual.src}
                      alt={characterLabel(character)}
                      style={{
                        width: 72,
                        height: 72,
                        borderRadius: "50%",
                        objectFit: "cover",
                        border: slot === 0 ? "2px solid var(--rb-gold)" : "2px solid rgba(140,185,240,0.5)",
                        boxShadow: slot === 0 ? "0 0 18px rgba(216,181,84,0.45)" : "0 0 14px rgba(40,110,220,0.4)",
                      }}
                    />
                  ) : (
                    <span
                      className="rb-list-row__icon--placeholder"
                      style={{ width: 72, height: 72, fontSize: 22 }}
                    >
                      ◇
                    </span>
                  )}
                  {slot === 0 && <span className="rb-party-card__leader" style={{ top: -4, left: -6 }}>{t("home.leader", "Leader")}</span>}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="rb-faint" style={{ fontSize: 10.5, letterSpacing: "0.1em", textTransform: "uppercase" }}>{slotLabel}</div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{characterLabel(character)}</div>
                </div>
              </div>

              <SelectRow
                label={slotLabel}
                value={character}
                options={characterOptions.filter((option) => !(slot === 0 && option.value === PARTY_FORMATION_EMPTY_ID))}
                description={slot === 0
                  ? t("activeParty.leaderDesc", "The leader loads first and is controlled in the field.")
                  : t("activeParty.slotDesc", "Any playable character, including Zack and Sephiroth guests.")}
                onChange={(next) => handleSlotChange(slot, next)}
              />
            </div>
          );
        })}
      </div>

      <SubHeader>{t("activeParty.quickFormations", "Quick Formations")}</SubHeader>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <GameButton size="sm" description={t("activeParty.twoMemberDesc", "Keep the first two slots, clear the third")} onClick={() => applyFormation([active[0] ?? 0, active[1] ?? 1, PARTY_FORMATION_EMPTY_ID])}>
          {t("activeParty.twoMember", "Two-member")}
        </GameButton>
        <GameButton size="sm" description={t("activeParty.soloDesc", "Leader only — verified to load and fight")} onClick={() => applyFormation([active[0] ?? 0, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID])}>
          {t("activeParty.solo", "Solo leader")}
        </GameButton>
        <GameButton size="sm" description={t("activeParty.storySafeDesc", "Cloud / Barret / Tifa — the default story trio")} onClick={() => applyFormation([0, 1, 2])}>
          {t("activeParty.storySafe", "Story-safe")}
        </GameButton>
        <GameButton size="sm" variant="warn" description={t("activeParty.guestPairDesc", "Zack + Sephiroth guests with your current leader")} onClick={() => applyFormation([7, 8, active[0] === 7 || active[0] === 8 ? 0 : active[0]])}>
          {t("activeParty.guestPair", "Guest pair")}
        </GameButton>
      </div>

      <SubHeader>{t("activeParty.reserveOrder")}</SubHeader>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
        {reserve.length > 0 ? (
          reserve.map((character) => {
            const visual = getCharacterVisualByIndex(character);
            return (
              <span key={character} className="rb-chip" style={{ height: 30, gap: 8 }}>
                {visual?.src && <img src={visual.src} alt="" style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "cover" }} />}
                {characterLabel(character)}
              </span>
            );
          })
        ) : (
          <span className="rb-faint" style={{ fontSize: 12 }}>{t("activeParty.noReserveData")}</span>
        )}
      </div>

      <SubHeader>{t("activeParty.specialCharacters", "Special Characters")}</SubHeader>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <Chip tone="green">✓ Zack</Chip>
        <Chip tone="green">✓ Sephiroth</Chip>
        <span className="rb-muted" style={{ fontSize: 12 }}>
          {t("activeParty.backupHint", "Keep a backup before saving unusual guest formations.")}
        </span>
      </div>
    </div>
  );
}
