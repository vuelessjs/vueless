import { describe, it, expectTypeOf } from "vitest";

import type { Props, DataListItem, SlotItem, UDataListSlots } from "../types";

interface UserItem {
  value: number;
  label: string;
  owner: string;
}

type LabelSlot = NonNullable<UDataListSlots<UserItem>["label"]>;
type LabelProps = Parameters<LabelSlot>[0];

describe("UDataList types", () => {
  it("infers the caller's item shape in the label slot", () => {
    expectTypeOf<LabelProps["item"]["label"]>().toEqualTypeOf<string>();
    expectTypeOf<LabelProps["item"]["owner"]>().toEqualTypeOf<string>();
    expectTypeOf<LabelProps["crossed"]>().toEqualTypeOf<boolean>();
  });

  it("does not expose undeclared item properties to a slot", () => {
    /* An index signature would make any key legal, so `item.nonExistent` must not resolve. */
    type HasIndexSignature = string extends keyof LabelProps["item"] ? true : false;

    expectTypeOf<HasIndexSignature>().toEqualTypeOf<false>();
    expectTypeOf<keyof LabelProps["item"]>().not.toEqualTypeOf<string>();
  });

  it("keeps the reserved item keys available", () => {
    expectTypeOf<SlotItem<UserItem>["crossed"]>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<SlotItem<UserItem>["actions"]>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<SlotItem<UserItem>["children"]>().toEqualTypeOf<DataListItem[] | undefined>();
  });

  it("types the drag and actions slots", () => {
    type DragProps = Parameters<NonNullable<UDataListSlots<UserItem>["drag"]>>[0];
    type ActionsProps = Parameters<NonNullable<UDataListSlots<UserItem>["actions"]>>[0];

    expectTypeOf<DragProps["iconName"]>().toEqualTypeOf<string>();
    expectTypeOf<DragProps["item"]["label"]>().toEqualTypeOf<string>();
    expectTypeOf<ActionsProps["item"]["owner"]>().toEqualTypeOf<string>();
  });

  it("types the empty slot", () => {
    type EmptyProps = Parameters<NonNullable<UDataListSlots<UserItem>["empty"]>>[0];

    expectTypeOf<EmptyProps["emptyTitle"]>().toEqualTypeOf<string>();
    expectTypeOf<EmptyProps["emptyDescription"]>().toEqualTypeOf<string>();
  });

  it("guarantees the caller's members when children have the item's own shape", () => {
    expectTypeOf<SlotItem<UserItem>["owner"]>().toEqualTypeOf<string>();

    interface TreeItem {
      value: number;
      label: string;
      children?: TreeItem[];
    }

    /* Self-referencing item types terminate and keep every member required. */
    expectTypeOf<SlotItem<TreeItem>["label"]>().toEqualTypeOf<string>();
    expectTypeOf<SlotItem<TreeItem>["children"]>().toEqualTypeOf<DataListItem[] | undefined>();
  });

  it("does not treat an index signature as declared children", () => {
    interface LooseItem {
      value: string;
      visible: boolean;
      [key: string]: unknown;
    }

    expectTypeOf<SlotItem<LooseItem>["visible"]>().toEqualTypeOf<boolean>();
    expectTypeOf<SlotItem<LooseItem>["value"]>().toEqualTypeOf<string>();

    /* A slot item can be handed back to code typed with the caller's own item type. */
    expectTypeOf<SlotItem<LooseItem>>().toExtend<LooseItem>();
  });

  it("types differently-shaped children as a union to narrow", () => {
    /* The component renders itself with `:list="element.children"`, so a nested child reaches
     * every item slot. A grandchild without `owner` makes `owner` unavailable until narrowed. */
    type DeepItem = {
      value: number;
      label: string;
      owner: string;
      children: {
        value: number;
        label: string;
        children: { value: number; label: string; extraOnly: boolean }[];
      }[];
    };

    type DeepSlotItem = SlotItem<DeepItem>;

    /* Members every level has stay guaranteed. */
    expectTypeOf<DeepSlotItem["label"]>().toEqualTypeOf<string>();
    expectTypeOf<DeepSlotItem["value"]>().toEqualTypeOf<number>();

    /* Members only some levels have need narrowing. */
    type HasOwner = "owner" extends keyof DeepSlotItem ? true : false;

    expectTypeOf<HasOwner>().toEqualTypeOf<false>();
    expectTypeOf<Extract<DeepSlotItem, { owner: string }>["owner"]>().toEqualTypeOf<string>();
    expectTypeOf<
      Extract<DeepSlotItem, { extraOnly: boolean }>["extraOnly"]
    >().toEqualTypeOf<boolean>();
  });

  it("resolves Props with no type argument", () => {
    expectTypeOf<Props>().toEqualTypeOf<Props<DataListItem>>();
    expectTypeOf<Props<UserItem>["list"]>().toEqualTypeOf<UserItem[] | undefined>();
  });
});
