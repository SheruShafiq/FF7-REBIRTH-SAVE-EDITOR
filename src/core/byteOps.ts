import type { Binary, DataType, IntOperation } from "./types";
import { getPartialValue, isPartial, makeOperations } from "./format";

let activeDataView: DataView | undefined;
let dirtyCallback: (() => void) | undefined;

interface IntOptions {
  bigEndian?: boolean;
  binary?: Binary;
  binaryCodedDecimal?: boolean;
  bit?: number;
  operations?: IntOperation[];
}

export function setActiveDataView(dataView: DataView | undefined): void {
  activeDataView = dataView;
}

export function setDirtyCallback(callback: (() => void) | undefined): void {
  dirtyCallback = callback;
}

export function getActiveDataView(dataView?: DataView): DataView {
  const resolved = dataView ?? activeDataView;

  if (!resolved) {
    throw new Error("No active save data view is loaded.");
  }

  return resolved;
}

export function cloneArrayBuffer(buffer: ArrayBuffer): ArrayBuffer {
  return buffer.slice(0);
}

export function bitToOffset(bit: number): number {
  return bit >> 3;
}

export function dataTypeToLength(dataType: Exclude<DataType, "string">): number {
  switch (dataType) {
    case "boolean":
    case "bit":
    case "lower4":
    case "upper4":
    case "int8":
    case "uint8":
      return 1;
    case "int16":
    case "uint16":
      return 2;
    case "int24":
    case "uint24":
      return 3;
    case "int32":
    case "uint32":
    case "float32":
      return 4;
    case "int64":
    case "uint64":
      return 8;
  }
}

export function dataTypeToValue(dataType: Exclude<DataType, "string">): number {
  switch (dataType) {
    case "lower4":
    case "upper4":
      return 0xf;
    case "boolean":
    case "bit":
      return 1;
    case "int8":
    case "uint8":
      return 0xff;
    case "int16":
    case "uint16":
      return 0xffff;
    case "int24":
    case "uint24":
      return 0xffffff;
    case "int32":
    case "uint32":
    case "float32":
      return 0xffffffff;
    case "int64":
    case "uint64":
      return Number.MAX_SAFE_INTEGER;
  }
}

export function extractBinary(number: number, bitStart: number, bitLength: number): number {
  const dataLength = Math.ceil((bitStart + bitLength) / 8);
  const base = 0x100 ** dataLength - 1;
  const shift = dataLength * 8 - (bitStart + bitLength);
  const mask = base >>> shift;

  return (number & mask) >>> bitStart;
}

export function injectBinary(
  number: number,
  valueToInject: number,
  dataType: Exclude<DataType, "boolean" | "int64" | "uint64" | "string">,
  bitStart: number,
  bitLength: number,
): number {
  const dataTypeLength = dataTypeToLength(dataType);
  const dataTypeValue = dataTypeToValue(dataType);
  const base = dataTypeValue >>> (dataTypeLength * 8 - bitLength);
  const mask = (dataTypeValue ^ (base << bitStart)) >>> 0;

  return (valueToInject << bitStart) | (number & mask);
}

export function getBitflag(offset: number, bit: number, options: { reversed?: boolean } = {}, dataView?: DataView): boolean {
  const byte = getInt(offset, "uint8", {}, dataView);
  const checked = (byte & (1 << bit)) !== 0;

  return options.reversed ? !checked : checked;
}

export function setBitflag(
  offset: number,
  bit: number,
  value: boolean,
  options: { reversed?: boolean } = {},
  dataView?: DataView,
): void {
  const view = getActiveDataView(dataView);
  const current = view.getUint8(offset);
  const nextValue = options.reversed ? !value : value;
  const next = nextValue ? current | (1 << bit) : current & ~(1 << bit);

  view.setUint8(offset, next);
  dirtyCallback?.();
}

export function getInt(
  offset: number,
  dataType: Exclude<DataType, "boolean" | "int64" | "uint64" | "string">,
  options: IntOptions = {},
  dataView?: DataView,
): number {
  const view = getActiveDataView(dataView);

  if (offset < 0 || offset + dataTypeToLength(dataType) > view.byteLength) {
    return 0;
  }

  let value = 0;

  switch (dataType) {
    case "bit":
      value = getBitflag(offset, options.bit ?? 0, {}, view) ? 1 : 0;
      break;
    case "lower4":
      value = view.getUint8(offset) & 0x0f;
      break;
    case "upper4":
      value = (view.getUint8(offset) & 0xf0) >>> 4;
      break;
    case "int8":
      value = view.getInt8(offset);
      break;
    case "uint8":
      value = view.getUint8(offset);
      break;
    case "int16":
      value = view.getInt16(offset, !options.bigEndian);
      break;
    case "uint16":
      value = view.getUint16(offset, !options.bigEndian);
      break;
    case "int24": {
      value = readInt24(view, offset, Boolean(options.bigEndian));
      break;
    }
    case "uint24":
      value = readUint24(view, offset, Boolean(options.bigEndian));
      break;
    case "int32":
      value = view.getInt32(offset, !options.bigEndian);
      break;
    case "uint32":
      value = view.getUint32(offset, !options.bigEndian);
      break;
    case "float32":
      value = view.getFloat32(offset, !options.bigEndian);
      break;
  }

  if (options.binary) {
    value = extractBinary(value, options.binary.bitStart, options.binary.bitLength);
  }

  if (options.binaryCodedDecimal) {
    value = parseInt(value.toString(16), 10);
  }

  if (options.operations) {
    value = makeOperations(value, options.operations);
  }

  return value;
}

export function setInt(
  offset: number,
  dataType: Exclude<DataType, "boolean" | "int64" | "uint64" | "string">,
  value: number | string,
  options: IntOptions = {},
  _dataViewAltKey = "",
): void {
  void _dataViewAltKey;

  const view = getActiveDataView();

  if (offset < 0 || offset + dataTypeToLength(dataType) > view.byteLength) {
    return;
  }

  let parsedValue = typeof value === "string" ? parseFloat(value) || 0 : value;

  if (options.operations) {
    parsedValue = makeOperations(parsedValue, options.operations, true);
  }

  if (isPartial(options.operations)) {
    const oldValue = getInt(
      offset,
      dataType,
      {
        bigEndian: options.bigEndian,
        binary: options.binary,
        binaryCodedDecimal: options.binaryCodedDecimal,
      },
      view,
    );

    parsedValue = getPartialValue(oldValue, parsedValue, options.operations!);
  }

  if (options.binary) {
    const existing = getInt(offset, dataType, { bigEndian: options.bigEndian }, view);
    parsedValue = injectBinary(existing, parsedValue, dataType, options.binary.bitStart, options.binary.bitLength);
  }

  if (options.binaryCodedDecimal) {
    parsedValue = parseInt(String(parsedValue).padStart(dataTypeToLength(dataType) * 2, "0"), 16);
  }

  switch (dataType) {
    case "bit":
      setBitflag(offset, options.bit ?? 0, Boolean(parsedValue), {}, view);
      return;
    case "lower4": {
      const current = view.getUint8(offset);
      view.setUint8(offset, (current & 0xf0) | (parsedValue & 0x0f));
      break;
    }
    case "upper4": {
      const current = view.getUint8(offset);
      view.setUint8(offset, (current & 0x0f) | ((parsedValue & 0x0f) << 4));
      break;
    }
    case "int8":
      view.setInt8(offset, parsedValue);
      break;
    case "uint8":
      view.setUint8(offset, parsedValue);
      break;
    case "int16":
      view.setInt16(offset, parsedValue, !options.bigEndian);
      break;
    case "uint16":
      view.setUint16(offset, parsedValue, !options.bigEndian);
      break;
    case "int24":
      writeInt24(view, offset, parsedValue, Boolean(options.bigEndian));
      break;
    case "uint24":
      writeUint24(view, offset, parsedValue, Boolean(options.bigEndian));
      break;
    case "int32":
      view.setInt32(offset, parsedValue, !options.bigEndian);
      break;
    case "uint32":
      view.setUint32(offset, parsedValue, !options.bigEndian);
      break;
    case "float32":
      view.setFloat32(offset, parsedValue, !options.bigEndian);
      break;
  }

  dirtyCallback?.();
}

function readUint24(view: DataView, offset: number, bigEndian: boolean): number {
  const a = view.getUint8(offset);
  const b = view.getUint8(offset + 1);
  const c = view.getUint8(offset + 2);

  return bigEndian ? (a << 16) | (b << 8) | c : a | (b << 8) | (c << 16);
}

function readInt24(view: DataView, offset: number, bigEndian: boolean): number {
  const value = readUint24(view, offset, bigEndian);

  return value & 0x800000 ? value | 0xff000000 : value;
}

function writeUint24(view: DataView, offset: number, value: number, bigEndian: boolean): void {
  if (bigEndian) {
    view.setUint8(offset, (value >>> 16) & 0xff);
    view.setUint8(offset + 1, (value >>> 8) & 0xff);
    view.setUint8(offset + 2, value & 0xff);
  } else {
    view.setUint8(offset, value & 0xff);
    view.setUint8(offset + 1, (value >>> 8) & 0xff);
    view.setUint8(offset + 2, (value >>> 16) & 0xff);
  }
}

function writeInt24(view: DataView, offset: number, value: number, bigEndian: boolean): void {
  writeUint24(view, offset, value & 0xffffff, bigEndian);
}
