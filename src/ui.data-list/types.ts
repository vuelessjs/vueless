import defaultConfig from "./config";

import DraggableContext from "vuedraggable";

import type { ComponentConfig, UnknownObject } from "../types";

export type Config = typeof defaultConfig;

export interface DragMoveEvent extends DragEvent {
  draggedContext: typeof DraggableContext;
  relatedContext: typeof DraggableContext | null;
}

export interface BaseDataListItem {
  crossed?: boolean;
  actions?: boolean;
  children?: DataListItem[];
}

/* Any object shape is a valid item, only reserved item keys are type checked. */
export type DataListItem = BaseDataListItem & (object | UnknownObject);

/* Unwraps `children` (an array of items) to the item type; distributes over unions. */
type UnwrapChildren<T> = T extends readonly (infer TChild)[] ? TChild : T;

/* Type of an item's nested children, or `never` when the item declares none. An index signature
 * alone (`[key: string]: unknown`) does not declare children. */
type ChildrenOf<TItem> = TItem extends unknown
  ? "children" extends keyof TItem
    ? unknown extends TItem["children" & keyof TItem]
      ? never
      : UnwrapChildren<NonNullable<TItem["children" & keyof TItem]>>
    : never
  : never;

/**
 * Every item type the list can render: `TItem` plus its nested children's types, recursively —
 * the component renders itself with `:list="element.children"`. `TSeen` stops the recursion on
 * self-referencing item types (`interface Node { children?: Node[] }`).
 */
type NestedItemsOf<TItem, TSeen = never> = TItem extends unknown
  ? [TItem] extends [TSeen]
    ? never
    : TItem | NestedItemsOf<ChildrenOf<TItem>, TSeen | TItem>
  : never;

/* Drops `DataListItem`'s index signature and the reserved item keys, so slot items only expose
 * statically known keys. The reserved keys come from `BaseDataListItem`: a leaf has no `children`. */
type KnownKeys<T> = {
  [K in keyof T as string extends K
    ? never
    : number extends K
      ? never
      : K extends keyof BaseDataListItem
        ? never
        : K]: T[K];
};

/* Slot shape of one item type: its own known keys plus the reserved item keys. The reserved keys
 * go through `Pick` (a mapped type, unlike the interface), so a slot item stays assignable to a
 * caller's item type that declares an index signature. */
type NestedSlotItem<TItem> = TItem extends unknown
  ? KnownKeys<TItem> & Pick<BaseDataListItem, keyof BaseDataListItem>
  : never;

/**
 * Item shape exposed to slots: the caller's item plus the reserved item keys.
 *
 * The component renders itself for nested children (`:list="element.children"`), so a slot can
 * receive the top-level items and every nested child. The slot item is therefore built from
 * `TItem` and the types of its nested `children`, recursively:
 * - children with the item's own shape (or no children) → the caller's members are all required;
 * - differently-shaped children → a union, narrowed with `in` (e.g. `"owner" in item`).
 *
 * Items dragged in from another list (a shared `group`) are not tracked by the types: lists that
 * share a `group` should share an item type. `BaseDataListItem`'s keys are optional.
 */
export type SlotItem<TItem extends DataListItem = DataListItem> = NestedSlotItem<
  NestedItemsOf<TItem>
>;

export interface UDataListSlots<TItem extends DataListItem = DataListItem> {
  empty?: (props: { emptyTitle: string; emptyDescription: string }) => unknown;
  drag?: (props: { item: SlotItem<TItem>; iconName: string }) => unknown;
  label?: (props: { item: SlotItem<TItem>; crossed: boolean }) => unknown;
  actions?: (props: { item: SlotItem<TItem> }) => unknown;
}

export interface Props<TItem extends DataListItem = DataListItem> {
  /**
   * Data item options.
   */
  list?: TItem[];

  /**
   * Group name.
   */
  group?: string;

  /**
   * Data list size.
   */
  size?: "sm" | "md" | "lg";

  /**
   * Label key in the item object of options.
   */
  labelKey?: string;

  /**
   * Value key in the item object of options.
   */
  valueKey?: string;

  /**
   * Drag animation duration.
   */
  animationDuration?: number;

  /**
   * Sortable JS fallback (instead of native HTML5 DnD).
   */
  forceFallback?: boolean;

  /**
   * Append the fallback drag clone to document.body.
   */
  fallbackOnBody?: boolean;

  /**
   * CSS class for the Sortable fallback drag clone (forceFallback mode).
   */
  fallbackClass?: string;

  /**
   * Disable empty state for nested elements if empty (internal props).
   * @ignore
   */
  hideEmptyStateForNesting?: boolean;

  /**
   * Item key whose truthy value renders an empty nested drop-zone,
   * so a deeper level can be created by drag even without children.
   */
  nestedKey?: string;

  /**
   * Component config object.
   */
  config?: ComponentConfig<Config>;

  /**
   * Data-test attribute for automated testing.
   */
  dataTest?: string | null;
}
