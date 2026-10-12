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
  // Unshifted mask covering exactly `bitLength` bits.
  const fieldMask = dataTypeValue >>> (dataTypeLength * 8 - bitLength);
  const keepMask = (dataTypeValue ^ (fieldMask << bitStart)) >>> 0;

  // Mask the injected value to the field width so it can never spill into
  // sibling bits, and normalise to an unsigned 32-bit pattern.
  return (((valueToInject & fieldMask) << bitStart) | (number & keepMask)) >>> 0;
}

/**
 * Throws a RangeError unless `[offset, offset + length)` lies inside the view.
 * Saves are validated on load, so an out-of-range access is a programming
 * error; failing loudly before any byte is touched keeps writes all-or-nothing.
 */
export function assertInBounds(view: DataView, offset: number, length = 1): void {
  if (!Number.isInteger(offset) || offset < 0 || offset + length > view.byteLength) {
    throw new RangeError(
      `Save offset ${formatOffset(offset)} (+${length} byte${length === 1 ? "" : "s"}) is outside the loaded save (${view.byteLength} bytes).`,
    );
  }
}

function assertBitIndex(bit: number): void {
  if (!Number.isInteger(bit) || bit < 0 || bit > 7) {
    throw new RangeError(`Bit index ${bit} must be an integer between 0 and 7.`);
  }
}

function formatOffset(offset: number): string {
  return Number.isInteger(offset) && offset >= 0 ? `0x${offset.toString(16)}` : String(offset);
}

/** Inclusive integer range representable by an integer data type. */
export function dataTypeRange(dataType: Exclude<DataType, "boolean" | "float32" | "int64" | "uint64" | "string">): [number, number] {
  switch (dataType) {
    case "bit":
      return [0, 1];
    case "lower4":
    case "upper4":
      return [0, 0xf];
    case "int8":
      return [-0x80, 0x7f];
    case "uint8":
      return [0, 0xff];
    case "int16":
      return [-0x8000, 0x7fff];
    case "uint16":
      return [0, 0xffff];
    case "int24":
      return [-0x800000, 0x7fffff];
    case "uint24":
      return [0, 0xffffff];
    case "int32":
      return [-0x80000000, 0x7fffffff];
    case "uint32":
      return [0, 0xffffffff];
  }
}

function clampInteger(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) {
    return Math.max(min, Math.min(max, 0));
  }

  return Math.max(min, Math.min(max, Math.trunc(value)));
}

/** Encodes a non-negative decimal integer as packed BCD (12 -> 0x12). */
export function encodeBinaryCodedDecimal(value: number): number {
  return parseInt(String(Math.max(0, Math.trunc(value))), 16);
}

/** Decodes packed BCD (0x12 -> 12). */
export function decodeBinaryCodedDecimal(value: number): number {
  return parseInt((value >>> 0).toString(16), 10);
}

export function getBitflag(offset: number, bit: number, options: { reversed?: boolean } = {}, dataView?: DataView): boolean {
  assertBitIndex(bit);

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

  assertInBounds(view, offset, 1);
  assertBitIndex(bit);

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

  assertInBounds(view, offset, dataTypeToLength(dataType));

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

  // Decode order: bit slice -> BCD -> operations. setInt applies the exact
  // inverse (operations -> BCD -> bit slice) so values round-trip.
  if (options.binary) {
    value = extractBinary(value, options.binary.bitStart, options.binary.bitLength);
  }

  if (options.binaryCodedDecimal) {
    value = decodeBinaryCodedDecimal(value);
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

  // Validate before any byte is touched so a failing write never leaves a
  // partially modified buffer behind.
  assertInBounds(view, offset, dataTypeToLength(dataType));

  if (dataType === "bit") {
    assertBitIndex(options.bit ?? 0);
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

  if (dataType === "bit") {
    setBitflag(offset, options.bit ?? 0, Boolean(parsedValue), {}, view);
    return;
  }

  if (dataType === "float32") {
    view.setFloat32(offset, Number.isNaN(parsedValue) ? 0 : parsedValue, !options.bigEndian);
    dirtyCallback?.();
    return;
  }

  // `raw` means parsedValue is already the exact bit pattern to store.
  let raw = false;

  if (options.binaryCodedDecimal) {
    const digits = options.binary
      ? Math.floor(options.binary.bitLength / 4)
      : dataType === "lower4" || dataType === "upper4" ? 1 : dataTypeToLength(dataType) * 2;

    parsedValue = encodeBinaryCodedDecimal(clampInteger(parsedValue, 0, 10 ** digits - 1));
    raw = true;
  }

  if (options.binary) {
    const { bitLength, bitStart } = options.binary;

    if (!options.binaryCodedDecimal) {
      parsedValue = clampInteger(parsedValue, 0, 2 ** bitLength - 1);
    }

    const existing = getInt(offset, dataType, { bigEndian: options.bigEndian }, view);
    parsedValue = injectBinary(existing, parsedValue, dataType, bitStart, bitLength);
    raw = true;
  }

  if (!raw) {
    const [min, max] = dataTypeRange(dataType);
    parsedValue = clampInteger(parsedValue, min, max);
  }

  switch (dataType) {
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
