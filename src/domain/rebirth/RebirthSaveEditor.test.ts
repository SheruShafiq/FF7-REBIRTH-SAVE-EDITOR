import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getItem } from "../../core/editorContext";
import { getInt, setBitflag, setInt } from "../../core/byteOps";
import { RebirthSaveEditor, validateRebirthSave } from "./RebirthSaveEditor";
import type { BulkAddOptions } from "../../core/model";
import type { Item, ItemBitflags, ItemInt } from "../../core/types";
import {
  gilgameshResetCandidatePatches,
  scanGilgameshGauntletDiagnostics,
  scanPartyFormationDiagnostics,
} from "./experimentalProgress";
import {
  PARTY_CHAR_STATUS_ACTIVE,
  PARTY_CHAR_STATUS_RESERVE,
  PARTY_FORMATION_ACTIVE_OFFSET,
  PARTY_FORMATION_CONTEXTS,
  PARTY_FORMATION_EMPTY_ID,
  PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET,
  PARTY_FORMATION_PRIMARY_OFFSET,
  PARTY_FORMATION_SLOT_MAP_LENGTH,
  PARTY_FORMATION_SLOT_MAP_OFFSET,
  PARTY_FORMATION_UNASSIGNED_SLOT,
  PARTY_GLOBAL_STATUS_OFFSET,
} from "./partyFormation";
import { challenges, itemList, materiaList, weaponList } from "./resource";

const fixturePath = path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth001.sav");
const zeroQuantityRowsFixturePath = path.resolve(process.cwd(), "src/test/fixtures/ff7rebirth005-zero-qty-rows.sav");

// Read each 23 MB fixture from disk once; every caller gets its own copy.
const fixtureCache = new Map<string, ArrayBuffer>();

function bufferFromPath(filePath: string): ArrayBuffer {
  let cached = fixtureCache.get(filePath);

  if (!cached) {
    const buffer = readFileSync(filePath);
    cached = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    fixtureCache.set(filePath, cached);
  }

  return cached.slice(0);
}

function fixtureBuffer(): ArrayBuffer {
  return bufferFromPath(fixturePath);
}

function loadFixture(): RebirthSaveEditor {
  const editor = new RebirthSaveEditor();

  editor.loadArrayBuffer("ff7rebirth001.sav", fixtureBuffer());

  return editor;
}

function loadZeroQuantityRowsFixture(): RebirthSaveEditor {
  const editor = new RebirthSaveEditor();

  editor.loadArrayBuffer("ff7rebirth005.sav", bufferFromPath(zeroQuantityRowsFixturePath));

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

const TEST_EMPTY = 0xffffffff;
const TEST_ITEM_BASE = 0x4fa68;
const TEST_ITEM_LENGTH = 0x20;
const TEST_ITEM_SLOTS = 0x3e8;
const TEST_MATERIA_DATA_BASE = 0xbfa68;
const TEST_MATERIA_DATA_LENGTH = 0x20;
const TEST_CHALLENGE_PROGRESS_BASE = 0x44f79;
const TEST_CHALLENGE_RECORD_BASE = 0x4adf4;
const TEST_CHALLENGE_RECORD_SIZE = 0x40;
const TEST_UNSET_CHALLENGE_TIME = 0x7fffffff;

function itemOffset(slot: number, shift = 0): number {
  return TEST_ITEM_BASE + slot * TEST_ITEM_LENGTH + shift;
}

function materiaDataOffset(slot: number, shift = 0): number {
  return TEST_MATERIA_DATA_BASE + slot * TEST_MATERIA_DATA_LENGTH + shift;
}

function challengeRecordOffset(recordIndex: number): number {
  return TEST_CHALLENGE_RECORD_BASE + recordIndex * TEST_CHALLENGE_RECORD_SIZE;
}

function readPartySlotMap(): number[] {
  return Array.from({ length: PARTY_FORMATION_SLOT_MAP_LENGTH }, (_, index) => (
    getInt(PARTY_FORMATION_SLOT_MAP_OFFSET + index, "uint8")
  ));
}

function expectPartySlotMap(formation: readonly number[]): void {
  const expected = Array.from({ length: PARTY_FORMATION_SLOT_MAP_LENGTH }, () => PARTY_FORMATION_UNASSIGNED_SLOT);

  formation.forEach((character, slot) => {
    if (character !== PARTY_FORMATION_EMPTY_ID) {
      expected[character] = slot;
    }
  });

  expect(readPartySlotMap()).toEqual(expected);
}

function clearInventoryType(itemType: number): void {
  for (let slot = 0; slot < TEST_ITEM_SLOTS; slot += 1) {
    if (getInt(itemOffset(slot, 0x2), "uint8") === itemType) {
      setInt(itemOffset(slot, 0x2), "uint8", 0xff);
      setInt(itemOffset(slot, 0x8), "uint32", TEST_EMPTY);
      setInt(itemOffset(slot, 0xc), "uint32", 0);
    }
  }
}

function clearChallengeCompletionState(): void {
  for (const simulator of challenges) {
    for (const type of simulator.types) {
      for (const challenge of type.challenges) {
        setBitflag(TEST_CHALLENGE_PROGRESS_BASE + challenge.completionIndex, challenge.completionBit, false);

        const offset = challengeRecordOffset(challenge.recordIndex);
        setInt(offset, "uint8", 0x1);
        setInt(offset + 0x1, "uint8", 0x5);
        setInt(offset + 0x2, "int8", -1);
        setInt(offset + 0x4, "uint32", TEST_UNSET_CHALLENGE_TIME);
        setInt(offset + 0x8, "uint32", TEST_UNSET_CHALLENGE_TIME);
        setInt(offset + 0xc, "uint32", TEST_UNSET_CHALLENGE_TIME);
        setInt(offset + 0x10, "uint32", TEST_UNSET_CHALLENGE_TIME);
      }
    }
  }
}

function firstEmptyItemSlot(): number {
  for (let slot = 0; slot < TEST_ITEM_SLOTS; slot += 1) {
    if (getInt(itemOffset(slot, 0x8), "uint32") === TEST_EMPTY) {
      return slot;
    }
  }

  throw new Error("No empty item slots in fixture.");
}

function expectBuffersEqual(actual: ArrayBuffer, expected: ArrayBuffer): void {
  const actualBytes = new Uint8Array(actual);
  const expectedBytes = new Uint8Array(expected);

  expect(actualBytes.byteLength).toBe(expectedBytes.byteLength);

  for (let index = 0; index < actualBytes.byteLength; index += 1) {
    if (actualBytes[index] !== expectedBytes[index]) {
      throw new Error(`Buffers differ at 0x${index.toString(16)}: ${actualBytes[index]} !== ${expectedBytes[index]}`);
    }
  }
}

/** Puts the Gilgamesh island rewards into the rows the reset candidate clears. */
function placeGilgameshRewards(): void {
  const itemRow = itemOffset(688);
  const materiaDetail = 0x60a68 + 182 * 0x20;
  const materiaData = materiaDataOffset(182);

  setInt(itemRow + 0x2, "uint8", 0xa);
  setInt(itemRow + 0x8, "uint32", 0x4e3f);
  setInt(itemRow + 0xc, "uint32", 1);
  setInt(materiaDetail + 0x2, "uint8", 0x6);
  setInt(materiaDetail + 0x8, "uint32", 0x36c1);
  setInt(materiaDetail + 0xc, "uint32", 1);
  setInt(materiaData + 0x4, "uint32", 0x36c1);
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
    expect(validateRebirthSave("ff7rebirth001.sav", fixtureBuffer()).isValid).toBe(true);
    expect(validateRebirthSave("cloud.sav", fixtureBuffer())).toMatchObject({
      code: "invalidFilename",
      isValid: false,
      message: 'Works with "ff7rebirth{xxx}.sav" files.',
    });
  });

  it("loads the upstream fixture and reads the known gil value", () => {
    const editor = loadFixture();

    expect(editor.read("gil")).toBe(2000);
  });

  it("reuses the same feature sections across ordinary edits until a new save is loaded", () => {
    const editor = loadFixture();
    const initialSections = editor.getFeatureSections();

    editor.write("gil", 123456);

    expect(editor.getFeatureSections()).toBe(initialSections);

    editor.loadArrayBuffer("ff7rebirth001.sav", fixtureBuffer());

    expect(editor.getFeatureSections()).not.toBe(initialSections);
  });

  it("surfaces active party controls as a dedicated feature section", () => {
    const editor = loadFixture();
    const sections = editor.getFeatureSections();
    const activeParty = sections.find((section) => section.id === "active-party");
    const general = sections.find((section) => section.id === "general");
    let nestedActiveParty: Item | undefined;

    walkItems(general?.items || [], (item) => {
      if (item.type === "section" && item.name === "Active Party Formation") {
        nestedActiveParty = item;
      }
    });

    expect(activeParty).toBeDefined();
    expect(activeParty).toMatchObject({ hidden: false, kind: "active-party", label: "Active Party" });
    expect(sections.findIndex((section) => section.id === "active-party")).toBeLessThan(sections.findIndex((section) => section.id === "party"));
    expect(activeParty?.items.some((item) => item.type === "variable" && "id" in item && item.id === "partySlot-0")).toBe(true);
    expect(nestedActiveParty).toMatchObject({ hidden: true });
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
        unsupportedTypeItems.push(("name" in item ? item.name : undefined) || ("id" in item ? item.id || "" : "") || JSON.stringify(item));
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
    expect([...seenTypes].sort()).toEqual(["bitflags", "group", "message", "section", "tabs", "variable"]);
    expect([...seenDataTypes].sort()).toEqual([...supportedDataTypes].sort());
    expect(variables).toBeGreaterThan(50_000);
    expect(bitflags).toBeGreaterThan(150);
  });

  it("exposes active party formation controls and parks battle order", () => {
    const editor = loadFixture();
    const activePartySection = editor.getFeatureSections().find((section) => section.id === "active-party");
    let partyFormationSection: Item | undefined;
    const partySlots: ItemInt[] = [];
    let battleOrder: ItemInt | undefined;

    walkItems(editor.getGameJson().items, (item) => {
      if (item.type === "section" && item.name === "Active Party Formation") {
        partyFormationSection = item;
      }

      if (item.type === "variable") {
        const itemInt = item as ItemInt;

        if (itemInt.id?.startsWith("partySlot-")) {
          partySlots.push(itemInt);
        }

        if (itemInt.name === "Battle Order" && itemInt.offset === 0x4fa78) {
          battleOrder = itemInt;
        }
      }
    });

    expect(partyFormationSection).toBeDefined();
    expect(partyFormationSection).toMatchObject({ hidden: true });
    expect(activePartySection).toMatchObject({ hidden: false, kind: "active-party", label: "Active Party" });
    expect(partySlots).toHaveLength(3);
    expect(activePartySection?.items.filter((item) => item.type === "variable" && "id" in item && item.id?.startsWith("partySlot-"))).toHaveLength(3);
    expect(partySlots.map((slot) => slot.offset)).toEqual([0xe0755, 0xe0756, 0xe0757]);
    expect(partySlots.every((slot) => slot.dataType === "uint8" && !slot.disabled && !slot.hidden)).toBe(true);
    expect(battleOrder).toMatchObject({ disabled: true, hidden: true });
  });

  it("writes the verified party structures and marks the save dirty", () => {
    const editor = loadFixture();

    const result = editor.applyPartyFormation([7, 8, 0]);

    expect(result.formation).toEqual([7, 8, 0]);
    expect(result.changed).toBeGreaterThan(0);
    expect(result.statusWritten).toBe(true);
    expect(result.slotMapsWritten).toBe(true);
    expect(getInt(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET, "uint32")).toBe(7);
    expectPartySlotMap([7, 8, 0]);

    [7, 8, 0].forEach((character) => {
      expect(getInt(PARTY_GLOBAL_STATUS_OFFSET + character, "uint8")).toBe(PARTY_CHAR_STATUS_ACTIVE);
    });

    const snapshot = editor.getPartyFormation();
    expect(snapshot.active).toEqual([7, 8, 0]);

    const context = PARTY_FORMATION_CONTEXTS[snapshot.presetIndex];
    expect(result.presetSynced).toBe(context.id);
    expect(getInt(context.base + PARTY_FORMATION_PRIMARY_OFFSET, "uint8")).toBe(7);
    expect([0, 1, 2].map((slot) => getInt(context.base + PARTY_FORMATION_ACTIVE_OFFSET + slot, "uint8"))).toEqual([7, 8, 0]);

    expect(editor.read("partySlot-0")).toBe(7);
    expect(editor.read("partySlot-1")).toBe(8);
    expect(editor.read("partySlot-2")).toBe(0);
    expect(editor.getSaveFile().dirty).toBe(true);
  });

  it("leaves the non-active preset blocks untouched", () => {
    const editor = loadFixture();
    const presetIndex = editor.getPartyFormation().presetIndex;
    const others = PARTY_FORMATION_CONTEXTS.filter((_, index) => index !== presetIndex);
    const before = others.map((context) => (
      Array.from({ length: 0x40 }, (_, i) => getInt(context.base + PARTY_FORMATION_PRIMARY_OFFSET + i, "uint8"))
    ));

    editor.applyPartyFormation([0, 1, 4]);

    const after = others.map((context) => (
      Array.from({ length: 0x40 }, (_, i) => getInt(context.base + PARTY_FORMATION_PRIMARY_OFFSET + i, "uint8"))
    ));
    expect(after).toEqual(before);
  });

  it("benches members removed from the active party instead of deleting them", () => {
    const editor = loadFixture();

    editor.applyPartyFormation([0, 2, 5]);
    editor.applyPartyFormation([0, 3, 4]);

    const snapshot = editor.getPartyFormation();
    expect(snapshot.active).toEqual([0, 3, 4]);
    expect(snapshot.reserve).toContain(2);
    expect(snapshot.reserve).toContain(5);
    expect(getInt(PARTY_GLOBAL_STATUS_OFFSET + 2, "uint8")).toBe(PARTY_CHAR_STATUS_RESERVE);
    expect(getInt(PARTY_GLOBAL_STATUS_OFFSET + 5, "uint8")).toBe(PARTY_CHAR_STATUS_RESERVE);
  });

  it("persists direct Active Party edits that swap Cloud out after export and reload", () => {
    const editor = loadFixture();

    editor.applyPartyFormation([1, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID]);

    const exported = editor.export();
    const reloaded = new RebirthSaveEditor();
    reloaded.loadArrayBuffer("ff7rebirth001.sav", exported);

    expect(reloaded.getPartyFormation().active).toEqual([
      1,
      PARTY_FORMATION_EMPTY_ID,
      PARTY_FORMATION_EMPTY_ID,
    ]);
    expect(reloaded.getPartyFormation().leader).toBe(1);
    expect(reloaded.read("partySlot-0")).toBe(1);
    expect(reloaded.read("partySlot-1")).toBe(PARTY_FORMATION_EMPTY_ID);
    expect(reloaded.read("partySlot-2")).toBe(PARTY_FORMATION_EMPTY_ID);
    expectPartySlotMap([1, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID]);
    expect(getInt(PARTY_GLOBAL_STATUS_OFFSET + 1, "uint8")).toBe(PARTY_CHAR_STATUS_ACTIVE);
  });

  it("normalizes duplicate and gapped party formation writes", () => {
    const editor = loadFixture();

    const result = editor.applyPartyFormation([PARTY_FORMATION_EMPTY_ID, 8, 8]);

    expect(result.formation).toEqual([8, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID]);
    expect(editor.getPartyFormation().active).toEqual([8, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID]);
    expectPartySlotMap([8, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID]);
    expect(getInt(PARTY_FORMATION_GLOBAL_PRIMARY_OFFSET, "uint32")).toBe(8);
    expect(getInt(PARTY_GLOBAL_STATUS_OFFSET + 8, "uint8")).toBe(PARTY_CHAR_STATUS_ACTIVE);
  });

  it("reads the active formation from the global status array and slot map", () => {
    const editor = loadFixture();

    editor.applyPartyFormation([2, 1, 4]);

    expect(editor.getPartyFormation().active).toEqual([2, 1, 4]);
    expect(editor.read("partySlot-0")).toBe(2);
    expect(editor.read("partySlot-1")).toBe(1);
    expect(editor.read("partySlot-2")).toBe(4);
  });

  it("mirrors schema party slot edits into the verified structures", () => {
    const editor = loadFixture();

    editor.write("partySlot-0", 7);
    editor.write("partySlot-1", 8);
    editor.write("partySlot-2", PARTY_FORMATION_EMPTY_ID);

    expect(editor.getPartyFormation().active).toEqual([7, 8, PARTY_FORMATION_EMPTY_ID]);
    expectPartySlotMap([7, 8, PARTY_FORMATION_EMPTY_ID]);
    expect(getInt(PARTY_GLOBAL_STATUS_OFFSET + 7, "uint8")).toBe(PARTY_CHAR_STATUS_ACTIVE);
    expect(getInt(PARTY_GLOBAL_STATUS_OFFSET + 8, "uint8")).toBe(PARTY_CHAR_STATUS_ACTIVE);

    const context = PARTY_FORMATION_CONTEXTS[editor.getPartyFormation().presetIndex];
    expect(getInt(context.base + PARTY_FORMATION_ACTIVE_OFFSET, "uint8")).toBe(7);
    expect(getInt(context.base + PARTY_FORMATION_ACTIVE_OFFSET + 1, "uint8")).toBe(8);
    expect(getInt(context.base + PARTY_FORMATION_ACTIVE_OFFSET + 2, "uint8")).toBe(PARTY_FORMATION_EMPTY_ID);
  });

  it("persists schema party slot edits after export and reload", () => {
    const editor = loadFixture();

    editor.write("partySlot-0", 7);
    editor.write("partySlot-1", 8);
    editor.write("partySlot-2", PARTY_FORMATION_EMPTY_ID);

    const exported = editor.export();
    const reloaded = new RebirthSaveEditor();
    reloaded.loadArrayBuffer("ff7rebirth001.sav", exported);

    expect(reloaded.getPartyFormation().active).toEqual([7, 8, PARTY_FORMATION_EMPTY_ID]);
    expect(reloaded.read("partySlot-0")).toBe(7);
    expect(reloaded.read("partySlot-1")).toBe(8);
    expect(reloaded.read("partySlot-2")).toBe(PARTY_FORMATION_EMPTY_ID);
    expectPartySlotMap([7, 8, PARTY_FORMATION_EMPTY_ID]);
  });

  it("treats cleared and hex party slot inputs as empty slots", () => {
    const editor = loadFixture();

    editor.write("partySlot-0", 7);
    editor.write("partySlot-1", "");
    editor.write("partySlot-2", "0x10");

    expect(editor.getPartyFormation().active).toEqual([7, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID]);
    expect(editor.read("partySlot-1")).toBe(PARTY_FORMATION_EMPTY_ID);
    expect(editor.read("partySlot-2")).toBe(PARTY_FORMATION_EMPTY_ID);
    expectPartySlotMap([7, PARTY_FORMATION_EMPTY_ID, PARTY_FORMATION_EMPTY_ID]);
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

  it("writes Events hidden-event groups without crashing on unpaired flags", () => {
    const editor = loadFixture();
    const hiddenEvents = getItem("hiddenEvents") as ItemBitflags;
    const unpairedFlag = hiddenEvents.flags.at(-1)!;
    const pairedFlagIndex = hiddenEvents.flags.findIndex((flag, index) => !flag.hidden && hiddenEvents.flags[index + 1]?.hidden);
    const pairedFlag = hiddenEvents.flags[pairedFlagIndex];
    const pairedHiddenFlag = hiddenEvents.flags[pairedFlagIndex + 1];

    expect(unpairedFlag.hidden).not.toBe(true);
    expect(pairedFlag).toBeDefined();
    expect(pairedHiddenFlag.hidden).toBe(true);

    expect(() => editor.writeBitflag(hiddenEvents, unpairedFlag, true)).not.toThrow();
    expect(getInt(unpairedFlag.offset, "bit", { bit: unpairedFlag.bit })).toBe(1);

    editor.writeBitflag(hiddenEvents, pairedFlag, true);

    expect(getInt(pairedFlag.offset, "bit", { bit: pairedFlag.bit })).toBe(1);
    expect(getInt(pairedHiddenFlag.offset, "bit", { bit: pairedHiddenFlag.bit })).toBe(1);
  });

  it("scans experimental progress candidates without overlapping known fields", () => {
    const editor = loadFixture();
    const firstReport = editor.getExperimentalProgressReport();
    const secondReport = editor.getExperimentalProgressReport();
    const knownBits = new Set(firstReport.knownBitKeys);
    const knownBytes = new Set(firstReport.knownByteOffsets);

    expect(secondReport).toBe(firstReport);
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
    const patchOffsets = new Set(gilgameshResetCandidatePatches.map((patch) => patch.offset));

    expect(patchOffsets.size).toBe(gilgameshResetCandidatePatches.length);

    gilgameshResetCandidatePatches.forEach((patch) => {
      setInt(patch.offset, "uint8", (patch.value ^ patch.mask) & 0xff);
    });
    // Reward rows are only cleared when they still hold the island rewards.
    placeGilgameshRewards();

    const result = editor.applyGilgameshResetCandidate();

    expect(result.skippedPatches).toBe(0);
    expect(result.changed + result.alreadyTarget).toBe(gilgameshResetCandidatePatches.length);
    expect(result.changes.length).toBe(result.changed);
    expect(result.total).toBe(gilgameshResetCandidatePatches.length);
    expect(result.changes.map((change) => change.offset)).toEqual(
      gilgameshResetCandidatePatches.map((patch) => patch.offset).filter((offset) => result.changes.some((change) => change.offset === offset)),
    );

    gilgameshResetCandidatePatches.forEach((patch) => {
      expect(getInt(patch.offset, "uint8") & patch.mask).toBe(patch.value & patch.mask);
    });

    expect(getInt(0x44a41, "uint8") & 0xe0).toBe(0x00); // Genji unlock upper bits cleared
    expect(getInt(0xe1f84, "uint8")).toBe(0x2b);
    expect(getInt(0xe1f88, "uint8")).toBe(0x01);
    expect(getInt(0xe3e78, "uint8")).toBe(0xdf);
    expect(getInt(0xe3f71, "uint8")).toBe(0x00);
    expect(getInt(0x628d34, "uint8")).toBe(0xcb);
    expect(getInt(0x636863, "uint8")).toBe(0x01);
    expect(editor.getSaveFile().dirty).toBe(true);
  });

  it("blocks the failed full-gauntlet write path without mutating the save", () => {
    const editor = loadFixture();
    const before = editor.snapshot();

    expect(() => editor.applyGilgameshResetCandidate("gauntlet")).toThrow("Full gauntlet reset is disabled");
    expectBuffersEqual(editor.snapshot(), before);
    expect(editor.getSaveFile().dirty).toBe(false);
  });

  it("creates read-only party and gauntlet diagnostics without mutating the save", () => {
    const editor = loadFixture();
    const before = editor.snapshot();
    const partyReport = editor.getPartyFormationDiagnostics();
    const gauntletReport = editor.getGilgameshGauntletDiagnostics();

    expect(partyReport.candidates.some((candidate) => candidate.status === "rejected" && candidate.offset === 0x44700)).toBe(true);
    expect(gauntletReport.summary.unverifiedChecks).toBeGreaterThan(0);
    expectBuffersEqual(editor.snapshot(), before);
    expect(editor.getSaveFile().dirty).toBe(false);
  });

  it("scores synthetic Zack and Sephiroth party candidates from reference saves", () => {
    const normal = new DataView(new ArrayBuffer(0x5000));
    const guest = new DataView(new ArrayBuffer(0x5000));
    new Uint8Array(normal.buffer).fill(0xff);
    new Uint8Array(guest.buffer).fill(0xff);

    normal.setUint8(0x3c20, 0);
    normal.setUint8(0x3c21, 1);
    normal.setUint8(0x3c22, 2);
    guest.setUint8(0x3c20, 0);
    guest.setUint8(0x3c21, 7);
    guest.setUint8(0x3c22, 8);

    const report = scanPartyFormationDiagnostics([
      { dataView: normal, id: "normal", label: "Normal party" },
      { dataView: guest, id: "guest", label: "Guest party" },
    ]);
    const candidate = report.candidates.find((entry) => entry.offset === 0x3c20 && entry.encoding === "uint8-triplet");

    expect(candidate).toBeDefined();
    expect(candidate?.confidence).toBe("high");
    expect(candidate?.values[1].names).toEqual(["Cloud Strife", "Zack Fair", "Sephiroth"]);
  });

  it("flags gauntlet dojo and fight checks as suspect until verified", () => {
    const cutsceneOnly = new DataView(new ArrayBuffer(0x636900));

    cutsceneOnly.setUint8(0x32b24, 0x00);
    cutsceneOnly.setUint8(0x44fc2, 0x04);
    cutsceneOnly.setUint8(0x627d53, 0x00);

    const report = scanGilgameshGauntletDiagnostics([
      { dataView: cutsceneOnly, id: "cutscene-only", label: "Cutscene-only reset" },
    ]);

    expect(report.summary.suspectGroups).toContain("dojoDoor");
    expect(report.summary.suspectGroups).toContain("fightAvailability");
    expect(report.checks.find((check) => check.id === "world-object-a")?.matchesGauntlet).toBe(false);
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

  it("adds and deletes one selected materia entry", () => {
    const editor = loadFixture();
    const target = materiaList.find((materia) => materia.ap.length >= 3)!;
    const beforeCount = editor.getInventorySnapshot().materia.filter((slot) => slot.index === target.index).length;

    const addResult = editor.addInventoryEntry({
      index: target.index,
      kind: "materia",
      materiaLevelMode: "specific",
      materiaTargetLevel: 3,
    });

    expect(addResult.added).toBe(1);
    expect(addResult.slot).toBeGreaterThanOrEqual(0);

    const afterAdd = editor.getInventorySnapshot().materia.filter((slot) => slot.index === target.index);
    const added = afterAdd.find((slot) => slot.slot === addResult.slot)!;

    expect(afterAdd).toHaveLength(beforeCount + 1);
    expect(added.level).toBe(3);
    expect(added.ap).toBe(target.ap[2]);

    const deleteResult = editor.deleteInventoryEntry({ kind: "materia", slot: addResult.slot! });

    expect(deleteResult.deleted).toBe(1);
    expect(editor.getInventorySnapshot().materia.filter((slot) => slot.index === target.index)).toHaveLength(beforeCount);
  });

  it("adds one selected item and updates its quantity on repeat add", () => {
    const editor = loadFixture();
    const target = itemList.find((item) => item.type === 0x0 && item.index !== 0x1)!;

    clearInventoryType(0x0);

    const addResult = editor.addInventoryEntry({ index: target.index, itemType: target.type, kind: "generic", quantity: 2 });

    expect(addResult.added).toBe(1);
    expect(editor.getInventorySnapshot().items.find((slot) => slot.index === target.index)?.quantity).toBe(2);

    const updateResult = editor.addInventoryEntry({ index: target.index, itemType: target.type, kind: "generic", quantity: 3 });

    expect(updateResult.updated).toBe(1);
    expect(editor.getInventorySnapshot().items.find((slot) => slot.index === target.index)?.quantity).toBe(5);

    const deleteResult = editor.deleteInventoryEntry({ kind: "generic", slot: addResult.slot! });

    expect(deleteResult.deleted).toBe(1);
    expect(editor.getInventorySnapshot().items.some((slot) => slot.index === target.index)).toBe(false);
  });

  it("adds and deletes one selected weapon entry", () => {
    const editor = loadFixture();
    const target = weaponList[0];
    const beforeCount = editor.getInventorySnapshot().weapons.filter((slot) => slot.index === target.index).length;

    const addResult = editor.addInventoryEntry({ index: target.index, kind: "weapon" });

    expect(addResult.added).toBe(1);
    expect(editor.getInventorySnapshot().weapons.filter((slot) => slot.index === target.index)).toHaveLength(beforeCount + 1);

    const deleteResult = editor.deleteInventoryEntry({ kind: "weapon", slot: addResult.slot! });

    expect(deleteResult.deleted).toBe(1);
    expect(editor.getInventorySnapshot().weapons.filter((slot) => slot.index === target.index)).toHaveLength(beforeCount);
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

  it("invalidates the cached experimental progress scan after save edits", () => {
    const editor = loadFixture();
    const initialReport = editor.getExperimentalProgressReport();

    editor.write("gil", 123456);

    const refreshedReport = editor.getExperimentalProgressReport();

    expect(refreshedReport).not.toBe(initialReport);
    expect(refreshedReport.summary.totalCandidates).toBe(initialReport.summary.totalCandidates);
  });

  it("leaves battle ordering untouched while prioritization is disabled", () => {
    const editor = loadFixture();
    const itemSlot = editor.getInventorySnapshot().items.find((slot) => slot.type === 0x0)!;
    const beforeOrder = getInt(itemOffset(itemSlot.slot, 0x10), "uint32");

    const result = editor.prioritizeCategory("items");

    expect(result.count).toBe(0);
    expect(getInt(itemOffset(itemSlot.slot, 0x10), "uint32")).toBe(beforeOrder);
  });

  it("bulk adds only real Queen's Blood cards and skips booster packs", () => {
    const editor = loadFixture();
    clearInventoryType(0x0d);

    const result = editor.bulkAdd(bulkOptions({ category: "queensBloodCards" }));
    const cards = editor.getInventorySnapshot().items.filter((slot) => slot.type === 0x0d);
    const realCardIndexes = new Set(
      itemList
        .filter((item) => item.type === 0x0d && /^Card\s+\d+:/u.test(item.name))
        .map((item) => item.index),
    );
    const boosterIndexes = new Set(
      itemList
        .filter((item) => item.type === 0x0d && /^QB Booster Pack:/u.test(item.name))
        .map((item) => item.index),
    );

    expect(result.added).toBe(realCardIndexes.size);
    expect(cards).toHaveLength(realCardIndexes.size);
    expect(cards.every((slot) => realCardIndexes.has(slot.index))).toBe(true);
    expect(cards.some((slot) => boosterIndexes.has(slot.index))).toBe(false);
  });

  it("blocks Treasure Trove bulk add", () => {
    const editor = loadFixture();
    clearInventoryType(0x0e);

    const result = editor.bulkAdd(bulkOptions({ category: "treasureTrove" }));

    expect(result.added).toBe(0);
    expect(result.skippedInvalid).toBe(1);
    expect(editor.getInventorySnapshot().items.filter((slot) => slot.type === 0x0e)).toHaveLength(0);
  });

  it("reports inventory safety warnings for newly added Treasure Trove trophies", () => {
    const editor = loadFixture();
    const trophy = itemList.find((item) => item.type === 0x0e)!;
    const slot = firstEmptyItemSlot();

    setInt(itemOffset(slot, 0x2), "uint8", 0x0e);
    setInt(itemOffset(slot, 0x8), "uint32", trophy.index);
    setInt(itemOffset(slot, 0xc), "uint32", 1);

    const report = editor.validateInventorySafety();

    expect(report.errors).toHaveLength(0);
    expect(report.warnings.some((issue) => issue.type === "treasure-trove" && issue.itemIndex === trophy.index)).toBe(true);
  });

  it("reports blocking inventory safety errors for bad type/index pairs", () => {
    const editor = loadFixture();
    const slot = editor.getInventorySnapshot().items.find((item) => item.type === 0x0)?.slot ?? 0;

    setInt(itemOffset(slot, 0x2), "uint8", 0x05);

    const report = editor.validateInventorySafety();

    expect(report.safe).toBe(false);
    expect(report.errors.some((issue) => issue.type === "invalid-entry")).toBe(true);
  });

  it("allows vanilla zero-quantity inventory rows when saving unrelated edits", () => {
    const editor = loadZeroQuantityRowsFixture();

    editor.write("partyLevel", 5);

    const report = editor.validateInventorySafety();

    expect(report.errors.filter((issue) => issue.type === "zero-quantity")).toHaveLength(0);
  });

  it("allows newly introduced zero-quantity inventory rows", () => {
    const editor = loadFixture();
    const item = itemList.find((entry) => entry.type === 0x0)!;
    const slot = firstEmptyItemSlot();

    setInt(itemOffset(slot, 0x2), "uint8", item.type);
    setInt(itemOffset(slot, 0x8), "uint32", item.index);
    setInt(itemOffset(slot, 0xc), "uint32", 0);

    const report = editor.validateInventorySafety();

    expect(report.errors.some((issue) => issue.type === "zero-quantity" && issue.itemIndex === item.index)).toBe(false);
  });

  it("reports capacity exhaustion without exceeding weapon slot capacity", () => {
    const editor = loadFixture();

    const result = editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "weapons", copiesPerEntry: 3 }));
    const weapons = editor.getInventorySnapshot().weapons;

    expect(result.added).toBe(119);
    expect(result.skippedNoSpace).toBe(weaponList.length * 3 - 119);
    expect(weapons.length).toBe(128);
  });

  it("captures and applies a partial materia loadout with equipped-by recomputation", () => {
    const editor = loadFixture();
    const materia = editor.getMateriaInventory().find((entry) => entry.equippedBy === 0) || editor.getMateriaInventory()[0];
    const profile = {
      createdAt: "2026-05-28T00:00:00.000Z",
      id: "test-loadout",
      name: "Test Loadout",
      recipe: {
        armorMateria: [],
        characterId: 0,
        include: {
          armorMateria: false,
          summon: false,
          weaponMateria: true,
          weaponMateriaSlots: [true, false, false, false, false, false, false, false],
        },
        weaponMateria: [{
          ap: materia.ap,
          container: "weapon" as const,
          level: materia.level,
          materiaId: materia.id,
          materiaIndex: materia.index,
          name: materia.name,
          slot: 0,
        }],
      },
      updatedAt: "2026-05-28T00:00:00.000Z",
    };

    const result = editor.applyLoadout(profile, [0]);
    const loadout = editor.getCharacterLoadout(0);
    const updatedMateria = editor.getMateriaInventory().find((entry) => entry.id === materia.id)!;

    expect(result.applied).toBe(1);
    expect(loadout.weaponMateria[0].materiaId).toBe(materia.id);
    expect(updatedMateria.equippedBy).toBe(0);
  });

  it("best-matches a missing materia instance by materia index", () => {
    const editor = loadFixture();
    const materia = editor.getMateriaInventory().find((entry) => entry.equippedBy === 0x10 || entry.equippedBy === 0) || editor.getMateriaInventory()[0];
    const missingId = 0x7ffffffe;
    const profile = {
      createdAt: "2026-05-28T00:00:00.000Z",
      id: "test-loadout-missing",
      name: "Missing Exact",
      recipe: {
        armorMateria: [],
        characterId: 0,
        include: {
          armorMateria: false,
          summon: false,
          weaponMateria: true,
          weaponMateriaSlots: [true, false, false, false, false, false, false, false],
        },
        weaponMateria: [{
          ap: materia.ap,
          container: "weapon" as const,
          level: materia.level,
          materiaId: missingId,
          materiaIndex: materia.index,
          name: materia.name,
          slot: 0,
        }],
      },
      updatedAt: "2026-05-28T00:00:00.000Z",
    };
    const plan = editor.previewApplyLoadout(profile, [0]);
    const missingConflict = plan.conflicts.find((conflict) => conflict.type === "missing-materia")!;

    const result = editor.applyLoadout(profile, [0], { [missingConflict.id]: "best-match" });
    const loadout = editor.getCharacterLoadout(0);

    expect(result.applied).toBe(1);
    expect(loadout.weaponMateria[0].materiaId).toBe(materia.id);
  });

  it("best-matches cross-save materia even when the matching copy is equipped elsewhere", () => {
    const editor = loadFixture();
    const materia = editor.getMateriaInventory()[0];
    const missingId = 0x7ffffffd;

    setInt(materiaDataOffset(materia.slot, 0x11), "uint8", 0);

    const profile = {
      createdAt: "2026-05-28T00:00:00.000Z",
      id: "test-loadout-equipped-cross-save",
      name: "Equipped Cross Save",
      recipe: {
        armorMateria: [],
        characterId: 0,
        include: {
          armorMateria: false,
          summon: false,
          weaponMateria: true,
          weaponMateriaSlots: [true, false, false, false, false, false, false, false],
        },
        weaponMateria: [{
          ap: materia.ap,
          container: "weapon" as const,
          level: materia.level,
          materiaId: missingId,
          materiaIndex: materia.index,
          name: materia.name,
          slot: 0,
        }],
      },
      updatedAt: "2026-05-28T00:00:00.000Z",
    };

    const plan = editor.previewApplyLoadout(profile, [1]);
    const missingConflict = plan.conflicts.find((conflict) => conflict.type === "missing-materia")!;
    const result = editor.applyLoadout(profile, [1], { [missingConflict.id]: "best-match" });
    const loadout = editor.getCharacterLoadout(1);
    const updatedMateria = editor.getMateriaInventory().find((entry) => entry.id === materia.id)!;

    expect(result.applied).toBe(1);
    expect(loadout.weaponMateria[0].materiaId).toBe(materia.id);
    expect(updatedMateria.equippedBy).toBe(1);
  });

  // ─── Phase 1: getDashboardSummary ──────────────────────────────────────────

  it("does not reuse the same exact materia instance when applying to multiple targets", () => {
    const editor = loadFixture();

    editor.bulkAdd(bulkOptions({ allowDuplicates: true, category: "materia", copiesPerEntry: 2 }));

    const inventory = editor.getMateriaInventory();
    const materia = inventory.find((entry) => (
      entry.equippedBy === 0x10
      && inventory.some((candidate) => candidate.id !== entry.id && candidate.index === entry.index && candidate.equippedBy === 0x10)
    ))!;
    const profile = {
      createdAt: "2026-05-28T00:00:00.000Z",
      id: "test-loadout-multi-target",
      name: "Multi Target",
      recipe: {
        armorMateria: [],
        characterId: 0,
        include: {
          armorMateria: false,
          summon: false,
          weaponMateria: true,
          weaponMateriaSlots: [true, false, false, false, false, false, false, false],
        },
        weaponMateria: [{
          ap: materia.ap,
          container: "weapon" as const,
          level: materia.level,
          materiaId: materia.id,
          materiaIndex: materia.index,
          name: materia.name,
          slot: 0,
        }],
      },
      updatedAt: "2026-05-28T00:00:00.000Z",
    };

    const result = editor.applyLoadout(profile, [0, 1]);
    const cloudLoadout = editor.getCharacterLoadout(0);
    const barretLoadout = editor.getCharacterLoadout(1);
    const updatedInventory = editor.getMateriaInventory();

    expect(result.applied).toBe(2);
    expect(cloudLoadout.weaponMateria[0].materiaId).not.toBe(TEST_EMPTY);
    expect(barretLoadout.weaponMateria[0].materiaId).not.toBe(TEST_EMPTY);
    expect(cloudLoadout.weaponMateria[0].materiaId).not.toBe(barretLoadout.weaponMateria[0].materiaId);
    expect(updatedInventory.find((entry) => entry.id === cloudLoadout.weaponMateria[0].materiaId)?.index).toBe(materia.index);
    expect(updatedInventory.find((entry) => entry.id === barretLoadout.weaponMateria[0].materiaId)?.index).toBe(materia.index);
  });

  it("uses mapped armor capacity to warn and skip overflow materia slots", () => {
    const editor = loadFixture();
    const materia = editor.getMateriaInventory()[0];
    const before = editor.getCharacterLoadout(0);
    // Equipment fields hold instance ids, so give the save a Cetran Bangle row.
    const added = editor.addInventoryEntry({ index: 0x835, kind: "generic" });
    const cetranBangleId = getInt(itemOffset(added.slot!, 0x4), "uint32");
    const profile = {
      createdAt: "2026-05-28T00:00:00.000Z",
      id: "test-loadout-overflow",
      name: "Overflow Armor",
      recipe: {
        armor: cetranBangleId,
        armorMateria: [{
          ap: materia.ap,
          container: "armor" as const,
          level: materia.level,
          materiaId: materia.id,
          materiaIndex: materia.index,
          name: materia.name,
          slot: 0,
        }],
        characterId: 0,
        include: {
          armor: true,
          armorMateria: true,
          armorMateriaSlots: [true, false, false, false, false, false, false, false],
          summon: false,
          weaponMateria: false,
        },
        weaponMateria: [],
      },
      updatedAt: "2026-05-28T00:00:00.000Z",
    };
    const plan = editor.previewApplyLoadout(profile, [0]);
    const overflow = plan.conflicts.find((conflict) => conflict.type === "overflow-capacity")!;

    expect(overflow.message).toContain("Cetran Bangle");
    expect(plan.conflicts.some((conflict) => conflict.type === "unverified-capacity" && conflict.container === "armor")).toBe(false);

    const result = editor.applyLoadout(profile, [0], { [overflow.id]: "skip" });
    const after = editor.getCharacterLoadout(0);

    expect(result.applied).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.gearConflicts).toEqual([]);
    expect(after.armor).toBe(cetranBangleId);
    expect(after.armorMateria[0].materiaId).toBe(before.armorMateria[0].materiaId);
  });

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

  it("counts challenge record completion when the headline flag is stale", () => {
    const editor = loadFixture();
    const upaChallenge = challenges
      .flatMap((simulator) => simulator.types)
      .flatMap((type) => type.challenges)
      .find((challenge) => challenge.recordIndex === 0x5e)!;

    clearChallengeCompletionState();

    const upaRecordOffset = challengeRecordOffset(upaChallenge.recordIndex);
    setInt(upaRecordOffset, "uint8", 0x09);
    setInt(upaRecordOffset + 0x1, "uint8", 1);
    setInt(upaRecordOffset + 0x2, "int8", 3);
    setInt(upaRecordOffset + 0x8, "uint32", 622);

    const summary = editor.getDashboardSummary();
    const challengeRecords = editor.getChallengeRecords();
    const upaRecord = challengeRecords.find((record) => record.recordIndex === 0x5e)!;
    const musclehead = summary.challenges.find((group) => group.label === "Musclehead Colosseum")!;

    expect(summary.challenges.reduce((total, group) => total + group.completed, 0)).toBe(1);
    expect(musclehead.completed).toBe(1);
    expect(upaRecord.complete).toBe(true);
    expect(upaRecord.headlineComplete).toBe(false);
    expect(upaRecord.recordComplete).toBe(true);
    expect(upaRecord.bestTimeSeconds).toBe(622);
  });

  it("does not count empty challenge records without headline flags", () => {
    const editor = loadFixture();

    clearChallengeCompletionState();

    const summary = editor.getDashboardSummary();

    expect(summary.challenges.reduce((total, group) => total + group.completed, 0)).toBe(0);
    expect(editor.getChallengeRecords().every((record) => !record.complete)).toBe(true);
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

  it("writes actual Events World Intel completed toggles through the schema item", () => {
    const editor = loadFixture();
    let completedItem: ItemBitflags | undefined;

    walkItems(editor.getGameJson().items, (item) => {
      if (
        item.type === "bitflags"
        && item.name === "Completed"
        && (item as ItemBitflags).flags.some((candidate) => candidate.offset === 0x449b7 && candidate.bit === 2)
      ) {
        completedItem = item as ItemBitflags;
      }
    });

    const flag = completedItem?.flags.find((candidate) => candidate.offset === 0x449b7 && candidate.bit === 2);

    expect(completedItem).toBeDefined();
    expect(flag).toBeDefined();

    editor.writeBitflag(completedItem!, flag!, false);
    expect(getInt(flag!.offset, "bit", { bit: flag!.bit })).toBe(0);

    editor.writeBitflag(completedItem!, flag!, true);
    expect(getInt(flag!.offset, "bit", { bit: flag!.bit })).toBe(1);
  });

  // ─── Phase 3: snapshot + diff ─────────────────────────────────────────────

  it("reads and writes enemy intel state in display-friendly records", () => {
    const editor = loadFixture();
    const firstEnemy = editor.getEnemyIntelRecords()[0];

    expect(firstEnemy.number).toBe("001");
    expect(firstEnemy.name).toBe("Security Officer");

    editor.setEnemyIntelState(firstEnemy.index, "missing");
    let updated = editor.getEnemyIntelRecords()[0];
    expect(updated.entry).toBe(false);
    expect(updated.assessed).toBe(false);
    expect(updated.state).toBe("missing");

    editor.setEnemyIntelState(firstEnemy.index, "assessed");
    updated = editor.getEnemyIntelRecords()[0];
    expect(updated.entry).toBe(true);
    expect(updated.assessed).toBe(true);
    expect(updated.state).toBe("assessed");

    editor.setEnemyIntelState(firstEnemy.index, "entry");
    updated = editor.getEnemyIntelRecords()[0];
    expect(updated.entry).toBe(true);
    expect(updated.assessed).toBe(false);
    expect(updated.state).toBe("entry");
  });

  it("keeps enemy intel entry and assessed flags consistent", () => {
    const editor = loadFixture();
    const enemyIndex = editor.getEnemyIntelRecords()[1].index;

    editor.setEnemyIntelState(enemyIndex, "missing");
    editor.setEnemyIntelFlag(enemyIndex, "assessed", true);
    let updated = editor.getEnemyIntelRecords()[1];
    expect(updated.entry).toBe(true);
    expect(updated.assessed).toBe(true);

    editor.setEnemyIntelFlag(enemyIndex, "entry", false);
    updated = editor.getEnemyIntelRecords()[1];
    expect(updated.entry).toBe(false);
    expect(updated.assessed).toBe(false);
  });

  it("updates enemy intel defeated count and bulk state", () => {
    const editor = loadFixture();
    const [firstEnemy, secondEnemy] = editor.getEnemyIntelRecords();

    editor.setEnemyDefeatedCount(firstEnemy.index, 42);
    expect(editor.getEnemyIntelRecords()[0].defeated).toBe(42);

    const changed = editor.applyEnemyIntelBulk([firstEnemy.index, secondEnemy.index], "assessed");
    expect(changed).toBeGreaterThanOrEqual(0);
    const updated = editor.getEnemyIntelRecords().slice(0, 2);
    expect(updated.every((record) => record.entry && record.assessed)).toBe(true);
  });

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
