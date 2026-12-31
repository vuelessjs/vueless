import { describe, it, expectTypeOf } from "vitest";

import type {
  NestedSlotRow,
  Props,
  RowId,
  SelectedSlotRow,
  SlotRow,
  TableRow,
  UTableDynamicSlots,
  UTableSlots,
} from "../types";

interface UserRow {
  id: number;
  name: string;
  qty: number;
}

type CellSlot = NonNullable<UTableSlots<UserRow>["cell-name"]>;
type CellProps = Parameters<CellSlot>[0];

/* Without differently-shaped children, the caller's members are guaranteed on slot rows. */
type RequiredKeys<T> = {
  [K in keyof T]-?: object extends Pick<T, K> ? never : K;
}[keyof T];

describe("UTable types", () => {
  it("infers the caller's row shape in a cell slot", () => {
    expectTypeOf<CellProps["row"]["name"]>().toEqualTypeOf<string>();
    expectTypeOf<CellProps["row"]["qty"]>().toEqualTypeOf<number>();
    expectTypeOf<CellProps["index"]>().toEqualTypeOf<number>();
    expectTypeOf<CellProps["cellIndex"]>().toEqualTypeOf<number>();
  });

  it("does not expose undeclared row properties to a cell slot", () => {
    /* An index signature would make any key legal, so `row.nonExistent` must not resolve. */
    type HasIndexSignature = string extends keyof CellProps["row"] ? true : false;

    expectTypeOf<HasIndexSignature>().toEqualTypeOf<false>();
    expectTypeOf<keyof CellProps["row"]>().not.toEqualTypeOf<string>();
  });

  it("keeps the row flattening metadata available", () => {
    expectTypeOf<CellProps["row"]>().toHaveProperty("nestedLevel");
    expectTypeOf<SlotRow<UserRow>["nestedLevel"]>().toEqualTypeOf<number>();
  });

  it("types the static slots", () => {
    type SelectedRows = Parameters<NonNullable<UTableSlots<UserRow>["header-actions"]>>[0];

    expectTypeOf<SelectedRows["selectedRows"]>().toEqualTypeOf<SelectedSlotRow<UserRow>[]>();

    type Expand = NonNullable<UTableSlots<UserRow>["expand"]>;

    expectTypeOf<Parameters<Expand>[0]["expanded"]>().toEqualTypeOf<boolean>();
  });

  it("guarantees the caller's members on selected rows", () => {
    /* Select-all flattens nested children into the selection; `UserRow` has none, so the
     * members stay guaranteed. */
    expectTypeOf<SelectedSlotRow<UserRow>["name"]>().toEqualTypeOf<string>();
    expectTypeOf<SelectedSlotRow<UserRow>["qty"]>().toEqualTypeOf<number>();

    /* Flattening metadata stays guaranteed. */
    expectTypeOf<SelectedSlotRow<UserRow>["nestedLevel"]>().toEqualTypeOf<number>();
  });

  it("collapses a flat table's row slots to exactly the caller's row", () => {
    type Expand = Parameters<NonNullable<UTableSlots<UserRow>["expand"]>>[0];

    expectTypeOf<CellProps["row"]["name"]>().toEqualTypeOf<string>();
    expectTypeOf<Expand["row"]["name"]>().toEqualTypeOf<string>();
    expectTypeOf<Expand["row"]["qty"]>().toEqualTypeOf<number>();

    /* Flattening metadata is always set by `getFlatRows`. */
    expectTypeOf<Expand["row"]["nestedLevel"]>().toEqualTypeOf<number>();
    expectTypeOf<Expand["row"]["id"]>().toExtend<RowId>();
    expectTypeOf<undefined>().not.toExtend<Expand["row"]["id"]>();

    /* A flat table has no nested rows, so `nested-row` never fires. */
    expectTypeOf<NestedSlotRow<UserRow>>().toEqualTypeOf<never>();
  });

  it("guarantees the caller's members when children have the row's own shape", () => {
    interface TreeRow {
      id: number;
      name: string;
      row?: TreeRow[];
    }

    type TreeSlotRow = SlotRow<TreeRow>;

    /* Self-referencing row types terminate and keep every member required. */
    expectTypeOf<TreeSlotRow["name"]>().toEqualTypeOf<string>();
    expectTypeOf<TreeSlotRow["nestedLevel"]>().toEqualTypeOf<number>();

    /* Inferred literal rows: a leaf child carries no `row`, which must not matter. */
    type LiteralRow = {
      id: number;
      name: string;
      row: { id: number; name: string }[];
    };

    expectTypeOf<SlotRow<LiteralRow>["name"]>().toEqualTypeOf<string>();

    /* `nested-row` gets the same-shaped children, members required. */
    type NestedRow = Parameters<NonNullable<UTableSlots<TreeRow>["nested-row"]>>[0];

    expectTypeOf<NestedRow["row"]["name"]>().toEqualTypeOf<string>();
    expectTypeOf<NestedRow["row"]["nestedLevel"]>().toEqualTypeOf<number>();
    expectTypeOf<NestedSlotRow<LiteralRow>["name"]>().toEqualTypeOf<string>();
  });

  it("does not treat an index signature as declared children", () => {
    interface LooseRow {
      id: number;
      name: string;
      [key: string]: unknown;
    }

    expectTypeOf<SlotRow<LooseRow>["name"]>().toEqualTypeOf<string>();
  });

  it("types differently-shaped children as a union to narrow", () => {
    interface ChildLine {
      id: string;
      label: string;
    }

    interface ParentLine {
      id: number;
      name: string;
      row?: ChildLine;
    }

    type LineSlotRow = SlotRow<ParentLine>;

    /* `getFlatRows` emits the child too, so the slot row is a union, not a `ParentLine`. */
    expectTypeOf<Extract<LineSlotRow, { name: string }>["name"]>().toEqualTypeOf<string>();
    expectTypeOf<Extract<LineSlotRow, { label: string }>["label"]>().toEqualTypeOf<string>();
    expectTypeOf<LineSlotRow["id"]>().toEqualTypeOf<number | string>();
    expectTypeOf<LineSlotRow["nestedLevel"]>().toEqualTypeOf<number>();

    /* A member only the parent has is not promised on every slot row. */
    type HasName = "name" extends keyof LineSlotRow ? true : false;

    expectTypeOf<HasName>().toEqualTypeOf<false>();

    /* Selected rows include flattened children as well. */
    expectTypeOf<SelectedSlotRow<ParentLine>>().toEqualTypeOf<LineSlotRow>();

    /* `nested-row` only receives the inferred child type: no union, no narrowing. */
    type NestedRow = Parameters<NonNullable<UTableSlots<ParentLine>["nested-row"]>>[0];

    expectTypeOf<NestedRow["row"]["label"]>().toEqualTypeOf<string>();
    expectTypeOf<NestedRow["row"]["id"]>().toEqualTypeOf<string>();

    type NestedHasName = "name" extends keyof NestedRow["row"] ? true : false;

    expectTypeOf<NestedHasName>().toEqualTypeOf<false>();

    /* Grandchildren of another shape join the `nested-row` union. */
    interface LeafLine {
      id: string;
      note: string;
    }

    interface MiddleLine {
      id: string;
      label: string;
      row?: LeafLine[];
    }

    interface RootLine {
      id: number;
      name: string;
      row?: MiddleLine[];
    }

    type DeepNested = NestedSlotRow<RootLine>;

    expectTypeOf<Extract<DeepNested, { note: string }>["note"]>().toEqualTypeOf<string>();
    expectTypeOf<Extract<DeepNested, { label: string }>["label"]>().toEqualTypeOf<string>();
    expectTypeOf<Extract<DeepNested, { name: string }>>().toEqualTypeOf<never>();
  });

  it("resolves Props with no type argument", () => {
    expectTypeOf<Props>().toEqualTypeOf<Props<TableRow>>();
    expectTypeOf<Props<UserRow>["rows"]>().toEqualTypeOf<UserRow[]>();
  });

  it("accepts plain rows and the emitted selection in selectedRows", () => {
    /* `NoInfer` keeps `rows` as the only inference source. */
    type Selected = NonNullable<Props<UserRow>["selectedRows"]>[number];

    expectTypeOf<UserRow>().toExtend<Selected>();
    expectTypeOf<SelectedSlotRow<UserRow>>().toExtend<Selected>();
    expectTypeOf<{ id: number; label: string }>().not.toExtend<Selected>();

    interface ChildLine {
      id: string;
      label: string;
    }

    interface ParentLine {
      id: number;
      name: string;
      row?: ChildLine[];
    }

    type SelectedLine = NonNullable<Props<ParentLine>["selectedRows"]>[number];

    /* Nested children may be preselected, and the emitted selection includes them. */
    expectTypeOf<ChildLine>().toExtend<SelectedLine>();
    expectTypeOf<SelectedSlotRow<ParentLine>>().toExtend<SelectedLine>();
    expectTypeOf<
      Extract<SelectedSlotRow<ParentLine>, { label: string }>["label"]
    >().toEqualTypeOf<string>();
  });

  it("narrows the dynamic slot keys to the known column keys", () => {
    type Narrowed = keyof UTableDynamicSlots<UserRow, "name" | "qty">;

    expectTypeOf<"cell-name">().toExtend<Narrowed>();
    expectTypeOf<"header-qty">().toExtend<Narrowed>();
    expectTypeOf<"cell-typo">().not.toExtend<Narrowed>();
    expectTypeOf<"header-typo">().not.toExtend<Narrowed>();
  });

  it("accepts every dynamic slot key when the columns are not statically known", () => {
    /* Columns from a `ref`, an API, or a plain `string[]` widen `TCol` to `string`. Erroring on
     * a valid slot there would break existing callers, so the keys must stay open. */
    type Loose = keyof UTableDynamicSlots<UserRow>;

    expectTypeOf<"cell-name">().toExtend<Loose>();
    expectTypeOf<"cell-anything-at-all">().toExtend<Loose>();
    expectTypeOf<"header-whatever">().toExtend<Loose>();

    expectTypeOf<UTableDynamicSlots<UserRow>>().toEqualTypeOf<
      UTableDynamicSlots<UserRow, string>
    >();
  });

  it("accepts every dynamic slot key when the columns are empty", () => {
    /* An empty `columns` array infers `TCol` as `never`, which means "not statically known",
     * not "no keys allowed". Without the `[TCol]` tuple guard the mapped type collapses to `{}`
     * and every slot is rejected — the "columns load async, start empty" pattern breaks. */
    type Empty = keyof UTableDynamicSlots<UserRow, never>;

    /* `toEqualTypeOf`, not `toExtend`: the bug made `Empty` collapse to `never`, and `never`
     * satisfies every `toExtend` assertion vacuously. */
    expectTypeOf<Empty>().toEqualTypeOf<`cell-${string}` | `header-${string}`>();
    expectTypeOf<Empty>().not.toEqualTypeOf<never>();

    expectTypeOf<UTableDynamicSlots<UserRow, never>>().toEqualTypeOf<
      UTableDynamicSlots<UserRow, string>
    >();
  });

  it("keeps the row shape intact when the keys are narrowed", () => {
    type NarrowCell = Parameters<NonNullable<UTableSlots<UserRow, "name" | "qty">["cell-name"]>>[0];

    expectTypeOf<NarrowCell["row"]["name"]>().toEqualTypeOf<string>();
    expectTypeOf<NarrowCell["row"]["nestedLevel"]>().toEqualTypeOf<number>();
  });

  it("keeps the slot payloads identical however the keys resolve", () => {
    /* Narrowing must only change which keys exist, never what a slot receives. */
    type WideCell = Parameters<NonNullable<UTableSlots<UserRow>["cell-name"]>>[0];
    type NarrowCell = Parameters<NonNullable<UTableSlots<UserRow, "name" | "qty">["cell-name"]>>[0];
    type EmptyCell = Parameters<NonNullable<UTableSlots<UserRow, never>["cell-name"]>>[0];

    expectTypeOf<NarrowCell>().toEqualTypeOf<WideCell>();
    expectTypeOf<EmptyCell>().toEqualTypeOf<WideCell>();

    type WideHeader = Parameters<NonNullable<UTableSlots<UserRow>["header-name"]>>[0];
    type EmptyHeader = Parameters<NonNullable<UTableSlots<UserRow, never>["header-name"]>>[0];

    expectTypeOf<EmptyHeader>().toEqualTypeOf<WideHeader>();

    /* Every row slot guarantees the caller's members, whatever `TCol` is. */
    expectTypeOf<RequiredKeys<EmptyCell["row"]>>().toEqualTypeOf<RequiredKeys<WideCell["row"]>>();
    expectTypeOf<RequiredKeys<NarrowCell["row"]>>().toEqualTypeOf<RequiredKeys<WideCell["row"]>>();

    type CallerKeys = Extract<RequiredKeys<SlotRow<UserRow>>, "name" | "qty">;

    expectTypeOf<CallerKeys>().toEqualTypeOf<"name" | "qty">();
  });
});
