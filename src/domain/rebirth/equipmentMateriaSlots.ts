import type { LoadoutMateriaContainer } from "../../core/model";

export type MateriaSlotGroup = "L" | "S";

export interface EquipmentMateriaSlotInfo {
  displayPattern: string;
  equipmentIndex: number;
  groupPattern: MateriaSlotGroup[];
  linkedPairs: number;
  name: string;
  totalSlots: number;
  unlinkedSlots: number;
}

type EquipmentSlotRow = readonly [number, string, number, number, number, readonly MateriaSlotGroup[]];

// Derived from data/ff7_rebirth_materia_slot_data.json. Weapon rows represent fully upgraded weapon level 9 slot state.
const ARMOR_SLOT_ROWS: readonly EquipmentSlotRow[] = [
  [0x7d0, "Metal Bracer", 1, 0, 1, ["S"]],
  [0x7d1, "Leather Bangle", 1, 0, 1, ["S"]],
  [0x7d4, "Copper Bracer", 2, 0, 2, ["S", "S"]],
  [0x7d5, "Hunter's Bangle", 2, 0, 2, ["S", "S"]],
  [0x7d6, "Bone Bracelet", 2, 0, 2, ["S", "S"]],
  [0x7d7, "Woodsprite Armlet", 2, 1, 0, ["L"]],
  [0x7d8, "Enhanced Copper Bracer", 2, 0, 2, ["S", "S"]],
  [0x7d9, "Enhanced Hunter's Bangle", 2, 0, 2, ["S", "S"]],
  [0x7da, "Enhanced Bone Bracelet", 2, 0, 2, ["S", "S"]],
  [0x7db, "Enhanced Woodsprite Armlet", 2, 1, 0, ["L"]],
  [0x7dd, "Owl Bracer", 2, 1, 0, ["L"]],
  [0x7de, "Beastman Armband", 2, 0, 2, ["S", "S"]],
  [0x7e4, "Sailor's Bracer", 3, 0, 3, ["S", "S", "S"]],
  [0x7e5, "Elphadunk Bangle", 2, 1, 0, ["L"]],
  [0x7e6, "Wisefox Bracelet", 2, 1, 0, ["L"]],
  [0x7e7, "Gold Coral Armlet", 4, 1, 2, ["L", "S", "S"]],
  [0x7e8, "Enhanced Sailor's Bracer", 3, 0, 3, ["S", "S", "S"]],
  [0x7e9, "Enhanced Elphadunk Bangle", 2, 1, 0, ["L"]],
  [0x7ea, "Enhanced Wisefox Bracelet", 2, 1, 0, ["L"]],
  [0x7eb, "Enhanced Gold Coral Armlet", 4, 1, 2, ["L", "S", "S"]],
  [0x7ed, "Queensguard Bangle", 2, 1, 0, ["L"]],
  [0x7f4, "Fortress Bracer", 2, 1, 0, ["L"]],
  [0x7f5, "Abyssal Bangle", 3, 1, 1, ["L", "S"]],
  [0x7f6, "Oldebeast Bracelet", 3, 1, 1, ["L", "S"]],
  [0x7f7, "Beguiling Armlet", 4, 1, 2, ["L", "S", "S"]],
  [0x7f8, "Enhanced Fortress Bracer", 2, 1, 0, ["L"]],
  [0x7f9, "Enhanced Abyssal Bangle", 3, 1, 1, ["L", "S"]],
  [0x7fa, "Enhanced Oldebeast Bracelet", 3, 1, 1, ["L", "S"]],
  [0x7fb, "Enhanced Beguiling Armlet", 4, 1, 2, ["L", "S", "S"]],
  [0x7fe, "Swallowsong Bracer", 3, 1, 1, ["L", "S"]],
  [0x7ff, "Illusionist's Armband", 2, 1, 0, ["L"]],
  [0x804, "Crucible Bracer", 4, 0, 4, ["S", "S", "S", "S"]],
  [0x805, "Outlaw Bangle", 4, 1, 2, ["L", "S", "S"]],
  [0x806, "Crocodile Bracelet", 4, 1, 2, ["L", "S", "S"]],
  [0x807, "Witch's Armlet", 5, 1, 3, ["L", "S", "S", "S"]],
  [0x808, "Enhanced Crucible Bracer", 4, 0, 4, ["S", "S", "S", "S"]],
  [0x809, "Enhanced Outlaw Bangle", 4, 1, 2, ["L", "S", "S"]],
  [0x80a, "Enhanced Crocodile Bracelet", 4, 1, 2, ["L", "S", "S"]],
  [0x80b, "Enhanced Witch's Armlet", 5, 1, 3, ["L", "S", "S", "S"]],
  [0x80c, "Sage Armband", 3, 0, 3, ["S", "S", "S"]],
  [0x80d, "Big Horn Bracelet", 3, 1, 1, ["L", "S"]],
  [0x814, "Commander's Bracer", 4, 0, 4, ["S", "S", "S", "S"]],
  [0x815, "Road Warrior Bangle", 4, 1, 2, ["L", "S", "S"]],
  [0x816, "Snailshell Bracelet", 4, 1, 2, ["L", "S", "S"]],
  [0x817, "Spirithound Armlet", 6, 2, 2, ["L", "L", "S", "S"]],
  [0x818, "Enhanced Commander's Bracer", 4, 0, 4, ["S", "S", "S", "S"]],
  [0x819, "Enhanced Road Warrior Bangle", 4, 1, 2, ["L", "S", "S"]],
  [0x81a, "Enhanced Snailshell Bracelet", 4, 1, 2, ["L", "S", "S"]],
  [0x81b, "Enhanced Spirithound Armlet", 6, 2, 2, ["L", "L", "S", "S"]],
  [0x81d, "Backbone Bracelet", 5, 2, 1, ["L", "L", "S"]],
  [0x81e, "Celestial Bangle", 6, 1, 4, ["L", "S", "S", "S", "S"]],
  [0x824, "Resplendent Bracer", 5, 2, 1, ["L", "L", "S"]],
  [0x825, "Garm Bangle", 5, 2, 1, ["L", "L", "S"]],
  [0x826, "Varvados Bracelet", 5, 2, 1, ["L", "L", "S"]],
  [0x827, "Yggdrasil Armlet", 6, 3, 0, ["L", "L", "L"]],
  [0x828, "Enhanced Resplendent Bracer", 5, 2, 1, ["L", "L", "S"]],
  [0x829, "Enhanced Garm Bangle", 5, 2, 1, ["L", "L", "S"]],
  [0x82a, "Enhanced Varvados Bracelet", 5, 2, 1, ["L", "L", "S"]],
  [0x82b, "Enhanced Yggdrasil Armlet", 6, 3, 0, ["L", "L", "L"]],
  [0x82d, "Valkyrian Bangle", 6, 3, 0, ["L", "L", "L"]],
  [0x82e, "Hades Armlet", 7, 3, 1, ["L", "L", "L", "S"]],
  [0x834, "Cetran Bracer", 8, 4, 0, ["L", "L", "L", "L"]],
  [0x835, "Cetran Bangle", 0, 0, 0, []],
  [0x836, "Cetran Armband", 0, 0, 0, []],
  [0x837, "Cetran Armlet", 8, 4, 0, ["L", "L", "L", "L"]],
  [0x838, "Chocobo Armband", 2, 1, 0, ["L"]],
  [0x839, "Midgar Bangle Mk. II", 1, 0, 1, ["S"]],
  [0x83a, "Orchid Bracelet", 3, 1, 1, ["L", "S"]],
];

const WEAPON_SLOT_ROWS: readonly EquipmentSlotRow[] = [
  [0x3e9, "Buster Sword", 6, 3, 0, ["L", "L", "L"]],
  [0x3ea, "Sleek Saber", 6, 3, 0, ["L", "L", "L"]],
  [0x3eb, "Rune Blade", 6, 3, 0, ["L", "L", "L"]],
  [0x3ec, "Umbral Blade", 6, 3, 0, ["L", "L", "L"]],
  [0x3ed, "Crystal Sword", 6, 3, 0, ["L", "L", "L"]],
  [0x3ee, "Igneous Saber", 6, 3, 0, ["L", "L", "L"]],
  [0x3ef, "Slipstream Saber", 6, 3, 0, ["L", "L", "L"]],
  [0x3f0, "Gatling Gun", 6, 3, 0, ["L", "L", "L"]],
  [0x3f1, "Hi-Caliber Rifle", 6, 3, 0, ["L", "L", "L"]],
  [0x3f2, "Barrage Blaster", 6, 3, 0, ["L", "L", "L"]],
  [0x3f3, "Vulcan Cannon", 6, 3, 0, ["L", "L", "L"]],
  [0x3f4, "Fafnir Rifle", 6, 3, 0, ["L", "L", "L"]],
  [0x3f5, "Calamitous Bazooka", 6, 3, 0, ["L", "L", "L"]],
  [0x3f6, "Battle Cry", 6, 3, 0, ["L", "L", "L"]],
  [0x3f7, "Leather Gloves", 6, 3, 0, ["L", "L", "L"]],
  [0x3f8, "Sylph Gloves", 6, 3, 0, ["L", "L", "L"]],
  [0x3f9, "Kaiser Knuckles", 6, 3, 0, ["L", "L", "L"]],
  [0x3fa, "Dragon Claws", 6, 3, 0, ["L", "L", "L"]],
  [0x3fb, "Tiger Fangs", 6, 3, 0, ["L", "L", "L"]],
  [0x3fc, "Crystal Gloves", 6, 3, 0, ["L", "L", "L"]],
  [0x3fd, "Járngreipr", 6, 3, 0, ["L", "L", "L"]],
  [0x3fe, "Guard Stick", 6, 3, 0, ["L", "L", "L"]],
  [0x3ff, "Timeless Rod", 6, 3, 0, ["L", "L", "L"]],
  [0x400, "Empress's Scepter", 6, 3, 0, ["L", "L", "L"]],
  [0x401, "Wizard's Rod", 6, 3, 0, ["L", "L", "L"]],
  [0x402, "Ceremonial Staff", 6, 3, 0, ["L", "L", "L"]],
  [0x403, "Plumose Rod", 6, 3, 0, ["L", "L", "L"]],
  [0x404, "Gambanteinn", 6, 3, 0, ["L", "L", "L"]],
  [0x405, "Mythril Collar", 6, 3, 0, ["L", "L", "L"]],
  [0x406, "Renegade's Collar", 6, 3, 0, ["L", "L", "L"]],
  [0x407, "Silver Collar", 6, 3, 0, ["L", "L", "L"]],
  [0x408, "Amethyst Collar", 6, 3, 0, ["L", "L", "L"]],
  [0x409, "Golden Collar", 6, 3, 0, ["L", "L", "L"]],
  [0x40a, "Mystic Collar", 6, 3, 0, ["L", "L", "L"]],
  [0x40b, "Brísingamen", 6, 3, 0, ["L", "L", "L"]],
  [0x40c, "4-Point Shuriken", 6, 3, 0, ["L", "L", "L"]],
  [0x40d, "Savage Dagger", 6, 3, 0, ["L", "L", "L"]],
  [0x40e, "Twin Viper", 6, 3, 0, ["L", "L", "L"]],
  [0x40f, "Bird of Prey", 6, 3, 0, ["L", "L", "L"]],
  [0x410, "Crescent Sickle", 6, 3, 0, ["L", "L", "L"]],
  [0x411, "Crystalline Cross", 6, 3, 0, ["L", "L", "L"]],
  [0x412, "Fuma Shuriken", 6, 3, 0, ["L", "L", "L"]],
  [0x413, "Yellow Megaphone", 6, 3, 0, ["L", "L", "L"]],
  [0x414, "Iron Megaphone", 6, 3, 0, ["L", "L", "L"]],
  [0x415, "Red Megaphone", 6, 3, 0, ["L", "L", "L"]],
  [0x416, "Resounding Megaphone", 6, 3, 0, ["L", "L", "L"]],
  [0x417, "Crystal Megaphone", 6, 3, 0, ["L", "L", "L"]],
  [0x418, "Golden Megaphone", 6, 3, 0, ["L", "L", "L"]],
  [0x419, "Gjallarhorn", 6, 3, 0, ["L", "L", "L"]],
  [0x41b, "Buster Sword", 6, 3, 0, ["L", "L", "L"]],
];

const ARMOR_SLOT_INFO = rowsToMap(ARMOR_SLOT_ROWS);
const WEAPON_SLOT_INFO = rowsToMap(WEAPON_SLOT_ROWS);

export function getEquipmentMateriaSlotInfo(
  container: LoadoutMateriaContainer,
  equipmentIndex: number | undefined,
): EquipmentMateriaSlotInfo | undefined {
  if (equipmentIndex === undefined) {
    return undefined;
  }

  return container === "weapon"
    ? WEAPON_SLOT_INFO.get(equipmentIndex)
    : ARMOR_SLOT_INFO.get(equipmentIndex);
}

function rowsToMap(rows: readonly EquipmentSlotRow[]): Map<number, EquipmentMateriaSlotInfo> {
  return new Map(rows.map(([equipmentIndex, name, totalSlots, linkedPairs, unlinkedSlots, groupPattern]) => [
    equipmentIndex,
    {
      displayPattern: groupPattern.map((group) => (group === "L" ? "O-O" : "O")).join(" "),
      equipmentIndex,
      groupPattern: [...groupPattern],
      linkedPairs,
      name,
      totalSlots,
      unlinkedSlots,
    },
  ]));
}
