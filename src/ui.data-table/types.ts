import defaultConfig from "./config";
import type { Ref } from "vue";
import type { ComponentConfig, UnknownObject } from "../types";
import type { Config as UDividerConfig } from "../ui.container-divider/types";

export type Config = typeof defaultConfig;

export interface CellObject {
  contentClass?: string | ((value: unknown | string, row: Row) => string);
  class?: string | ((value: unknown | string, row: Row) => string);
  [key: string]: unknown;
}

export type RowId = string | number;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Cell = CellObject & any;

export interface SearchMatch {
  rowId: RowId;
  columnKey: string;
  indices: number[];
}

export interface RowData {
  [key: string]: Cell;
}

export interface BaseDateDivider {
  date: Date | string;
  label?: string;
  config?: ComponentConfig<UDividerConfig>;
}

/* Any object shape is a valid divider, only reserved divider keys are type checked. */
export type DateDivider = BaseDateDivider & (object | UnknownObject);

export interface BaseRow {
  id: RowId;
  rowDate?: string | Date;
  row?: TableRow | TableRow[];
  class?: string | ((row: Row) => string);
}

export interface Row extends BaseRow {
  row?: Row | Row[];
  [key: string]: unknown;
}

/* Any object shape is a valid row, only reserved row keys are type checked. */
export type TableRow = BaseRow & (object | UnknownObject);

export interface FlatRow extends Row {
  parentRowId?: RowId;
  nestedLevel: number;
}
export enum StickySide {
  Left = "left",
  Right = "right",
}

export interface ColumnObject {
  key: string;
  label?: string;
  isShown?: boolean;
  sticky?: "left" | "right";
  class?: string | ((value: unknown | string, row: Row) => string);
  tdClass?: string;
  thClass?: string;
}

/* Any object shape is a valid column, only reserved column keys are type checked. */
export type TableColumn = ColumnObject & (object | UnknownObject);

export type Column = TableColumn | string;

/* A column entry that keeps its key literal, so slot keys can be narrowed at the call site. */
export type KeyedColumn<TCol extends string> = TCol | (TableColumn & { key: TCol });

export interface Props<TRow extends TableRow = TableRow, TCol extends string = string> {
  /**
   * Table columns (headers).
   * `readonly` so `as const` column lists keep their literal keys and narrow the cell slot names.
   */
  columns: readonly KeyedColumn<TCol>[];

  /**
   * Table rows data.
   */
  rows: TRow[];

  /**
   * Selected rows.
   * Accepts plain rows (or their nested children) and the selection emitted by
   * `update:selectedRows`. `NoInfer` keeps `TRow` inferred from `rows` only.
   */
  selectedRows?: NoInfer<SelectedRowsItem<TRow>>[];

  /**
   * Selected rows id.
   */
  expandedRows?: RowId[];

  /**
   * Label to display for empty cell values.
   */
  emptyCellLabel?: string;

  /**
   * Show date divider line between dates.
   */
  dateDivider?: boolean | DateDivider[];

  /**
   * Allow rows selecting.
   */
  selectable?: boolean;

  /**
   * Makes the table compact (fewer spacings).
   */
  compact?: boolean;

  /**
   * Set header sticky.
   */
  stickyHeader?: boolean;

  /**
   * Set footer sticky.
   */
  stickyFooter?: boolean;

  /**
   * Set table loader state.
   */
  loading?: boolean;

  /**
   * Show skeleton body for the first table load instead of the regular loader.
   */
  skeletonLoading?: boolean;

  /**
   * Number of skeleton rows shown during initial loading.
   */
  skeletonRows?: number;

  /**
   * Skeleton cell width classes used to vary the loading placeholder layout.
   */
  skeletonWidths?: string[];

  /**
   * Enable virtual scrolling for large datasets.
   */
  virtualScroll?: boolean;

  /**
   * Fixed row height in pixels (used for virtual scroll calculations).
   */
  rowHeight?: number;

  /**
   * Height of the scroll container (CSS value).
   */
  scrollHeight?: string;

  /**
   * Number of extra rows to render above/below viewport.
   */
  bufferSize?: number;

  /**
   * Search string to highlight in table cells.
   */
  search?: string;

  /**
   * Index of the current search match to highlight (0-based).
   */
  searchMatch?: number;

  /**
   * Enable text ellipsis for table cells (renders div wrapper for overflow handling).
   */
  textEllipsis?: boolean;

  /**
   * Component config object.
   */
  config?: ComponentConfig<Config>;

  /**
   * Data-test attribute for automated testing.
   */
  dataTest?: string | null;
}

/* Unwraps `row` (a child or an array of children) to the child type; distributes over unions. */
type UnwrapChildren<T> = T extends readonly (infer TChild)[] ? TChild : T;

/* Type of a row's nested children, inferred from `row`, or `never` when the row declares none.
 * An index signature alone (`[key: string]: unknown`) does not declare children: falling back to
 * `TableRow` there would put a keyless member in the slot union and hide every caller key. */
type ChildrenOf<TRow> = TRow extends unknown
  ? "row" extends keyof TRow
    ? unknown extends TRow["row" & keyof TRow]
      ? never
      : UnwrapChildren<NonNullable<TRow["row" & keyof TRow]>>
    : never
  : never;

/**
 * Every row type a table can render: `TRow` plus its nested children's types, recursively —
 * exactly what `getFlatRows` emits. `TSeen` stops the recursion on self-referencing row types
 * (`interface Node { row?: Node[] }`).
 */
type FlatRowsOf<TRow, TSeen = never> = TRow extends unknown
  ? [TRow] extends [TSeen]
    ? never
    : TRow | FlatRowsOf<ChildrenOf<TRow>, TSeen | TRow>
  : never;

/* Drops `Row`'s `[key: string]: unknown` and the nested-children key, so slot rows only expose
 * statically known keys. `row` comes from `FlatRow`: a flattened child need not have children. */
type KnownKeys<T> = {
  [K in keyof T as string extends K
    ? never
    : number extends K
      ? never
      : K extends "row"
        ? never
        : K]: T[K];
};

/* Slot shape of one flattened row type: its own known keys plus the flattening metadata. */
type FlatSlotRow<TRow> = TRow extends unknown
  ? KnownKeys<TRow> & KnownKeys<FlatRow> & Pick<FlatRow, "row">
  : never;

/**
 * Row shape exposed to the `cell-*` / `expand` slots and selected rows: the caller's row plus
 * the flattening metadata. A flat table (no `row` key) gets exactly `TRow`'s keys, all required.
 *
 * Rows are flattened through `getFlatRows`, which recurses into `row.row`, so a slot can receive
 * the top-level rows and every nested child. The slot row is therefore built from `TRow` and the
 * types of its nested children, recursively:
 * - children with the row's own shape (or no children) → the caller's members are all required;
 * - differently-shaped children → a union, narrowed with `in` (e.g. `"rows" in row`).
 *
 * `BaseRow`/`FlatRow` metadata (`id`, `nestedLevel`, …) is always set by the flattener.
 */
export type SlotRow<TRow extends TableRow = TableRow> = FlatSlotRow<FlatRowsOf<TRow>>;

/**
 * Row shape exposed to the `nested-row` slot. It only fires for nested rows (those with a
 * `parentRowId`, at any depth), so it is built from `TRow`'s nested children only, recursively.
 * The child type is inferred from `TRow["row"]`, so children may have a different shape.
 */
export type NestedSlotRow<TRow extends TableRow = TableRow> = FlatSlotRow<
  FlatRowsOf<ChildrenOf<TRow>>
>;

/* Selected rows carry the same guarantee: select-all flattens nested children into the selection. */
export type SelectedSlotRow<TRow extends TableRow = TableRow> = SlotRow<TRow>;

/* A `selectedRows` prop entry: a plain row or nested child, or a row emitted by `update:selectedRows`. */
export type SelectedRowsItem<TRow extends TableRow = TableRow> =
  | FlatRowsOf<TRow>
  | SelectedSlotRow<TRow>;

export interface UTableStaticSlots<TRow extends TableRow = TableRow> {
  "header-counter"?: (props: { total: number }) => unknown;
  "header-actions"?: (props: { selectedRows: SelectedSlotRow<TRow>[] }) => unknown;
  "before-header"?: (props: { colsCount: number; classes?: string }) => unknown;
  "after-last-row"?: (props: { colsCount: number; classes?: string }) => unknown;
  "before-first-row"?: () => unknown;
  "empty-state"?: () => unknown;
  footer?: (props: { colsCount: number }) => unknown;
  expand?: (props: { index: number; row: SlotRow<TRow>; expanded: boolean }) => unknown;
  "nested-row"?: (props: {
    index: number;
    row: NestedSlotRow<TRow>;
    nestedLevel: number;
  }) => unknown;
}

/**
 * Slot key suffix. Narrows to the literal column keys only when they are statically known —
 * `columns` from a `ref`, an API, or a plain `string[]` widens `TCol` back to `string`, and an
 * empty `columns` array infers `TCol` as `never`. Both mean "not statically known", so every
 * `cell-*` / `header-*` slot must keep compiling.
 *
 * The `[TCol]` tuple wrapper is required: a naked `never` distributes to `never`, which would
 * silently collapse the whole mapped type and reject every slot.
 */
type SlotKeySuffix<TCol extends string> = [TCol] extends [never]
  ? string
  : string extends TCol
    ? string
    : TCol;

export type UTableDynamicSlots<TRow extends TableRow = TableRow, TCol extends string = string> = {
  [K in `cell-${SlotKeySuffix<TCol>}`]?: (props: {
    value: Cell;
    row: SlotRow<TRow>;
    index: number;
    cellIndex: number;
  }) => unknown;
} & {
  [K in `header-${SlotKeySuffix<TCol>}`]?: (props: {
    column: ColumnObject;
    index: number;
  }) => unknown;
};

export type UTableSlots<
  TRow extends TableRow = TableRow,
  TCol extends string = string,
> = UTableStaticSlots<TRow> & UTableDynamicSlots<TRow, TCol>;

export interface UTableRowAttrs {
  bodyCellContentAttrs: Ref<UnknownObject>;
  bodyCellCheckboxAttrs: Ref<UnknownObject>;
  bodyCheckboxAttrs: Ref<UnknownObject>;
  bodyCellNestedAttrs: Ref<UnknownObject>;
  bodyCellNestedExpandIconAttrs: Ref<UnknownObject>;
  bodyCellNestedCollapseIconAttrs: Ref<UnknownObject>;
  bodyCellBaseAttrs: Ref<UnknownObject>;
  bodyCellNestedIconWrapperAttrs: Ref<UnknownObject>;
  bodyRowCheckedAttrs: Ref<UnknownObject>;
  bodyRowAttrs: Ref<UnknownObject>;
  bodyCellStickyLeftAttrs: Ref<UnknownObject>;
  bodyCellStickyRightAttrs: Ref<UnknownObject>;
  bodyCellSearchMatchAttrs: Ref<UnknownObject>;
  bodyCellSearchMatchTextAttrs: Ref<UnknownObject>;
  bodyCellSearchMatchActiveAttrs: Ref<UnknownObject>;
  bodyCellSearchMatchTextActiveAttrs: Ref<UnknownObject>;
}

export interface UTableRowProps {
  row: FlatRow;
  columns: ColumnObject[];
  /**
   * Row index in the parent table (used for slot params).
   * Optional to keep UTableRow mountable standalone in tests/internal usage.
   */
  rowIndex?: number;
  emptyCellLabel?: string;
  selectable: boolean;
  nestedLevel: number;
  dataTest: string | null;
  attrs: UTableRowAttrs;
  colsCount: number;
  config: Config;
  isChecked: boolean;
  isExpanded: boolean;
  isVisible: boolean;
  columnPositions: Map<string, number>;
  search?: string;
  searchMatchColumns?: Set<string>;
  activeSearchMatchColumn?: string;
  textEllipsis?: boolean;
  onToggleExpand?: (row: Row) => void;
  onToggleCheckbox?: (row: Row) => void;
}
