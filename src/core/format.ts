import type { DataType, IntOperation, IntOperationConvert, ItemInt, ObjectKeyValue, TimeUnit } from "./types";
import { dataTypeToLength, dataTypeToValue } from "./byteOps";

export function clone<T>(obj: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(obj);
  }

  return JSON.parse(JSON.stringify(obj)) as T;
}

/** Fills `{0}`, `{1}`, ... in schema names such as "Slot {0}". */
export function fillPlaceholders(text: string, ...args: (number | string)[]): string {
  return text.replace(/\{(\d+)\}/g, (_match, index) => `${args[index] ?? ""}`);
}

/** Every whole number in a schema id: "abilities-2-7" -> [2, 7]. */
export function numbersInId(id: string): number[] {
  return Array.from(id.matchAll(/\d+/g), (match) => parseInt(match[0], 10));
}

export function getObjKey(obj: object, index: number): string {
  return Object.keys(obj)[index] ?? "";
}

export function getIntMin(item: ItemInt): number {
  if (item.min !== undefined) {
    return item.min;
  }

  if (item.dataType === "float32") {
    return -10000;
  }

  if (["int8", "int16", "int24", "int32", "int64"].includes(item.dataType)) {
    return -Math.ceil(dataTypeToValue(item.dataType as Exclude<DataType, "string">) / 2);
  }

  return 0;
}

export function getIntMax(item: ItemInt): number {
  if (item.max !== undefined) {
    return item.max;
  }

  if (item.binary) {
    const dataTypeLength = dataTypeToLength(item.dataType);
    const dataTypeValue = dataTypeToValue(item.dataType);

    return dataTypeValue >>> (dataTypeLength * 8 - item.binary.bitLength);
  }

  if (["int8", "int16", "int24", "int32", "int64"].includes(item.dataType)) {
    return Math.floor(dataTypeToValue(item.dataType as Exclude<DataType, "string">) / 2);
  }

  if (item.dataType === "float32") {
    return 10000;
  }

  if (["bit", "boolean"].includes(item.dataType)) {
    return 1;
  }

  return dataTypeToValue(item.dataType);
}

export function isPartial(operations: IntOperation[] = []): boolean {
  return operations.some((operation) => ["convert", "date"].includes(getObjKey(operation, 0)));
}

export function getPartialValue(oldValue: number, newValue: number, operations: IntOperation[]): number {
  const calcValue = makeOperations(makeOperations(oldValue, operations), operations, true);

  // Removes floating point noise, which would otherwise be cut to one unit less.
  return round(oldValue - calcValue + newValue, 6);
}

export function makeOperations(value: number, operations: IntOperation[] = [], reversed = false): number {
  operations.forEach((operation) => {
    const operationSymbol = getObjKey(operation, 0);
    const operand = operation[operationSymbol] as number | IntOperationConvert;

    switch (operationSymbol) {
      case "+":
        value = reversed ? value - (operand as number) : value + (operand as number);
        break;
      case "-":
        value = reversed ? value + (operand as number) : value - (operand as number);
        break;
      case "*":
        value = reversed ? value / (operand as number) : value * (operand as number);
        break;
      case "/":
        value = reversed ? value * (operand as number) : value / (operand as number);
        break;
      case "convert":
      case "date": {
        const convert = operand as IntOperationConvert;
        value = reversed
          ? unitValueToTimestamp(value, convert.to, convert.from)
          : timestampToUnitValue(value, convert.from, convert.to);
        break;
      }
      case "round":
        value = round(value, operand as number);
        break;
      case "roundCeil":
        value = Math.ceil(value);
        break;
      case "roundFloor":
        value = Math.floor(value);
        break;
    }
  });

  return value;
}

export function objToArrayKeyValue<T>(obj: object, order?: number[]): ObjectKeyValue<T>[] {
  const array = Object.entries(obj).map(([key, value]) => ({ key, value: value as T }));

  if (order) {
    array.sort((a, b) => {
      const indexA = order.indexOf(parseInt(a.key, 10));
      const indexB = order.indexOf(parseInt(b.key, 10));

      return (indexA === -1 ? 9999 : indexA) - (indexB === -1 ? 9999 : indexB);
    });
  }

  return array;
}

export function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;

  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function toMilliseconds(value: number, unit: TimeUnit): number {
  switch (unit) {
    case "milliseconds":
      return value;
    case "seconds":
      return value * 1000;
    case "minutes":
      return value * 60_000;
    case "hours":
      return value * 3_600_000;
    case "day":
      return value * 86_400_000;
    case "month":
      return value * 30 * 86_400_000;
    case "year":
      return value * 365 * 86_400_000;
  }
}

export function timestampToUnitValue(timestamp: number, entry: TimeUnit, output: TimeUnit): number {
  // Rounding first: 2.01 s is 2009.9999999999998 ms in floating point.
  const totalMs = Math.round(toMilliseconds(timestamp, entry));

  switch (output) {
    case "hours":
      return Math.floor(totalMs / 3_600_000);
    case "minutes":
      return Math.floor(totalMs / 60_000) % 60;
    case "seconds":
      return Math.floor(totalMs / 1000) % 60;
    case "milliseconds":
      return Math.floor(totalMs % 1000);
    case "day":
      return Math.floor(totalMs / 86_400_000);
    case "month":
      return Math.floor(totalMs / (30 * 86_400_000));
    case "year":
      return Math.floor(totalMs / (365 * 86_400_000));
  }
}

export function unitValueToTimestamp(value: number, entry: TimeUnit, output: TimeUnit): number {
  const totalMs = toMilliseconds(value, entry);

  switch (output) {
    case "milliseconds":
      return totalMs;
    case "seconds":
      return totalMs / 1000;
    case "minutes":
      return totalMs / 60_000;
    case "hours":
      return totalMs / 3_600_000;
    case "day":
      return totalMs / 86_400_000;
    case "month":
      return totalMs / (30 * 86_400_000);
    case "year":
      return totalMs / (365 * 86_400_000);
  }
}
