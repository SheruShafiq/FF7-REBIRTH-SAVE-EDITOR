/**
 * Active Party editor — verified party writer. Equipment-screen style slot
 * cards with portraits, quick formations, reserve order, and guest support
 * (Zack/Sephiroth verified in game 2026-06-12).
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { track } from "../analytics";
import { Badge, EmptyState, GameButton, Icons, PageHeader, Panel, SelectRow } from "../components/ui";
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
import { useToast } from "../providers/toastContext";
import { playSfx } from "../sfx";
import "./pages-a.css";

export default function PartyPage() {
  const { t } = useTranslation();
  const { editor, notifyChange, revision } = useSave();
  const toast = useToast();

  const snapshot = useMemo(() => {
    void revision; // global save revision: refresh when the save changes anywhere
    return editor.getPartyFormation();
  }, [editor, revision]);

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
    { action: "confirm", label: t("hints.confirm", "Confirm") },
    { action: "back", label: t("hints.overview", "Overview") },
  ]);

  const active = snapshot.active.slice(0, PARTY_FORMATION_ACTIVE_SLOTS);
  // Party mods let more than three fight; the editor writes the three slots the game has.
  const extraMembers = snapshot.active.slice(PARTY_FORMATION_ACTIVE_SLOTS)
    .filter((character) => character !== PARTY_FORMATION_EMPTY_ID);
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
    track("feature_used", { feature: "party_formation" });
    notifyChange();
    playSfx("select");
  }

  function handleSlotChange(slot: number, nextCharacter: number): void {
    const nextFormation = active.slice();

    if (nextCharacter === PARTY_FORMATION_EMPTY_ID) {
      // The game wants no gaps, so members behind an emptied slot move up.
      nextFormation.splice(slot, 1);
      nextFormation.push(PARTY_FORMATION_EMPTY_ID);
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
    if (duplicateSlot >= 0) {
      toast.info(previousCharacter === PARTY_FORMATION_EMPTY_ID
        ? t("activeParty.moved", { name: characterLabel(nextCharacter), slot: slot + 1 })
        : t("activeParty.swapped", { first: characterLabel(nextCharacter), second: characterLabel(previousCharacter) }));
    }
  }

  return (
    <div className="rb-page">
      <PageHeader
        title={t("sections.activeParty", "Active Party")}
        badges={(
          <>
            <Badge tone="success" icon={Icons.CircleCheck}>{t("activeParty.verifiedWriter", "Verified party writer")}</Badge>
            <Badge tone="info">{t("activeParty.presetActive", { number: snapshot.presetIndex + 1 })}</Badge>
            <Badge tone="gold" icon={Icons.Crown}>{t("activeParty.leader", { name: characterLabel(active[0]) })}</Badge>
          </>
        )}
      />

      {snapshot.storySplit && (
        <div className="rb-callout-box rb-callout-box--warning" role="note">
          <Icons.AlertTriangle size={16} aria-hidden />
          <span>{t("activeParty.storySplitNotice")}</span>
        </div>
      )}

      {extraMembers.length > 0 && (
        <div className="rb-callout-box rb-callout-box--warning" role="note">
          <Icons.AlertTriangle size={16} aria-hidden />
          <span>{t("activeParty.extraMembersNotice", { count: active.length + extraMembers.length, names: extraMembers.map(characterLabel).join(", ") })}</span>
        </div>
      )}

      {experimentalMembers.length > 0 && (
        <div className="rb-callout-box rb-callout-box--warning" role="note">
          <Icons.FlaskConical size={16} aria-hidden />
          <span>{t("activeParty.guestNotice", { names: experimentalMembers.map(characterLabel).join(", ") })}</span>
        </div>
      )}

      <Panel title={t("activeParty.activeSlots")} aside={`${active.filter((c) => c !== PARTY_FORMATION_EMPTY_ID).length} / ${PARTY_FORMATION_ACTIVE_SLOTS}`}>
        <div className="party-slots">
          {Array.from({ length: PARTY_FORMATION_ACTIVE_SLOTS }, (_, slot) => {
            const character = active[slot] ?? PARTY_FORMATION_EMPTY_ID;
            const visual = character === PARTY_FORMATION_EMPTY_ID ? undefined : getCharacterVisualByIndex(character);
            const slotLabel = slot === 0 ? t("activeParty.leaderSlot", "Leader") : t("common.slot", { number: slot + 1 });

            return (
              <div
                key={slot}
                data-testid={`active-party-slot-${slot}`}
                className={`party-slot${slot === 0 ? " party-slot--leader" : ""}`}
              >
                <div className="party-slot__top">
                  {visual?.src ? (
                    <img className="party-slot__portrait" src={visual.src} alt={characterLabel(character)} />
                  ) : (
                    <span className="party-slot__portrait party-slot__portrait--empty" aria-hidden>
                      <Icons.Users size={24} />
                    </span>
                  )}
                  <div className="party-slot__info">
                    <span className="party-slot__role">{t("common.slot", { number: slot + 1 })}</span>
                    <span className="party-slot__name">{characterLabel(character)}</span>
                    {slot === 0 && <Badge tone="gold" icon={Icons.Crown}>{t("home.leader", "Leader")}</Badge>}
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
      </Panel>

      <Panel title={t("activeParty.quickFormations", "Quick Formations")}>
        <div className="rb-cluster">
          <GameButton icon={Icons.Users} description={t("activeParty.twoMemberDesc", "Keep the first two slots, clear the third")} onClick={() => applyFormation([active[0] ?? 0, active[1] ?? 1, PARTY_FORMATION_EMPTY_ID])}>
            {t("activeParty.twoMember", "Two-member")}
          </GameButton>
          <GameButton icon={Icons.Crown} description={t("activeParty.soloDesc", "Leader only — verified to load and fight")} onClick={() => applyFormation([active[0] ?? 0, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID])}>
            {t("activeParty.solo", "Solo leader")}
          </GameButton>
          <GameButton icon={Icons.Swords} description={t("activeParty.storySafeDesc", "Cloud / Barret / Tifa — the default story trio")} onClick={() => applyFormation([0, 1, 2])}>
            {t("activeParty.storySafe", "Story-safe")}
          </GameButton>
          <GameButton variant="warn" icon={Icons.FlaskConical} description={t("activeParty.guestPairDesc", "Zack + Sephiroth guests with your current leader")} onClick={() => applyFormation([7, 8, active[0] === 7 || active[0] === 8 ? 0 : active[0]])}>
            {t("activeParty.guestPair", "Guest pair")}
          </GameButton>
        </div>
      </Panel>

      <Panel title={t("activeParty.reserveOrder")} aside={reserve.length > 0 ? String(reserve.length) : undefined}>
        {reserve.length > 0 ? (
          <div className="party-reserve">
            {reserve.map((character, index) => {
              const visual = getCharacterVisualByIndex(character);
              return (
                <span key={character} className="party-reserve__item">
                  <span className="party-reserve__order">{index + 1}</span>
                  {visual?.src && <img src={visual.src} alt="" />}
                  {characterLabel(character)}
                </span>
              );
            })}
          </div>
        ) : (
          <EmptyState icon={Icons.Users} title={t("activeParty.noReserveData")} />
        )}
      </Panel>

      <Panel title={t("activeParty.specialCharacters", "Special Characters")}>
        <div className="rb-cluster">
          <Badge tone="success" icon={Icons.Check}>{characterLabel(7)}</Badge>
          <Badge tone="success" icon={Icons.Check}>{characterLabel(8)}</Badge>
        </div>
        <p className="rb-note">{t("activeParty.backupHint", "Keep a backup before saving unusual guest formations.")}</p>
      </Panel>
    </div>
  );
}
