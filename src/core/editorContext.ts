/* eslint-disable @typescript-eslint/no-explicit-any */
import "./prototype";

import { getInt, setActiveDataView, setDirtyCallback } from "./byteOps";
import { clone, getObjKey } from "./format";

import type {
  GameJson,
  Item,
  ItemBitflag,
  ItemBitflags,
  ItemChecksum,
  ItemComponent,
  ItemContainer,
  ItemIntCondition,
  LogicalOperator,
  Resource,
  ResourceGroups,
} from "./types";

interface ItemParent {
  id: string;
  index: number;
}

interface ParseItemOptions {
  checksumsDisabled?: boolean;
}

interface EditorContextState {
  dataView?: DataView;
  gameJson: GameJson;
  hooks: Record<string, (...args: any[]) => any>;
  onDirty?: () => void;
  template: GameJson;
}

const emptyTemplate: GameJson = {
  validator: {
    platforms: {},
    text: "",
    error: "",
  },
  items: [],
};

let checksums: ItemChecksum[] = [];
let state: EditorContextState = {
  gameJson: emptyTemplate,
  hooks: {},
  template: emptyTemplate,
};

export function initializeEditorContext(
  template: GameJson,
  hooks: Record<string, (...args: any[]) => any>,
  dataView: DataView,
  onDirty?: () => void,
): GameJson {
  state = {
    dataView,
    gameJson: template,
    hooks,
    onDirty,
    template,
  };

  setActiveDataView(dataView);
  setDirtyCallback(onDirty);

  return enrichGameJson();
}

export function resetEditorContext(): void {
  state = {
    gameJson: emptyTemplate,
    hooks: {},
    template: emptyTemplate,
  };

  setActiveDataView(undefined);
  setDirtyCallback(undefined);
}

export function getCurrentGameJson(): GameJson {
  return state.gameJson;
}

export function markEditorDirty(): void {
  state.onDirty?.();
}

export function utilsExists(name: string): boolean {
  return typeof state.hooks[name] === "function";
}

export function runHook<T = unknown>(name: string, ...params: unknown[]): T | undefined {
  if (!utilsExists(name)) {
    return undefined;
  }

  return state.hooks[name](...params) as T;
}

export function enrichGameJson(): GameJson {
  checksums = [];

  let shifts: number[] = [];

  if (utilsExists("initShifts")) {
    shifts = state.hooks.initShifts(shifts);
  }

  if (utilsExists("beforeItemsParsing")) {
    state.hooks.beforeItemsParsing();
  }

  const items = state.template.items.map((item) => parseItem(item, shifts));

  state.gameJson = {
    validator: state.template.validator,
    items,
    checksums,
    resources: state.template.resources,
    resourcesGroups: state.template.resourcesGroups,
    resourcesLabels: state.template.resourcesLabels,
    resourcesOrder: state.template.resourcesOrder,
  };

  updateResources();
  updateResourcesGroups();

  if (utilsExists("onReady")) {
    state.hooks.onReady();
  }

  return state.gameJson;
}

export function getShift(shifts: number[]): number {
  return shifts.reduce((total, shift) => total + shift, 0);
}

function getOverridedShift(shifts: number[], parent: number, shift: number, shiftIndex: number): number {
  if (parent === -1) {
    return shiftIndex * shift;
  }

  const parentIndex = shifts.length - parent;

  return shifts.reduce((total, value, index) => {
    if (index < parentIndex) {
      total += value;
    } else if (index === parentIndex) {
      total += shiftIndex * shift;
    }

    return total;
  }, 0);
}

export function parseItem(
  item: Item,
  shifts: number[],
  parents: ItemParent[] = [],
  options: ParseItemOptions = {},
): Item {
  let newItem = clone(item) as any;

  ["id", "dataViewAltKey", "resource"].forEach((key) => {
    regexReplace(newItem, key, parents);
  });

  if (newItem.button?.action !== undefined) {
    regexReplace(newItem.button, "action", parents);
  }

  const instanceIndex = parents[parents.length - 1]?.index || 0;

  if (utilsExists("overrideParseItem")) {
    newItem = state.hooks.overrideParseItem(newItem, instanceIndex);
  }

  if (newItem.name !== undefined) {
    newItem.name = newItem.name.format(instanceIndex + 1);
  }

  if (utilsExists("overrideShift")) {
    shifts = state.hooks.overrideShift(item, shifts, instanceIndex);
  }

  if (newItem.offset !== undefined) {
    if (newItem.overrideShift) {
      const { parent, shift } = newItem.overrideShift;
      newItem.offset += getOverridedShift(shifts, parent, shift, instanceIndex);
    } else {
      newItem.offset += getShift(shifts);
    }
  }

  if (newItem.type === "bitflags") {
    return parseBitflags(newItem, shifts, instanceIndex);
  }

  if (newItem.type === "checksum") {
    if (newItem.control !== undefined) {
      newItem.control.offsetStart += getShift(shifts);
      newItem.control.offsetEnd += getShift(shifts);
    }

    if (options.checksumsDisabled) {
      newItem.disabled = true;
    }

    checksums.push(newItem as ItemChecksum);
  } else if (newItem.type === "component") {
    return parseComponent(newItem, parents);
  } else if (newItem.type === "container") {
    return parseContainer(newItem, shifts, parents, options);
  }

  if (newItem.disableTabIf) {
    newItem.disableTabIf = parseConditions(newItem.disableTabIf, shifts, parents);
  }

  if (newItem.items) {
    newItem.items = newItem.items.map((subitem: Item) => parseItem(subitem, shifts, parents, options));
  }

  return newItem;
}

function parseBitflags(item: ItemBitflags, shifts: number[], instanceIndex: number): ItemBitflags {
  let offsetShift = 0;

  if (item.overrideShift) {
    const { parent, shift } = item.overrideShift;
    offsetShift += getOverridedShift(shifts, parent, shift, instanceIndex);
  } else {
    offsetShift += getShift(shifts);
  }

  return {
    ...item,
    flags: item.flags.map((flag) => ({
      ...flag,
      offset: flag.offset + offsetShift,
    })),
  };
}

function parseComponent(item: ItemComponent, parents: ItemParent[]): ItemComponent {
  const props = Object.entries(item.props || {}).reduce<Record<string, unknown>>((results, [key, value]) => {
    const instance = parents.find((parent) => parent.id === value);
    results[key] = instance !== undefined ? instance.index : value;
    return results;
  }, {});

  return { ...item, props };
}

function parseConditions(
  condition: ItemIntCondition | LogicalOperator<ItemIntCondition> | string,
  shifts: number[],
  parents: ItemParent[],
): string | Item | { [x: string]: Item[] } {
  if (typeof condition === "string") {
    return condition;
  }

  if ("$and" in condition || "$or" in condition) {
    const operand = getObjKey(condition, 0) as "$and" | "$or";
    const parsedItems = condition[operand]!.map((subitem) => parseItem(subitem as Item, shifts, parents));

    return { [operand]: parsedItems };
  }

  return parseItem(condition as Item, shifts, parents);
}

function parseContainer(
  item: ItemContainer,
  shifts: number[],
  parents: ItemParent[],
  options: ParseItemOptions,
): Item {
  const parsedItem: any = {
    id: item.id,
    type: item.instanceType,
    enumeration: item.enumeration,
    resource: item.resource,
    resourceOrder: item.resourceOrder,
    indexes: true,
    defaultIndex: item.defaultIndex,
    vertical: item.vertical,
    onTabChange: item.onTabChange,
    hidden: item.hidden,
    items: [],
  };

  if (item.prependSubinstance) {
    item.prependSubinstance.forEach((subitem: any) => {
      parsedItem.items.push({
        ...subitem,
        items: subitem.items?.map((child: Item) => parseItem(child, shifts, parents, options)) || [],
      });
    });
  }

  for (let i = 0; i < item.instances; i += 1) {
    let instanceShifts: number[] = [];
    let isOverrided = false;

    if (utilsExists("overrideParseContainerItemsShifts")) {
      [isOverrided, instanceShifts] = state.hooks.overrideParseContainerItemsShifts(item, shifts, i);
    }

    if (!isOverrided) {
      instanceShifts = [...shifts, i * item.length];
    }

    const disabled = getShift(instanceShifts) === -1;
    const itemParents = [...parents, { id: item.instanceId || "", index: i }];

    const parsedSubitem: any = {
      flex: item.flex,
      noMargin: item.noMargin,
      disabled,
      items: item.items?.map((subitem) =>
        parseItem(subitem, instanceShifts, itemParents, {
          checksumsDisabled: disabled,
        }),
      ) || [],
    };

    if (item.instanceType === "section") {
      if (item.enumeration) {
        parsedSubitem.name = item.enumeration.format(i + 1);
      }

      parsedSubitem.type = "section";
    }

    if (item.instanceType === "tabs" && item.disableSubinstanceIf) {
      parsedSubitem.disableTabIf = parseConditions(item.disableSubinstanceIf, instanceShifts, parents);
    }

    parsedItem.items.push(parsedSubitem);
  }

  if (item.appendSubinstance) {
    item.appendSubinstance.forEach((subitem: any) => {
      parsedItem.items.push({
        ...subitem,
        items: subitem.items?.map((child: Item) => parseItem(child, shifts, parents, options)) || [],
      });
    });
  }

  return parsedItem as Item;
}

function regexReplace(item: any, key: string, parents: ItemParent[]): void {
  if (item[key] === undefined || !String(item[key]).match(/%/)) {
    return;
  }

  if (item[key].match(/%index%/)) {
    const instanceIndex = parents.at(-1)?.index || 0;
    item[key] = item[key].replace("%index%", `${instanceIndex}`);
  }

  if (item[key].match(/%parent(\d|)%/)) {
    let match: RegExpExecArray | null;

    while ((match = /%parent(\d|)%/.exec(item[key]))) {
      const n = 2 + (parseInt(match[1], 10) || 0);
      const parentIndex = parents.at(-n)?.index || 0;
      item[key] = item[key].replace(match[0], `${parentIndex}`);
    }
  }
}

export function getItem(id: string, items?: Item[]): Item | undefined {
  const searchItems = items || state.gameJson.items || state.template.items;

  for (const item of searchItems) {
    if ("id" in item && item.id === id) {
      return item;
    }

    if ("items" in item) {
      const found = getItem(id, item.items as Item[]);

      if (found) {
        return found;
      }
    }
  }

  return undefined;
}

export function getResource(key = ""): Resource | undefined {
  const resource = key ? state.gameJson.resources?.[key] : undefined;

  if (resource && !Array.isArray(resource) && typeof resource !== "string") {
    return resource as Resource;
  }

  return undefined;
}

export function updateResources(resource = "", overrideValues?: Resource): void {
  const templateResources = state.template.resources || {};
  let resources: Record<string, Resource | string | Resource[]> = { ...templateResources };

  if (resource && templateResources[resource]) {
    if (overrideValues) {
      resources = {
        ...(state.gameJson.resources as Record<string, Resource | string | Resource[]>),
        [resource]: overrideValues,
      };
    } else if (typeof resources[resource] === "string") {
      resources = {
        ...(state.gameJson.resources as Record<string, Resource | string | Resource[]>),
        [resource]: evaluateHookExpression(resources[resource] as string),
      };
    }
  } else {
    resources = Object.entries(resources).reduce<Record<string, Resource | Resource[]>>((results, [key, value]) => {
      results[key] = typeof value === "string" ? evaluateHookExpression(value) : value;
      return results;
    }, {});
  }

  state.gameJson = {
    ...state.gameJson,
    resources,
  };
}

export function updateResourcesGroups(resource = "", overrideValues?: ResourceGroups): void {
  const templateGroups = state.template.resourcesGroups || {};
  let resourcesGroups: Record<string, ResourceGroups | string> = { ...templateGroups };

  if (overrideValues) {
    resourcesGroups = {
      ...(state.gameJson.resourcesGroups as Record<string, ResourceGroups | string>),
      [resource]: overrideValues,
    };
  } else if (resource && templateGroups[resource]) {
    if (typeof resourcesGroups[resource] === "string") {
      resourcesGroups = {
        ...(state.gameJson.resourcesGroups as Record<string, ResourceGroups | string>),
        [resource]: evaluateHookExpression(resourcesGroups[resource] as string),
      };
    }
  } else {
    resourcesGroups = Object.entries(resourcesGroups).reduce<Record<string, ResourceGroups>>((results, [key, value]) => {
      results[key] = typeof value === "string" ? evaluateHookExpression(value) : value;
      return results;
    }, {});
  }

  state.gameJson = {
    ...state.gameJson,
    resourcesGroups,
  };
}

export function evaluateHookExpression<T = any>(expression: string): T {
  const match = /^([A-Za-z0-9_]+)\((.*)\)$/.exec(expression.trim());

  if (!match) {
    return expression as T;
  }

  const [, method, rawParams] = match;
  const params = rawParams.trim() ? splitParams(rawParams).map(parseParam) : [];

  if (!utilsExists(method)) {
    return expression as T;
  }

  return state.hooks[method](...params) as T;
}

function splitParams(rawParams: string): string[] {
  const params: string[] = [];
  let current = "";
  let quote: string | undefined;

  for (const char of rawParams) {
    if ((char === "'" || char === '"') && !quote) {
      quote = char;
    } else if (char === quote) {
      quote = undefined;
    }

    if (char === "," && !quote) {
      params.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    params.push(current.trim());
  }

  return params;
}

function parseParam(param: string): unknown {
  if (param === "true") {
    return true;
  }

  if (param === "false") {
    return false;
  }

  if (/^0x[0-9a-f]+$/i.test(param)) {
    return parseInt(param, 16);
  }

  if (/^-?\d+(\.\d+)?$/.test(param)) {
    return Number(param);
  }

  return param.replace(/^['"]|['"]$/g, "");
}

export function readCondition(condition: ItemIntCondition | LogicalOperator<ItemIntCondition> | string | undefined): boolean {
  if (!condition) {
    return false;
  }

  if (typeof condition === "string") {
    return false;
  }

  if ("$and" in condition) {
    return condition.$and!.every((subCondition) => readCondition(subCondition as any));
  }

  if ("$or" in condition) {
    return condition.$or!.some((subCondition) => readCondition(subCondition as any));
  }

  const itemCondition = condition as ItemIntCondition;
  const value = getInt(itemCondition.offset, itemCondition.dataType as Exclude<ItemIntCondition["dataType"], "int64" | "uint64">, {
    bigEndian: itemCondition.bigEndian,
    binary: itemCondition.binary,
    bit: itemCondition.bit,
  });

  switch (itemCondition.operator) {
    case "=":
      return value === itemCondition.value;
    case "!=":
      return value !== itemCondition.value;
    case ">":
      return value > itemCondition.value;
    case ">=":
      return value >= itemCondition.value;
    case "<":
      return value < itemCondition.value;
    case "<=":
      return value <= itemCondition.value;
    default:
      return false;
  }
}

export function setEditorDataView(dataView: DataView): void {
  state.dataView = dataView;
  setActiveDataView(dataView);
}

export function getEditorDataView(): DataView | undefined {
  return state.dataView;
}

export function notifyAfterSet(item: Item, flag?: ItemBitflag): void {
  if (utilsExists("afterSetInt")) {
    state.hooks.afterSetInt(item, flag);
  }
}
