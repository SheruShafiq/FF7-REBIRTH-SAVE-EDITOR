import { getInt, setActiveDataView, setDirtyCallback } from "./byteOps";
import { clone, fillPlaceholders, getObjKey } from "./format";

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

/**
 * Hook functions exported by a game's hooks module. Parameters are typed as
 * `never[]` so any concrete hook signature is assignable; call sites go through
 * `callHook`, which is the single place the arguments are forwarded.
 */
export type EditorHook = (...args: never[]) => unknown;
export type EditorHooks = Record<string, EditorHook | unknown>;

interface EditorContextState {
  checksums: ItemChecksum[];
  dataView?: DataView;
  gameJson: GameJson;
  hooks: EditorHooks;
  onDirty?: () => void;
  /** The save exactly as it was opened (read-only), for rules that restore an original value. */
  originalView?: DataView;
  template: GameJson;
}

/**
 * Opaque handle to one loaded editor's module-level context. Editors keep the
 * handle returned after loading and re-activate it before every operation so
 * several editor instances (e.g. `clone()`) never read each other's buffers.
 */
export type EditorContextHandle = Readonly<{ readonly __editorContext: unique symbol }>;

/** Mutable item draft used while parsing; template items are never mutated. */
type ItemDraft = Record<string, unknown> & {
  button?: { action?: string };
  control?: { offsetEnd: number; offsetStart: number };
  disableTabIf?: ItemIntCondition | LogicalOperator<ItemIntCondition> | string;
  disabled?: boolean;
  items?: Item[];
  name?: string;
  offset?: number;
  overrideShift?: { parent: number; shift: number };
  type?: string;
};

const emptyTemplate: GameJson = {
  validator: {
    platforms: {},
    text: "",
    error: "",
  },
  items: [],
};

let state: EditorContextState = {
  checksums: [],
  gameJson: emptyTemplate,
  hooks: {},
  template: emptyTemplate,
};

export function initializeEditorContext(
  template: GameJson,
  hooks: EditorHooks,
  dataView: DataView,
  onDirty?: () => void,
): GameJson {
  state = {
    checksums: [],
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
    checksums: [],
    gameJson: emptyTemplate,
    hooks: {},
    template: emptyTemplate,
  };

  setActiveDataView(undefined);
  setDirtyCallback(undefined);
}

/** Returns a handle to the currently active context (see `activateEditorContext`). */
export function getEditorContextHandle(): EditorContextHandle {
  return state as unknown as EditorContextHandle;
}

/**
 * Makes a previously captured context the active one again: the schema,
 * resources, hooks, dirty callback, and data view all switch back together.
 * Calls the `onContextActivated` hook when switching between contexts so hook
 * modules can drop caches that belong to another save.
 */
export function activateEditorContext(handle: EditorContextHandle): void {
  const next = handle as unknown as EditorContextState;
  const switched = next !== state;

  state = next;
  setActiveDataView(next.dataView);
  setDirtyCallback(next.onDirty);

  if (switched) {
    runHook("onContextActivated");
  }
}

function callHook<T = unknown>(name: string, ...params: unknown[]): T {
  return (state.hooks[name] as (...args: unknown[]) => unknown)(...params) as T;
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

  return callHook<T>(name, ...params);
}

export function enrichGameJson(): GameJson {
  state.checksums = [];

  let shifts: number[] = [];

  if (utilsExists("initShifts")) {
    shifts = callHook<number[]>("initShifts", shifts);
  }

  if (utilsExists("beforeItemsParsing")) {
    callHook("beforeItemsParsing");
  }

  const items = state.template.items.map((item) => parseItem(item, shifts));

  state.gameJson = {
    validator: state.template.validator,
    items,
    checksums: state.checksums,
    resources: state.template.resources,
    resourcesGroups: state.template.resourcesGroups,
    resourcesLabels: state.template.resourcesLabels,
    resourcesOrder: state.template.resourcesOrder,
  };

  updateResources();
  updateResourcesGroups();

  if (utilsExists("onReady")) {
    callHook("onReady");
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

/**
 * Copies an item for parsing without deep-cloning its children: every child is
 * parsed (and therefore copied) on its own, so cloning the whole subtree at
 * every level made template parsing quadratic in nesting depth.
 */
function cloneItemShallowChildren(item: Item): ItemDraft {
  const { items, ...rest } = item as Item & { items?: Item[] };
  const draft = clonePlainData(rest) as ItemDraft;

  if (items !== undefined) {
    draft.items = items;
  }

  return draft;
}

/**
 * Deep copy for schema data (plain objects, arrays, and primitives). Much
 * faster than structuredClone for the tens of thousands of small template
 * objects parsed on every load; anything else falls back to `clone`.
 */
function clonePlainData<T>(value: T): T {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => clonePlainData(entry)) as T;
  }

  const prototype = Object.getPrototypeOf(value);

  if (prototype !== Object.prototype && prototype !== null) {
    return clone(value);
  }

  const copy: Record<string, unknown> = {};

  for (const key of Object.keys(value)) {
    copy[key] = clonePlainData((value as Record<string, unknown>)[key]);
  }

  return copy as T;
}

export function parseItem(
  item: Item,
  shifts: number[],
  parents: ItemParent[] = [],
  options: ParseItemOptions = {},
): Item {
  let newItem = cloneItemShallowChildren(item);

  ["id", "dataViewAltKey", "resource"].forEach((key) => {
    regexReplace(newItem, key, parents);
  });

  if (newItem.button?.action !== undefined) {
    regexReplace(newItem.button, "action", parents);
  }

  const instanceIndex = parents[parents.length - 1]?.index || 0;

  if (utilsExists("overrideParseItem")) {
    newItem = callHook<ItemDraft>("overrideParseItem", newItem, instanceIndex);
  }

  if (newItem.name !== undefined) {
    newItem.name = fillPlaceholders(newItem.name, instanceIndex + 1);
  }

  if (utilsExists("overrideShift")) {
    shifts = callHook<number[]>("overrideShift", item, shifts, instanceIndex);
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
    return parseBitflags(newItem as unknown as ItemBitflags, shifts, instanceIndex);
  }

  if (newItem.type === "checksum") {
    if (newItem.control !== undefined) {
      newItem.control.offsetStart += getShift(shifts);
      newItem.control.offsetEnd += getShift(shifts);
    }

    if (options.checksumsDisabled) {
      newItem.disabled = true;
    }

    state.checksums.push(newItem as unknown as ItemChecksum);
  } else if (newItem.type === "component") {
    return parseComponent(newItem as unknown as ItemComponent, parents);
  } else if (newItem.type === "container") {
    return parseContainer(newItem as unknown as ItemContainer, shifts, parents, options);
  }

  if (newItem.disableTabIf) {
    newItem.disableTabIf = parseConditions(newItem.disableTabIf, shifts, parents) as ItemDraft["disableTabIf"];
  }

  if (newItem.items) {
    newItem.items = newItem.items.map((subitem: Item) => parseItem(subitem, shifts, parents, options));
  }

  return newItem as unknown as Item;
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
  const parsedItem: Record<string, unknown> & { items: Record<string, unknown>[] } = {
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
    item.prependSubinstance.forEach((subitem) => {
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
      [isOverrided, instanceShifts] = callHook<[boolean, number[]]>("overrideParseContainerItemsShifts", item, shifts, i);
    }

    if (!isOverrided) {
      instanceShifts = [...shifts, i * item.length];
    }

    const disabled = getShift(instanceShifts) === -1;
    const itemParents = [...parents, { id: item.instanceId || "", index: i }];

    const parsedSubitem: Record<string, unknown> = {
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
        parsedSubitem.name = fillPlaceholders(item.enumeration, i + 1);
      }

      parsedSubitem.type = "section";
    }

    if (item.instanceType === "tabs" && item.disableSubinstanceIf) {
      parsedSubitem.disableTabIf = parseConditions(item.disableSubinstanceIf, instanceShifts, parents);
    }

    parsedItem.items.push(parsedSubitem);
  }

  if (item.appendSubinstance) {
    item.appendSubinstance.forEach((subitem) => {
      parsedItem.items.push({
        ...subitem,
        items: subitem.items?.map((child: Item) => parseItem(child, shifts, parents, options)) || [],
      });
    });
  }

  return parsedItem as unknown as Item;
}

function regexReplace(item: Record<string, unknown>, key: string, parents: ItemParent[]): void {
  const original = item[key];

  if (typeof original !== "string" || !original.includes("%")) {
    return;
  }

  let value = original;

  if (value.match(/%index%/)) {
    const instanceIndex = parents.at(-1)?.index || 0;
    value = value.replace("%index%", `${instanceIndex}`);
  }

  if (value.match(/%parent(\d|)%/)) {
    let match: RegExpExecArray | null;

    while ((match = /%parent(\d|)%/.exec(value))) {
      const n = 2 + (parseInt(match[1], 10) || 0);
      const parentIndex = parents.at(-n)?.index || 0;
      value = value.replace(match[0], `${parentIndex}`);
    }
  }

  item[key] = value;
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

  if (resource && !(resource in templateResources) && state.dataView) {
    throw new Error(`Unknown list of names: ${resource}`);
  }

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

/** Sets the list of one single field, which the shared lists cannot express. */
export function setFieldResource(resource: string, values: Resource): void {
  if (state.gameJson.resources) {
    state.gameJson.resources[resource] = values;
  }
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

export function evaluateHookExpression<T = unknown>(expression: string): T {
  const match = /^([A-Za-z0-9_]+)\((.*)\)$/.exec(expression.trim());

  if (!match) {
    return expression as T;
  }

  const [, method, rawParams] = match;
  const params = rawParams.trim() ? splitParams(rawParams).map(parseParam) : [];

  if (!utilsExists(method)) {
    return expression as T;
  }

  return callHook<T>(method, ...params);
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
    return condition.$and!.every((subCondition) => readCondition(subCondition as unknown as ItemIntCondition));
  }

  if ("$or" in condition) {
    return condition.$or!.some((subCondition) => readCondition(subCondition as unknown as ItemIntCondition));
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

/** Points rules that restore an original value at the save as it was opened. */
export function setOriginalDataView(originalView: DataView | undefined): void {
  state.originalView = originalView;
}

/** The save as it was opened, when the active editor knows it. */
export function getOriginalDataView(): DataView | undefined {
  return state.originalView;
}

export function getEditorDataView(): DataView | undefined {
  return state.dataView;
}

export function notifyAfterSet(item: Item, flag?: ItemBitflag): void {
  if (utilsExists("afterSetInt")) {
    callHook("afterSetInt", item, flag);
  }
}
