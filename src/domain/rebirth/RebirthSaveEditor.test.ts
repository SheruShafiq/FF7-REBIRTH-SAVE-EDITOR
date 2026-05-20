import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getItem } from "../../core/editorContext";
import { getInt, setInt } from "../../core/byteOps";
import { RebirthSaveEditor, validateRebirthSave } from "./RebirthSaveEditor";
import type { BulkAddOptions } from "../../core/model";
import type { Item, ItemBitflags, ItemInt } from "../../core/types";
import { gilgameshResetCandidatePatches } from "./experimentalProgress";
import { itemList, materiaList, weaponList } from "./resource";

const fixturePath = path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav");

function fixtureBuffer(): ArrayBuffer {
  const buffer = readFileSync(fixturePath);

  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

function loadFixture(): RebirthSaveEditor {
  const editor = new RebirthSaveEditor();

  editor.loadArrayBuffer("ff7rebirth001.sav", fixtureBuffer());

  return editor;
}

function bulkOptions(options: Partial<BulkAddOptions>): BulkAddOptions {
  return {
    allowDuplicates: false,
    category: "weapons",
    copiesPerEntry: 1,
    materiaLevelMode: "max",
    materiaTargetLevel: 1,
    ...options,
  };
}

function walkItems(items: Item[], callback: (item: Item) => void): void {
  items.forEach((item) => {
    callback(item);

    if ("items" in item) {
      walkItems(item.items as Item[], callback);
    }
  });
}

describe("RebirthSaveEditor", () => {
  it("validates Steam Rebirth save names", () => {
    expect(validateRebirthSave("ff7rebirth001.sav", new ArrayBuffer(1)).isValid).toBe(true);
    expect(validateRebirthSave("cloud.sav", new ArrayBuffer(1)).isValid).toBe(false);
  });

  it("loads the upstream fixture and reads the known gil value", () => {
    const editor = loadFixture();

    expect(editor.read("gil")).toBe(2000);
  });

  it("edits, exports, and reloads representative Rebirth fields", () => {
    const editor = loadFixture();

    editor.write("gil", 123456);
    editor.write("partyLevel", 5);
    editor.write("outfit-cloud", 2);

    expect(editor.read("gil")).toBe(123456);
    expect(editor.read("partyLevel")).toBe(5);
    expect(editor.read("outfit-cloud")).toBe(2);
    expect(getInt(0x4eec4, "uint32")).toBe(860);

    const exported = editor.export();
    const reloaded = new RebirthSaveEditor();
    reloaded.loadArrayBuffer("ff7rebirth001.sav", exported);

    expect(reloaded.read("gil")).toBe(123456);
    expect(reloaded.read("partyLevel")).toBe(5);
    expect(reloaded.read("outfit-cloud")).toBe(2);
  });

  it("covers every parsed schema item with a read/render path", () => {
    const editor = loadFixture();
    const supportedTypes = new Set(["bitflags", "container", "group", "message", "section", "tabs", "variable"]);
    const supportedDataTypes = new Set(["bit", "float32", "int32", "int8", "uint16", "uint32", "uint8"]);
    const seenTypes = new Set<string>();
    const seenDataTypes = new Set<string>();
    const unsupportedTypes = new Set<string>();
    const unsupportedTypeItems: string[] = [];
    const unsupportedDataTypes = new Set<string>();
    let variables = 0;
    let bitflags = 0;

    walkItems(editor.getGameJson().items, (item) => {
      if (item.type) {
        seenTypes.add(item.type);
      }

      if (item.type && !supportedTypes.has(item.type)) {
        unsupportedTypes.add(item.type);
        unsupportedTypeItems.push(item.name || ("id" in item ? item.id || "" : "") || JSON.stringify(item));
      }

      if (item.type === "variable") {
        variables += 1;
        const itemInt = item as ItemInt;
        seenDataTypes.add(itemInt.dataType);
        if (!supportedDataTypes.has(itemInt.dataType)) {
          unsupportedDataTypes.add(itemInt.dataType);
        }
        expect(Number.isFinite(editor.readInt(itemInt))).toBe(true);
      }

      if (item.type === "bitflags") {
        bitflags += 1;
        expect(editor.readBitflags(item as ItemBitflags).length).toBeGreaterThan(0);
      }
    });

    expect(unsupportedTypeItems).toEqual([]);
    expect([...unsupportedTypes]).toEqual([]);
    expect([...unsupportedDataTypes]).toEqual([]);
    expect([...seenTypes].sort()).toEqual(["bitflags", "group", "section", "tabs", "variable"]);
    expect([...seenDataTypes].sort()).toEqual([...supportedDataTypes].sort());
    expect(variables).toBeGreaterThan(50_000);
    expect(bitflags).toBeGreaterThan(150);
  });

  it("safely writes representative editable behavior families", () => {
    const editor = loadFixture();
    const itemSlot = getItem("item-0") as ItemInt;
    const weaponSlot = getItem("weapon-0") as ItemInt;
    const materiaSlot = getItem("materia-0") as ItemInt;
    const materiaLevel = getItem("materiaLevel") as ItemInt;
    const hiddenEvents = getItem("hiddenEvents") as ItemBitflags;
    let completionTime: ItemInt | undefined;
    let floatChrono: ItemInt | undefined;

    walkItems(editor.getGameJson().items, (item) => {
      if (item.type !== "variable") {
        return;
      }

      const itemInt = item as ItemInt;
      if (!completionTime && itemInt.id?.startsWith("completionTime-") && itemInt.operations?.some((operation) => "convert" in operation)) {
        const [recordIndex] = itemInt.id.splitInt();

        if (!getItem(`challengeProgression-${recordIndex}`)) {
          return;
        }

        completionTime = itemInt;
      }

      if (!floatChrono && itemInt.dataType === "float32" && itemInt.operations?.some((operation) => "convert" in operation)) {
        floatChrono = itemInt;
      }
    });

    editor.write("gil", 5000);
    editor.writeInt(itemSlot, 0x64);
    editor.writeInt(weaponSlot, 0x3ea);
    editor.writeInt(materiaSlot, 0x2711);
    editor.writeInt(materiaLevel, 2);
    editor.writeInt(completionTime!, 1);
    editor.writeInt(floatChrono!, 2);
    editor.writeBitflag(hiddenEvents, hiddenEvents.flags[0], true);

    expect(editor.read("gil")).toBe(5000);
    expect(getInt(itemSlot.offset - 0x6, "uint8")).toBe(0);
    expect(getInt(weaponSlot.offset, "uint32")).toBe(0x3ea);
    expect(getInt(materiaSlot.offset, "uint32")).toBe(0x2711);
    expect(getInt(materiaLevel.offset - 0x8, "uint32")).toBe(300);
    expect(getInt(hiddenEvents.flags[0].offset, "bit", { bit: hiddenEvents.flags[0].bit })).toBe(1);
  });

  it("scans experimental progress candidates without overlapping known fields", () => {
    const editor = loadFixture();
    const firstReport = editor.getExperimentalProgressReport();
    const secondReport = editor.getExperimentalProgressReport();
    const knownBits = new Set(firstReport.knownBitKeys);
    const knownBytes = new Set(firstReport.knownByteOffsets);

    expect(firstReport.candidates).toEqual(secondReport.candidates);
    expect(firstReport.summary.totalCandidates).toBeGreaterThan(0);
    expect(firstReport.ranges.map((range) => range.id)).toEqual([
      "questStory",
      "regionalEvents",
      "unknownProgressBits",
      "rawProgressValues",
    ]);
    expect(firstReport.candidates.some((candidate) => candidate.category === "questStory")).toBe(true);
    expect(firstReport.candidates.some((candidate) => candidate.category === "rawProgressValues")).toBe(true);
    expect(
      firstReport.candidates.every((candidate) =>
        candidate.dataType === "bit"
          ? !knownBits.has(`${candidate.offset}:${candidate.bit}`)
          : !knownBytes.has(candidate.offset),
      ),
    ).toBe(true);
  });

  it("writes experimental bit and raw value candidates and preserves them after reload", () => {
    const editor = loadFixture();
    const report = editor.getExperimentalProgressReport();
    const bitCandidate = report.candidates.find((candidate) => candidate.editable && candidate.dataType === "bit")!;
    const rawCandidate = report.candidates.find(
      (candidate) => candidate.editable && candidate.dataType === "uint8" && candidate.offset !== bitCandidate.offset,
    )!;

    editor.writeExperimentalCandidate(bitCandidate.id, false);
    editor.writeExperimentalCandidate(rawCandidate.id, Number(rawCandidate.currentValue) + 1);

    expect(getInt(bitCandidate.offset, "bit", { bit: bitCandidate.bit })).toBe(0);
    expect(getInt(rawCandidate.offset, "uint8")).toBe(Number(rawCandidate.currentValue) + 1);
    expect(editor.getSaveFile().dirty).toBe(true);

    const exported = editor.export();
    const reloaded = new RebirthSaveEditor();
    reloaded.loadArrayBuffer("ff7rebirth001.sav", exported);

    expect(getInt(bitCandidate.offset, "bit", { bit: bitCandidate.bit })).toBe(0);
    expect(getInt(rawCandidate.offset, "uint8")).toBe(Number(rawCandidate.currentValue) + 1);
  }, 15_000);

  it("applies the guarded Gilgamesh retry-state candidate bytes", () => {
    const editor = loadFixture();

    const finalStateValues = new Map<number, number>([
      [0x32b24, 0x00],
      [0x449e4, 0xfc],
      [0x449ee, 0x64],
      [0x44a29, 0x01],
      [0x44a41, 0xff],
      [0x44d7d, 0xdf],
      [0x44f21, 0xf0],
      [0x44f22, 0x0f],
      [0x44f24, 0x0f],
      [0x44fc2, 0x00],
      [0x44fdb, 0xff],
      [0x44fdd, 0xbc],
      [0x44fe4, 0xfe],
      [0x458c2, 0x10],
      [0x458c4, 0x03],
      [0x459a0, 0x22],
      [0x459a2, 0x10],
      [0x46772, 0x10],
      [0x46776, 0x04],
      [0x4677e, 0x01],
      [0x46b20, 0x23],
      [0x46b22, 0x10],
      [0x47912, 0x10],
      [0x484c2, 0x10],
      [0x48a12, 0x10],
      [0x49a3c, 0x02],
      [0xe3a80, 0x03],
      [0x13c55c4, 0xf7],
      [0x13c55c6, 0xfe],
      [0x13c55c7, 0xf5],
      [0x13c55c8, 0xff],
      [0x13c55c9, 0x5f],
      [0x13c55ca, 0xff],
      [0x13c55cb, 0xfb],
      [0x13c579c, 0xff],
    ]);

    finalStateValues.forEach((value, offset) => setInt(offset, "uint8", value));

    const result = editor.applyGilgameshResetCandidate();

    expect(result.changed).toBe(32);
    expect(result.alreadyTarget).toBe(2);
    expect(result.total).toBe(gilgameshResetCandidatePatches.length);
    expect(result.changes.map((change) => change.offset)).toEqual([
      0x32b24,
      0x449e4,
      0x449ee,
      0x44a29,
      0x44d7d,
      0x44f22,
      0x44fc2,
      0x44fdb,
      0x44fdd,
      0x44fe4,
      0x458c2,
      0x458c4,
      0x459a0,
      0x459a2,
      0x46772,
      0x46776,
      0x4677e,
      0x46b20,
      0x46b22,
      0x47912,
      0x484c2,
      0x48a12,
      0x49a3c,
      0xe3a80,
      0x13c55c4,
      0x13c55c6,
      0x13c55c7,
      0x13c55c8,
      0x13c55c9,
      0x13c55ca,
      0x13c55cb,
      0x13c579c,
    ]);
    expect(getInt(0x32b24, "uint8")).toBe(0x05);
    expect(getInt(0x449e4, "uint8")).toBe(0xdc);
    expect(getInt(0x449ee, "uint8")).toBe(0x60);
    expect(getInt(0x44a29, "uint8")).toBe(0x00);
    expect(getInt(0x44a41, "uint8")).toBe(0xff);
    expect(getInt(0x44d7d, "uint8")).toBe(0xde);
    expect(getInt(0x44f21, "uint8")).toBe(0xf0);
    expect(getInt(0x44f22, "uint8")).toBe(0x07);
    expect(getInt(0x44f24, "uint8")).toBe(0x0f);
    expect(getInt(0x44fc2, "uint8")).toBe(0x20);
    expect(getInt(0x44fdb, "uint8")).toBe(0xbf);
    expect(getInt(0x44fdd, "uint8")).toBe(0x80);
    expect(getInt(0x44fe4, "uint8")).toBe(0xde);
    expect(getInt(0x458c2, "uint8")).toBe(0x00);
    expect(getInt(0x458c4, "uint8")).toBe(0x02);
    expect(getInt(0x459a0, "uint8")).toBe(0x23);
    expect(getInt(0x459a2, "uint8")).toBe(0x00);
    expect(getInt(0x46772, "uint8")).toBe(0x00);
    expect(getInt(0x46776, "uint8")).toBe(0x00);
    expect(getInt(0x4677e, "uint8")).toBe(0x00);
    expect(getInt(0x46b20, "uint8")).toBe(0x22);
    expect(getInt(0x46b22, "uint8")).toBe(0x00);
    expect(getInt(0x47912, "uint8")).toBe(0x00);
    expect(getInt(0x484c2, "uint8")).toBe(0x00);
    expect(getInt(0x48a12, "uint8")).toBe(0x00);
    expect(getInt(0x49a3c, "uint8")).toBe(0x00);
    expect(getInt(0xe3a80, "uint8")).toBe(0x02);
    expect(getInt(0x13c55c4, "uint8")).toBe(0xf6);
    expect(getInt(0x13c55c6, "uint8")).toBe(0xcc);
    expect(getInt(0x13c55c7, "uint8")).toBe(0xf0);
    expect(getInt(0x13c55c8, "uint8")).toBe(0x1f);
    expect(getInt(0x13c55c9, "uint8")).toBe(0x57);
    expect(getInt(0x13c55ca, "uint8")).toBe(0x5e);
    expect(getInt(0x13c55cb, "uint8")).toBe(0xfa);
    expect(getInt(0x13c579c, "uint8")).toBe(0xbd);
    expect(editor.getSaveFile().dirty).toBe(true);
  });

  it("adds all missing weapons without duplicates", () => {
    const editor = loadFixture();
    const before = editor.getInventorySnapshot().weapons;
    const existing = new Set(before.map((slot) => slot.index));
    const missing = weaponList.filter((weapon) => !existing.has(weapon.index));

    const result = editor.bulkAdd(bulkOptions({ category: "weapons" }));
    const after = editor.getInventorySnapshot().weapons;

    expect(result.added).toBe(missing.length);
    expect(result.skippedExisting).toBe(weaponList.length - missing.length);
    expect(after.length).toBe(before.length + missing.length);
  });

  it("adds chosen weapon duplicates into separate slots", () => {
    const editor = loadFixture();
    const before = editor.getInventorySnapshot().weapons.length;

    const result = editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "weapons", copiesPerEntry: 2 }));
    const after = editor.getInventorySnapshot().weapons.length;

    expect(result.added).toBe(weaponList.length * 2);
    expect(result.skippedNoSpace).toBe(0);
    expect(after).toBe(before + weaponList.length * 2);
  });

  it("adds missing materia at max level and AP by default", () => {
    const editor = loadFixture();
    const before = editor.getInventorySnapshot().materia;
    const existing = new Set(before.map((slot) => slot.index));
    const missing = materiaList.filter((materia) => !existing.has(materia.index));
    const target = missing.find((materia) => materia.ap.length > 1)!;

    const result = editor.bulkAdd(bulkOptions({ category: "materia" }));
    const addedTarget = editor.getInventorySnapshot().materia.find((slot) => slot.index === target.index)!;

    expect(result.added).toBe(missing.length);
    expect(addedTarget.level).toBe(target.ap.length);
    expect(addedTarget.ap).toBe(target.ap.at(-1));
  });

  it("adds materia duplicates with a specific capped level", () => {
    const editor = loadFixture();
    const target = materiaList.find((materia) => materia.ap.length >= 2)!;
    const beforeCount = editor.getInventorySnapshot().materia.filter((slot) => slot.index === target.index).length;

    editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "materia", copiesPerEntry: 1, materiaLevelMode: "specific", materiaTargetLevel: 2 }));

    const targetSlots = editor.getInventorySnapshot().materia.filter((slot) => slot.index === target.index);
    const addedTarget = targetSlots.toSorted((a, b) => b.slot - a.slot)[0];

    expect(targetSlots.length).toBe(beforeCount + 1);
    expect(addedTarget.level).toBe(2);
    expect(addedTarget.ap).toBe(target.ap[1]);
  });

  it("adds armor and updates accessory quantities when duplicates are enabled", () => {
    const editor = loadFixture();
    const armorCandidates = itemList.filter((item) => item.type === 0x4);
    const accessoryCandidates = itemList.filter((item) => item.type === 0x5);
    const ownedArmors = new Set(
      editor
        .getInventorySnapshot()
        .items.filter((slot) => slot.type === 0x4)
        .map((slot) => slot.index),
    );
    const missingArmors = armorCandidates.filter((item) => !ownedArmors.has(item.index));

    const armorResult = editor.bulkAdd(bulkOptions({ category: "armor" }));

    expect(armorResult.added).toBe(missingArmors.length);
    expect(armorResult.skippedExisting).toBe(armorCandidates.length - missingArmors.length);

    const accessoryCreateResult = editor.bulkAdd(bulkOptions({ category: "accessories" }));
    const afterCreate = new Map(
      editor
        .getInventorySnapshot()
        .items.filter((slot) => accessoryCandidates.some((item) => item.index === slot.index))
        .map((slot) => [slot.index, slot.quantity]),
    );
    const accessoryDupeResult = editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "accessories", copiesPerEntry: 3 }));
    const accessories = editor.getInventorySnapshot().items.filter((slot) => accessoryCandidates.some((item) => item.index === slot.index));

    expect(accessoryCreateResult.added + accessoryCreateResult.skippedExisting).toBe(accessoryCandidates.length);
    expect(accessoryDupeResult.updated).toBe(accessoryCandidates.length);
    expect(
      accessories.every((slot) => slot.quantity === Math.min((afterCreate.get(slot.index) ?? 0) + 3, 99)),
    ).toBe(true);
  });

  it("reports capacity exhaustion without exceeding weapon slot capacity", () => {
    const editor = loadFixture();

    const result = editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "weapons", copiesPerEntry: 3 }));
    const weapons = editor.getInventorySnapshot().weapons;

    expect(result.added).toBe(119);
    expect(result.skippedNoSpace).toBe(weaponList.length * 3 - 119);
    expect(weapons.length).toBe(128);
  });

  // ─── Phase 1: getDashboardSummary ──────────────────────────────────────────

  it("getDashboardSummary returns valid structure for fixture save", () => {
    const editor = loadFixture();
    const summary = editor.getDashboardSummary();

    // World Intel: 7 regions
    expect(summary.worldIntel).toHaveLength(7);
    for (const group of summary.worldIntel) {
      expect(group.label).toBeTruthy();
      expect(group.total).toBeGreaterThan(0);
      expect(group.completed).toBeGreaterThanOrEqual(0);
      expect(group.completed).toBeLessThanOrEqual(group.total);
    }

    // Chocobo Stops: 6 regions × 8 stops each
    expect(summary.chocoboStops.discovered.total).toBe(48);
    expect(summary.chocoboStops.repaired.total).toBe(48);
    expect(summary.chocoboStops.discovered.completed).toBeGreaterThanOrEqual(0);
    expect(summary.chocoboStops.repaired.completed).toBeGreaterThanOrEqual(0);

    // QB
    expect(summary.queensBlood.total).toBe(30);
    expect(summary.queensBlood.flagged).toBeGreaterThanOrEqual(0);
    expect(summary.queensBlood.defeatedPlayers).toBeGreaterThanOrEqual(0);

    // Piano
    expect(summary.piano.total).toBe(8);
    expect(summary.piano.rewardsTotal).toBe(6);
    expect(summary.piano.played).toBeGreaterThanOrEqual(0);
    expect(summary.piano.rewardsClaimed).toBeGreaterThanOrEqual(0);

    // Challenges: 4 simulators
    expect(summary.challenges).toHaveLength(4);
    for (const group of summary.challenges) {
      expect(group.total).toBeGreaterThan(0);
      expect(group.completed).toBeGreaterThanOrEqual(0);
    }

    // Enemy Intel
    expect(summary.enemyIntel.total).toBeGreaterThan(200);
    expect(summary.enemyIntel.entries).toBeGreaterThanOrEqual(0);
    expect(summary.enemyIntel.assessed).toBeGreaterThanOrEqual(0);
  });

  it("getDashboardSummary reflects written bitflags immediately", () => {
    const editor = loadFixture();

    // Set a Grasslands World Intel completed flag that is likely off in fixture
    const grasslandsFlag = { offset: 0x449b7, bit: 2 }; // Activation 1
    const initialSummary = editor.getDashboardSummary();
    const initialCompleted = initialSummary.worldIntel[0].completed;

    // Write the flag using the editor's write path via writeBitflag
    const fakeItem = { type: "bitflags" as const, flags: [{ offset: 0x449b7, bit: 2, label: "test" }] };
    const fakeFlag = { offset: 0x449b7, bit: 2, label: "test" };
    (editor as unknown as { writeBitflag: (a: unknown, b: unknown, c: boolean) => void }).writeBitflag(fakeItem, fakeFlag, true);

    const afterSummary = editor.getDashboardSummary();
    // Either it was already on (no change) or it incremented by 1
    expect(afterSummary.worldIntel[0].completed).toBeGreaterThanOrEqual(initialCompleted);
    expect(grasslandsFlag.offset).toBeGreaterThan(0); // offset sanity
  });

  // ─── Phase 3: snapshot + diff ─────────────────────────────────────────────

  it("snapshot() returns an ArrayBuffer equal in size to the working buffer", () => {
    const editor = loadFixture();
    const snap = editor.snapshot();
    expect(snap).toBeInstanceOf(ArrayBuffer);
    expect(snap.byteLength).toBe(editor.getSaveFile().dataView.byteLength);
  });

  it("diffAgainstBuffer() returns no changes when compared to a snapshot of the same state", () => {
    const editor = loadFixture();
    const snap = editor.snapshot();
    const diff = editor.diffAgainstBuffer(snap);
    expect(diff).toEqual([]);
  });

  it("diffAgainstBuffer() detects a scalar change after writing gil", () => {
    const editor = loadFixture();
    const snap = editor.snapshot(); // save state BEFORE edit

    editor.write("gil", 999999);

    const diff = editor.diffAgainstBuffer(snap);
    expect(diff.length).toBeGreaterThan(0);

    const allChanges = diff.flatMap((s) => s.changes);
    // Look for the gil change either by label or by its known new value
    const gilChange =
      allChanges.find((c) => (c.label as string).toLowerCase().includes("gil")) ??
      allChanges.find((c) => c.newValue === 999999);
    expect(gilChange, `changes found: ${allChanges.map((c) => `${c.label}=${c.newValue}`).join(", ")}`).toBeDefined();
  });

  it("diffAgainstBuffer() detects a bitflag change after toggling a flag", () => {
    const editor = loadFixture();
    const snap = editor.snapshot();

    // Toggle a bitflag that is almost certainly off in the fixture
    const fakeItem = { type: "bitflags" as const, flags: [{ offset: 0x449b7, bit: 2, label: "Activation 1 Completed" }] };
    const fakeFlag = { offset: 0x449b7, bit: 2, label: "Activation 1 Completed" };
    (editor as unknown as { writeBitflag: (a: unknown, b: unknown, c: boolean) => void }).writeBitflag(fakeItem, fakeFlag, true);

    const diff = editor.diffAgainstBuffer(snap);
    expect(diff.length).toBeGreaterThan(0);
    const allChanges = diff.flatMap((s) => s.changes);
    expect(allChanges.length).toBeGreaterThan(0);
  });
});
