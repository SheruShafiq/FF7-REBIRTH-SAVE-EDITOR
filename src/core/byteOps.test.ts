import { afterEach, describe, expect, it } from "vitest";

import { getBitflag, getInt, setActiveDataView, setBitflag, setInt } from "./byteOps";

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
});
