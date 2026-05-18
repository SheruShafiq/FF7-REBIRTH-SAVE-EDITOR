declare global {
  interface Number {
    toBinary(length?: number): string;
    toBitCount(): number;
    toHex(length?: number): string;
  }

  interface String {
    format(...args: (number | string)[]): string;
    splitInt(): number[];
  }
}

Number.prototype.toBinary = function toBinary(length = 8): string {
  return (this.valueOf() >>> 0).toString(2).padStart(length, "0");
};

Number.prototype.toBitCount = function toBitCount(): number {
  let value = this.valueOf() >>> 0;
  let count = 0;

  while (value) {
    count += value & 1;
    value >>>= 1;
  }

  return count;
};

Number.prototype.toHex = function toHex(length = 0): string {
  return (this.valueOf() >>> 0).toString(16).padStart(length, "0");
};

String.prototype.format = function format(...args: (number | string)[]): string {
  return this.valueOf().replace(/\{(\d+)\}/g, (_match, index) => `${args[index] ?? ""}`);
};

String.prototype.splitInt = function splitInt(): number[] {
  return Array.from(this.valueOf().matchAll(/\d+/g), (match) => parseInt(match[0], 10));
};

export {};
