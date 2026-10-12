import { afterEach, describe, expect, it } from "vitest";

import { getBitflag, getInt, injectBinary, setActiveDataView, setBitflag, setInt } from "./byteOps";

describe("byteOps", () => {
  afterEach(() => setActiveDataView(undefined));

  it("reads and writes little-endian signed and unsigned integers", () => {
    const dataView = new DataView(new ArrayBuffer(12));
    setActiveDataView(dataView);

    setInt(0, "uint32", 0x12345678);
    setInt(4, "int32", -42);
    setInt(8, "float32", 12.5);

    expect(getInt(0, "uint32")).toBe(0x12345678);
    expect(getInt(4, "int32")).toBe(-42);
    expect(getInt(8, "float32")).toBe(12.5);
  });

  it("reads and writes bit flags", () => {
    const dataView = new DataView(new ArrayBuffer(1));
    setActiveDataView(dataView);

    setBitflag(0, 3, true);

    expect(getBitflag(0, 3)).toBe(true);
    expect(getInt(0, "uint8")).toBe(0b00001000);
  });

  it("writes binary slices without disturbing sibling bits", () => {
    const dataView = new DataView(new ArrayBuffer(1));
    setActiveDataView(dataView);

    setInt(0, "uint8", 0xff);
    setInt(0, "uint8", 0b001, { binary: { bitStart: 2, bitLength: 3 } });

    expect(getInt(0, "uint8")).toBe(0b11100111);
    expect(getInt(0, "uint8", { binary: { bitStart: 2, bitLength: 3 } })).toBe(0b001);
  });

  it("edits one component of a converted time value", () => {
    const dataView = new DataView(new ArrayBuffer(4));
    setActiveDataView(dataView);

    setInt(0, "uint32", 3723);
    setInt(0, "uint32", 5, {
      operations: [{ convert: { from: "seconds", to: "minutes" } }],
    });

    expect(getInt(0, "uint32")).toBe(3903);
    expect(getInt(0, "uint32", { operations: [{ convert: { from: "seconds", to: "hours" } }] })).toBe(1);
    expect(getInt(0, "uint32", { operations: [{ convert: { from: "seconds", to: "minutes" } }] })).toBe(5);
    expect(getInt(0, "uint32", { operations: [{ convert: { from: "seconds", to: "seconds" } }] })).toBe(3);
  });

  it("masks injected binary values to the field width", () => {
    // A 3-bit field at bit 2 must never spill into sibling bits.
    expect(injectBinary(0b00000000, 0b11111, "uint8", 2, 3)).toBe(0b00011100);
    expect(injectBinary(0xff, 0, "uint8", 2, 3)).toBe(0b11100011);
    expect(injectBinary(0x80000000, 1, "uint32", 31, 1)).toBe(0x80000000);
    expect(injectBinary(0, 1, "uint32", 31, 1)).toBe(0x80000000);
  });

  it("clamps binary slice writes to the slice range", () => {
    const dataView = new DataView(new ArrayBuffer(1));
    setActiveDataView(dataView);

    setInt(0, "uint8", 0b10000011);
    setInt(0, "uint8", 99, { binary: { bitStart: 2, bitLength: 3 } });

    expect(getInt(0, "uint8")).toBe(0b10011111);
    expect(getInt(0, "uint8", { binary: { bitStart: 2, bitLength: 3 } })).toBe(0b111);
  });

  it("clamps unsigned writes to the type range instead of wrapping", () => {
    const dataView = new DataView(new ArrayBuffer(8));
    setActiveDataView(dataView);

    setInt(0, "uint16", 70000);
    expect(getInt(0, "uint16")).toBe(0xffff);

    setInt(0, "uint16", -5);
    expect(getInt(0, "uint16")).toBe(0);

    setInt(2, "uint8", 256);
    expect(getInt(2, "uint8")).toBe(0xff);

    setInt(4, "uint32", 0x1_0000_0000);
    expect(getInt(4, "uint32")).toBe(0xffffffff);
  });

  it("clamps signed writes to the type range", () => {
    const dataView = new DataView(new ArrayBuffer(8));
    setActiveDataView(dataView);

    setInt(0, "int8", 200);
    expect(getInt(0, "int8")).toBe(127);

    setInt(0, "int8", -200);
    expect(getInt(0, "int8")).toBe(-128);

    setInt(2, "int16", 40000);
    expect(getInt(2, "int16")).toBe(0x7fff);

    setInt(4, "int32", -0x1_0000_0000);
    expect(getInt(4, "int32")).toBe(-0x80000000);
  });

  it("round-trips binary-coded decimal values", () => {
    const dataView = new DataView(new ArrayBuffer(4));
    setActiveDataView(dataView);

    setInt(0, "uint8", 12, { binaryCodedDecimal: true });
    expect(getInt(0, "uint8")).toBe(0x12);
    expect(getInt(0, "uint8", { binaryCodedDecimal: true })).toBe(12);

    setInt(1, "uint16", 1234, { binaryCodedDecimal: true });
    expect(getInt(1, "uint16", { binaryCodedDecimal: true })).toBe(1234);

    // Overflowing BCD clamps to the largest representable decimal.
    setInt(3, "uint8", 250, { binaryCodedDecimal: true });
    expect(getInt(3, "uint8", { binaryCodedDecimal: true })).toBe(99);
  });

  it("round-trips binary-coded decimal values inside a bit slice", () => {
    const dataView = new DataView(new ArrayBuffer(2));
    setActiveDataView(dataView);

    setInt(0, "uint16", 0xffff);
    const options = { binary: { bitStart: 4, bitLength: 8 }, binaryCodedDecimal: true };

    setInt(0, "uint16", 12, options);

    expect(getInt(0, "uint16", options)).toBe(12);
    expect(getInt(0, "uint16")).toBe(0xf12f);
  });

  it("throws before mutating on out-of-bounds writes", () => {
    const dataView = new DataView(new ArrayBuffer(4));
    setActiveDataView(dataView);

    setInt(0, "uint32", 0x01020304);

    expect(() => setInt(2, "uint32", 0)).toThrow(RangeError);
    expect(() => setInt(-1, "uint8", 0)).toThrow(RangeError);
    expect(() => setBitflag(4, 0, true)).toThrow(RangeError);
    expect(() => setBitflag(0, 8, true)).toThrow(RangeError);
    expect(() => setInt(0, "bit", 1, { bit: 9 })).toThrow(RangeError);
    expect(getInt(0, "uint32")).toBe(0x01020304);
  });

  it("treats out-of-bounds reads as programming errors too", () => {
    const dataView = new DataView(new ArrayBuffer(4));
    setActiveDataView(dataView);

    expect(() => getInt(2, "uint32")).toThrow(RangeError);
    expect(() => getBitflag(4, 0)).toThrow(RangeError);
  });
});
