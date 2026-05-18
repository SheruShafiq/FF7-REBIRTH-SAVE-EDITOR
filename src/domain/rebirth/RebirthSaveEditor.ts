import "../../core/prototype";

import { getBitflag, getInt, setBitflag, setInt } from "../../core/byteOps";
import {
  getCurrentGameJson,
  getItem,
  initializeEditorContext,
  notifyAfterSet,
  resetEditorContext,
  runHook,
  setEditorDataView,
  utilsExists,
} from "../../core/editorContext";
import { clone } from "../../core/format";
import type {
  BulkAddOptions,
  BulkAddResult,
  ExperimentalProgressReport,
  FeatureSection,
  SaveFile,
} from "../../core/model";
import type { GameJson, Item, ItemBitflag, ItemBitflagChecked, ItemBitflags, ItemInt } from "../../core/types";
import { bulkAdd, bulkAddCategories, getInventorySnapshot } from "./bulkInventory";
import { scanExperimentalProgress, writeExperimentalCandidate } from "./experimentalProgress";
import * as hooks from "./hooks";
import template from "./template";

const VALID_FILE_NAME = /^ff7rebirth([0-9]+)\.sav$/i;

export class RebirthSaveEditor {
  private saveFile?: SaveFile;
  private gameJson?: GameJson;

  async load(file: File): Promise<SaveFile> {
    return this.loadArrayBuffer(file.name, await file.arrayBuffer());
  }

  loadArrayBuffer(filename: string, buffer: ArrayBuffer): SaveFile {
    const validation = validateRebirthSave(filename, buffer);
    const workingBuffer = buffer.slice(0);
    const dataView = new DataView(workingBuffer);

    this.saveFile = {
      filename,
      originalBytes: buffer.slice(0),
      dataView,
      dirty: false,
      validation,
    };

    if (validation.isValid) {
      this.gameJson = initializeEditorContext(template, hooks, dataView, () => {
        if (this.saveFile) {
          this.saveFile.dirty = true;
        }
      });
    } else {
      resetEditorContext();
      setEditorDataView(dataView);
      this.gameJson = undefined;
    }

    return this.getSaveFile();
  }

  reset(): void {
    this.saveFile = undefined;
    this.gameJson = undefined;
    resetEditorContext();
  }

  getSaveFile(): SaveFile {
    if (!this.saveFile) {
      throw new Error("No save file is loaded.");
    }

    return {
      ...this.saveFile,
    };
  }

  getGameJson(): GameJson {
    this.assertLoaded();
    return getCurrentGameJson();
  }

  getFeatureSections(): FeatureSection[] {
    const gameJson = this.getGameJson();
    const rootTabs = gameJson.items.find((item) => item.type === "tabs") as Extract<Item, { type: "tabs" }> | undefined;

    const sections: FeatureSection[] = (rootTabs?.items || []).map((tab, index) => ({
      hidden: tab.hidden,
      id: tab.id || slugify(tab.name || `section-${index}`),
      kind: "schema",
      label: tab.name || `Section ${index + 1}`,
      items: tab.items,
    }));

    sections.push({
      hidden: true,
      id: "experimental-progress",
      kind: "experimental",
      label: "Experimental",
      items: [],
    });

    return sections;
  }

  getBulkAddCategories(): typeof bulkAddCategories {
    return bulkAddCategories;
  }

  getInventorySnapshot(): ReturnType<typeof getInventorySnapshot> {
    this.assertLoaded();

    return getInventorySnapshot();
  }

  bulkAdd(options: BulkAddOptions): BulkAddResult {
    this.assertLoaded();

    return bulkAdd(options);
  }

  getExperimentalProgressReport(): ExperimentalProgressReport {
    this.assertLoaded();

    return scanExperimentalProgress(this.getGameJson(), this.saveFile!.dataView);
  }

  writeExperimentalCandidate(id: string, value: boolean | number): void {
    this.assertLoaded();

    const report = this.getExperimentalProgressReport();
    const candidate = report.candidates.find((entry) => entry.id === id);

    if (!candidate) {
      throw new Error(`Unknown experimental candidate: ${id}`);
    }

    writeExperimentalCandidate(candidate, value, this.saveFile!.dataView);
    this.saveFile!.dirty = true;
  }

  read(path: string): unknown {
    const item = getItem(path);

    if (!item) {
      return undefined;
    }

    if (item.type === "variable") {
      return this.readInt(item as ItemInt);
    }

    if (item.type === "bitflags") {
      return this.readBitflags(item as ItemBitflags);
    }

    return item;
  }

  write(path: string, value: number | string | boolean): void {
    const item = getItem(path);

    if (!item) {
      throw new Error(`Unknown save field: ${path}`);
    }

    if (item.type === "variable") {
      this.writeInt(item as ItemInt, value);
    }
  }

  readInt(item: ItemInt): number {
    const prepared = this.prepareItem(item);
    const overridden = runHook<[boolean, number | undefined]>("overrideGetInt", prepared);

    if (overridden?.[0]) {
      return Number(overridden[1] ?? 0);
    }

    return getInt(prepared.offset, prepared.dataType as Exclude<ItemInt["dataType"], "int64" | "uint64" | "string">, {
      bigEndian: prepared.bigEndian,
      binaryCodedDecimal: prepared.binaryCodedDecimal,
      binary: prepared.binary,
      bit: prepared.bit,
      operations: prepared.operations,
    });
  }

  writeInt(item: ItemInt, value: number | string | boolean): void {
    const prepared = this.prepareItem(item);
    const normalized = typeof value === "boolean" ? (value ? 1 : 0) : value;
    let isOverriden = false;

    if (utilsExists("overrideSetInt")) {
      isOverriden = Boolean(runHook("overrideSetInt", prepared, `${normalized}`));
    }

    if (!isOverriden) {
      setInt(
        prepared.offset,
        prepared.dataType as Exclude<ItemInt["dataType"], "int64" | "uint64" | "string">,
        normalized,
        {
          bigEndian: prepared.bigEndian,
          binaryCodedDecimal: prepared.binaryCodedDecimal,
          binary: prepared.binary,
          bit: prepared.bit,
          operations: prepared.operations,
        },
        prepared.dataViewAltKey,
      );
    }

    notifyAfterSet(prepared);
  }

  readBitflags(item: ItemBitflags): ItemBitflagChecked[] {
    const prepared = this.prepareItem(item);
    const overridden = runHook<[boolean, ItemBitflagChecked[]]>("overrideGetInt", prepared);

    if (overridden?.[0]) {
      return overridden[1];
    }

    return prepared.flags.map((flag) => ({
      ...flag,
      checked: getBitflag(flag.offset, flag.bit, {
        reversed: prepared.reversed || flag.reversed,
      }),
    }));
  }

  writeBitflag(item: ItemBitflags, flag: ItemBitflag, checked: boolean): void {
    const prepared = this.prepareItem(item);
    let isOverriden = false;

    if (utilsExists("overrideSetInt")) {
      isOverriden = Boolean(runHook("overrideSetInt", prepared, checked, flag));
    }

    if (!isOverriden) {
      setBitflag(flag.offset, flag.bit, checked, {
        reversed: prepared.reversed || flag.reversed,
      });
    }

    notifyAfterSet(prepared, flag);
  }

  prepareItem<T extends Item>(item: T): T {
    if (utilsExists("overrideItem")) {
      return runHook<T>("overrideItem", item) || item;
    }

    return item;
  }

  export(options: { markClean?: boolean } = {}): ArrayBuffer {
    this.assertLoaded();

    const saveFile = this.saveFile!;
    const view = saveFile.dataView;
    const bytes = new Uint8Array(view.byteLength);

    bytes.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));

    if (options.markClean !== false) {
      saveFile.dirty = false;
    }

    return bytes.buffer;
  }

  markClean(filename?: string): SaveFile {
    this.assertLoaded();

    if (filename) {
      this.saveFile!.filename = filename;
    }

    this.saveFile!.dirty = false;

    return this.getSaveFile();
  }

  clone(): RebirthSaveEditor {
    this.assertLoaded();

    const editor = new RebirthSaveEditor();
    const save = this.getSaveFile();

    editor.loadArrayBuffer(save.filename, clone(save.dataView.buffer) as ArrayBuffer);

    return editor;
  }

  private assertLoaded(): void {
    if (!this.saveFile || !this.saveFile.validation.isValid || !this.gameJson) {
      throw new Error("No valid FF7 Rebirth save is loaded.");
    }
  }
}

export function validateRebirthSave(filename: string, buffer: ArrayBuffer): SaveFile["validation"] {
  if (!VALID_FILE_NAME.test(filename)) {
    return {
      isValid: false,
      message: 'Works with "ff7rebirth{xxx}.sav" files.',
    };
  }

  if (buffer.byteLength === 0) {
    return {
      isValid: false,
      message: "The save file is empty.",
    };
  }

  return { isValid: true };
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const rebirthTemplate = template;
