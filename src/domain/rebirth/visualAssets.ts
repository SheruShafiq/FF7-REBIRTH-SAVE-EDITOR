import { assetPath } from "../../core/assets";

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
  return {
    id,
    label,
    portrait: assetPath(`game-assets/characters/portraits/${id}.png`),
    render: assetPath(`game-assets/characters/renders/${id}.png`),
  };
}

function section(id: string): SectionVisual {
  const art = assetPath(`game-assets/sections/${id}.png`);

  return {
    art,
    icon: assetPath(`game-assets/section-icons/${id}.png`),
  };
}
