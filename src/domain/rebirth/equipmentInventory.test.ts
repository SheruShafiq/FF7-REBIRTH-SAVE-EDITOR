import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  resolveEquipmentTypeIndex,
  scanEquipmentInventory,
  weaponOwnerCharacterId,
} from "./equipmentInventory";
import { weaponList } from "./resource";
import {
  CHARACTER_ACCESSORY_OFFSET,
  CHARACTER_ARMOR_OFFSET,
  CHARACTER_COUNT,
  CHARACTER_WEAPON_OFFSET,
  EMPTY_SLOT,
  characterOffset,
} from "./saveLayout";

const fixturePath = path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav");

function fixtureView(): DataView {
  const buffer = readFileSync(fixturePath);

  return new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
}

describe("equipmentInventory", () => {
  it("resolves character equipment instance IDs to item type indices", () => {
    const dataView = fixtureView();

    // Cloud: weapon instance 0x493e1 -> Buster Sword 0x3e9, armor 0x186a2 -> Metal Bracer.
    const weaponInstance = dataView.getUint32(characterOffset(0, CHARACTER_WEAPON_OFFSET), true);
    const armorInstance = dataView.getUint32(characterOffset(0, CHARACTER_ARMOR_OFFSET), true);

    expect(resolveEquipmentTypeIndex(dataView, "weapon", weaponInstance)).toBe(0x3e9);
    expect(resolveEquipmentTypeIndex(dataView, "item", armorInstance)).toBe(0x7d0);

    // The two ID spaces are genuinely different; treating one as the other is the bug
    // this module exists to prevent.
    expect(weaponInstance).not.toBe(0x3e9);
    expect(armorInstance).not.toBe(0x7d0);
  });

  it("returns undefined for an instance ID that is not in this save", () => {
    expect(resolveEquipmentTypeIndex(fixtureView(), "item", 0xdeadbeef)).toBeUndefined();
    expect(resolveEquipmentTypeIndex(fixtureView(), "item", EMPTY_SLOT)).toBeUndefined();
  });

  it("reads item rows as quantity-bearing stacks and weapon rows as single instances", () => {
    const dataView = fixtureView();
    const items = scanEquipmentInventory(dataView, "item");
    const metalBracer = items.find((row) => row.id === 0x186a2)!;

    // Three characters wear this row in the fixture, which is legal because it is a
    // stack of three, not one physical item.
    expect(metalBracer.typeIndex).toBe(0x7d0);
    expect(metalBracer.quantity).toBe(3);

    expect(scanEquipmentInventory(dataView, "weapon").every((row) => row.quantity === 1)).toBe(true);
  });

  it("never lets more characters equip an item row than its quantity allows", () => {
    const dataView = fixtureView();
    const rows = new Map(scanEquipmentInventory(dataView, "item").map((row) => [row.id, row]));
    const equipped = new Map<number, number>();

    for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
      for (const offset of [CHARACTER_ARMOR_OFFSET, CHARACTER_ACCESSORY_OFFSET]) {
        const id = dataView.getUint32(characterOffset(characterId, offset), true);

        if (id !== EMPTY_SLOT) {
          equipped.set(id, (equipped.get(id) ?? 0) + 1);
        }
      }
    }

    for (const [id, count] of equipped) {
      expect(count).toBeLessThanOrEqual(rows.get(id)!.quantity);
    }
  });

  it("maps every weapon type to exactly one owning character", () => {
    expect(weaponOwnerCharacterId(0x3e9)).toBe(0); // Buster Sword — Cloud
    expect(weaponOwnerCharacterId(0x3ef)).toBe(0); // Slipstream Saber — Cloud
    expect(weaponOwnerCharacterId(0x3f0)).toBe(1); // Gatling Gun — Barret
    expect(weaponOwnerCharacterId(0x3f7)).toBe(2); // Leather Gloves — Tifa
    expect(weaponOwnerCharacterId(0x3fe)).toBe(3); // Guard Stick — Aerith
    expect(weaponOwnerCharacterId(0x405)).toBe(4); // Mythril Collar — Red XIII
    expect(weaponOwnerCharacterId(0x40c)).toBe(5); // 4-Point Shuriken — Yuffie
    expect(weaponOwnerCharacterId(0x413)).toBe(6); // Yellow Megaphone — Cait Sith
    expect(weaponOwnerCharacterId(0x419)).toBe(6); // Gjallarhorn — Cait Sith
    expect(weaponOwnerCharacterId(0x41a)).toBe(8); // Masamune — Sephiroth
    expect(weaponOwnerCharacterId(0x41b)).toBe(7); // Buster Sword — Zack

    expect(weaponOwnerCharacterId(0x7d0)).toBeUndefined();
    expect(weaponOwnerCharacterId(0x3e8)).toBeUndefined();

    for (const weapon of weaponList) {
      expect(weaponOwnerCharacterId(weapon.index)).toBeDefined();
    }
  });

  it("agrees with who actually holds each weapon in the fixture", () => {
    const dataView = fixtureView();

    for (let characterId = 0; characterId < CHARACTER_COUNT; characterId += 1) {
      const instanceId = dataView.getUint32(characterOffset(characterId, CHARACTER_WEAPON_OFFSET), true);

      if (instanceId === EMPTY_SLOT) {
        continue;
      }

      const typeIndex = resolveEquipmentTypeIndex(dataView, "weapon", instanceId)!;

      expect(weaponOwnerCharacterId(typeIndex)).toBe(characterId);
    }
  });
});
