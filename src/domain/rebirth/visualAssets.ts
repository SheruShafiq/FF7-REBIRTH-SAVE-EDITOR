import { assetPath } from "../../core/assets";
import { importedVisualAssetManifest } from "./importedVisualAssetManifest";

export interface CharacterVisual {
  id: string;
  label: string;
  portrait: string;
  render: string;
}

export interface SectionVisual {
  art: string;
  icon: string;
}

export const partyMembers: CharacterVisual[] = [
  character("cloud", "Cloud"),
  character("aerith", "Aerith"),
  character("tifa", "Tifa"),
  character("barret", "Barret"),
  character("red-xiii", "Red XIII"),
  character("yuffie", "Yuffie"),
  character("cait-sith", "Cait Sith"),
];

export const heroMembers: CharacterVisual[] = [
  character("cloud", "Cloud"),
  character("tifa", "Tifa"),
  character("aerith", "Aerith"),
];

export const sectionVisuals: Record<string, SectionVisual> = {
  "active-party": section("party"),
  "challenges": section("challenges"),
  "enemy-intel": section("enemy-intel"),
  "events": section("events"),
  "experimental-progress": section("experimental-progress"),
  "general": section("general"),
  "inventory": section("inventory"),
  "item-transmuter": section("item-transmuter"),
  "materia": section("materia"),
  "mini-games": section("mini-games"),
  "party": section("party"),
  "weapons": section("weapons"),
};

export function getSectionVisual(sectionId: string): SectionVisual | undefined {
  return sectionVisuals[sectionId];
}

function character(id: string, label: string): CharacterVisual {
  const imported = importedVisualAssetManifest.characters[id];

  return {
    id,
    label,
    portrait: visualAssetPath(imported?.portrait || `characters/portraits/${id}.png`),
    render: visualAssetPath(imported?.render || `characters/renders/${id}.png`),
  };
}

function section(id: string): SectionVisual {
  const imported = importedVisualAssetManifest.sections[id];
  const art = visualAssetPath(imported?.art || `sections/${id}.png`);

  return {
    art,
    icon: visualAssetPath(imported?.icon || `section-icons/${id}.png`),
  };
}

function visualAssetPath(path: string): string {
  return assetPath(`game-assets/${path}`);
}
