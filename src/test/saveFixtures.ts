/**
 * Shared helpers for tests that work on real save bytes: loading the fixture
 * saves, listing exactly which bytes an operation changed, and rebuilding the
 * small excerpts of game-written captures stored in `captures/`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect } from "vitest";

import { RebirthSaveEditor } from "../domain/rebirth/RebirthSaveEditor";
import { REBIRTH_SAVE_HEADER, REBIRTH_SAVE_SIZE } from "../domain/rebirth/saveLayout";

const FIXTURES = {
  /** Early game: Cloud alone, the group is split by the story. */
  early: "ff7rebirth001.sav",
  /** Late game: 150 hours, stacks above 99, everything unlocked. */
  late: "ff7rebirth005-zero-qty-rows.sav",
} as const;

export type FixtureName = keyof typeof FIXTURES;

/** `[start, end)` in absolute save offsets. */
export type ByteRange = readonly [start: number, end: number];

const fixtureCache = new Map<FixtureName, ArrayBuffer>();

export function fixtureBytes(name: FixtureName): ArrayBuffer {
  let cached = fixtureCache.get(name);

  if (!cached) {
    const file = readFileSync(path.resolve(process.cwd(), "src/test/fixtures", FIXTURES[name]));
    cached = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
    fixtureCache.set(name, cached);
  }

  return cached.slice(0);
}

export function openFixture(name: FixtureName, prepare?: (view: DataView) => void): RebirthSaveEditor {
  const bytes = fixtureBytes(name);

  prepare?.(new DataView(bytes));

  const editor = new RebirthSaveEditor();
  editor.loadArrayBuffer("ff7rebirth001.sav", bytes);

  return editor;
}

/** Offsets of every byte that differs, in ascending order. */
export function changedOffsets(before: ArrayBuffer, after: ArrayBuffer): number[] {
  if (before.byteLength !== after.byteLength) {
    throw new Error("Both buffers must have the same size.");
  }

  const words = Math.floor(before.byteLength / 4);
  const beforeWords = new Uint32Array(before, 0, words);
  const afterWords = new Uint32Array(after, 0, words);
  const beforeBytes = new Uint8Array(before);
  const afterBytes = new Uint8Array(after);
  const offsets: number[] = [];
  const compareBytes = (start: number, end: number) => {
    for (let offset = start; offset < end; offset += 1) {
      if (beforeBytes[offset] !== afterBytes[offset]) offsets.push(offset);
    }
  };

  for (let word = 0; word < words; word += 1) {
    if (beforeWords[word] !== afterWords[word]) compareBytes(word * 4, word * 4 + 4);
  }
  compareBytes(words * 4, before.byteLength);

  return offsets;
}

export function hexOffsets(offsets: readonly number[]): string[] {
  return offsets.map((offset) => `0x${offset.toString(16)}`);
}

/** The save as it was at the last look, so that many small edits can be followed quickly. */
const lastSeen = new WeakMap<DataView, Uint32Array>();

/** Runs `operation` and returns the offsets of every byte it changed, in ascending order. */
export function trackChanges(editor: RebirthSaveEditor, operation: () => void): number[] {
  const { dataView } = editor.getSaveFile();
  const live = new Uint32Array(dataView.buffer);
  const before = lastSeen.get(dataView) ?? new Uint32Array(live.length);

  before.set(live);
  lastSeen.set(dataView, before);
  operation();

  const offsets: number[] = [];

  for (let word = 0; word < live.length; word += 1) {
    if (live[word] === before[word]) continue;

    for (let byte = 0; byte < 4; byte += 1) {
      if ((((live[word] ^ before[word]) >>> (byte * 8)) & 0xff) !== 0) offsets.push(word * 4 + byte);
    }
  }

  return offsets;
}

/**
 * Runs `operation` and fails when it changed a byte outside `allowed`.
 * Write the ranges as literal offsets, not as the constants under test:
 * a test that shares its constant with the writer cannot notice a wrong one.
 */
export function onlyChanges(editor: RebirthSaveEditor, allowed: readonly ByteRange[], operation: () => void): number[] {
  const changed = trackChanges(editor, operation);
  const stray = changed.filter((offset) => !allowed.some(([start, end]) => offset >= start && offset < end));

  expect(hexOffsets(stray), "bytes changed outside the allowed ranges").toEqual([]);

  return changed;
}

/** Hex byte strings keyed by hex start offset, cut from one game-written save. */
export type CaptureExcerpt = Record<string, string>;

/** Rebuilds an otherwise empty save from an excerpt. */
export function captureView(excerpt: CaptureExcerpt): DataView {
  const bytes = new Uint8Array(REBIRTH_SAVE_SIZE);

  bytes.set(REBIRTH_SAVE_HEADER);

  for (const [start, hex] of Object.entries(excerpt)) {
    const offset = Number(start);

    for (let index = 0; index < hex.length / 2; index += 1) {
      bytes[offset + index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
    }
  }

  return new DataView(bytes.buffer);
}

export function readCaptures<T>(fileName: string): T {
  return JSON.parse(readFileSync(path.resolve(process.cwd(), "src/test/captures", fileName), "utf8")) as T;
}
