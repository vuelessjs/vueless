<!-- Type-level fixture: checked by `npm run ts:check`, never mounted.
     Proves slot props infer from the `rows` prop at a real call site. -->
<template>
  <UTable :columns="columns" :rows="rows">
    <!-- The rows have no differently-shaped children, so the caller's members are guaranteed,
         and so is the flattening metadata (`id`, `nestedLevel`). -->
    <template #cell-name="{ row, value, index, cellIndex }">
      {{ expectString(row.name) }}
      {{ expectNumber(row.qty) }}
      {{ expectNumber(row.id) }}
      {{ expectNumber(row.nestedLevel) }}
      {{ expectNumber(index) }}
      {{ expectNumber(cellIndex) }}
      {{ value }}
    </template>

    <template #expand="{ row, expanded, index }">
      {{ expectString(row.name) }}
      {{ expectNumber(row.nestedLevel) }}
      {{ expectBoolean(expanded) }}
      {{ expectNumber(index) }}
    </template>

    <!-- A flat table declares no nested rows, so `nested-row` never fires and its row is `never`. -->
    <template #nested-row="{ row, nestedLevel }">
      <!-- @vue-expect-error the rows declare no `row` children. -->
      {{ row.name }}
      {{ expectNumber(nestedLevel) }}
    </template>

    <template #header-actions="{ selectedRows }">
      {{ expectNumber(selectedRows.length) }}
    </template>

    <template #header-name="{ column, index }">
      {{ expectString(column.key) }}
      {{ expectNumber(index) }}
    </template>

    <template #header-counter="{ total }">{{ expectNumber(total) }}</template>
    <template #footer="{ colsCount }">{{ expectNumber(colsCount) }}</template>

    <template #cell-qty="{ row }">
      <!-- @vue-expect-error `nonExistent` is not a key of the inferred row. -->
      {{ row.nonExistent }}
    </template>

    <!-- @vue-expect-error `typo` is not one of the literal column keys. -->
    <template #cell-typo>{{ "" }}</template>

    <!-- @vue-expect-error `typo` is not one of the literal column keys. -->
    <template #header-typo>{{ "" }}</template>
  </UTable>

  <!-- Literal object columns narrow the slot keys the same way as literal strings. -->
  <UTable :columns="objectColumns" :rows="rows">
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
    <template #header-qty="{ column }">{{ expectString(column.key) }}</template>

    <!-- @vue-expect-error `typo` is not one of the literal column keys. -->
    <template #cell-typo>{{ "" }}</template>
  </UTable>

  <!-- Rows from a non-literal source still expose the declared row shape. -->
  <UTable :columns="columns" :rows="typedRows">
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
  </UTable>

  <!-- Graceful degradation: columns from a `ref<Column[]>` cannot be narrowed, so EVERY
       `cell-*` / `header-*` slot must still compile. A false error here would break
       existing users, so it matters more than catching a typo. -->
  <UTable :columns="dynamicColumns" :rows="rows">
    <template #cell-name="{ row, index }">
      {{ expectString(row.name) }}{{ expectNumber(index) }}
    </template>
    <template #cell-anything-at-all="{ row }">{{ expectNumber(row.qty) }}</template>
    <template #header-name="{ column }">{{ expectString(column.key) }}</template>
    <template #header-whatever="{ index }">{{ expectNumber(index) }}</template>
  </UTable>

  <!-- Same degradation for a plain `string[]` with no literal types. -->
  <UTable :columns="looseColumns" :rows="rows">
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
    <template #cell-unknown-key="{ row }">{{ expectNumber(row.qty) }}</template>
  </UTable>

  <!-- A `const` array without `as const` widens to `string[]`, so it degrades too. Narrowing
       is opt-in via `as const`; it must never cost a false error on the plain form. -->
  <UTable :columns="widenedColumns" :rows="rows">
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
    <template #cell-not-a-column="{ row }">{{ expectNumber(row.qty) }}</template>
  </UTable>

  <!-- Regression guard: an EMPTY `columns` array infers `TCol` as `never`. That is "not statically
       known", not "no keys allowed" — every `cell-*` / `header-*` slot must still compile.
       "columns load async, start empty" is the common real-world pattern; this shipped broken once. -->
  <UTable :columns="emptyRefColumns" :rows="rows">
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
    <template #header-name="{ column }">{{ expectString(column.key) }}</template>
  </UTable>

  <UTable :columns="emptyInferredRefColumns" :rows="rows">
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
    <template #header-name="{ column }">{{ expectString(column.key) }}</template>
  </UTable>

  <UTable :columns="emptyComputedColumns" :rows="rows">
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
    <template #header-name="{ column }">{{ expectString(column.key) }}</template>
  </UTable>

  <UTable :columns="emptyConstColumns" :rows="rows">
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
    <template #header-name="{ column }">{{ expectString(column.key) }}</template>
  </UTable>

  <!-- Same-shaped nested children: every row slot, `#nested-row` included, gets a full row. -->
  <UTable :columns="columns" :rows="nestedRows">
    <template #nested-row="{ row }">
      {{ expectString(row.name) }}
      {{ expectNumber(row.nestedLevel) }}
    </template>
    <template #expand="{ row }">{{ expectNumber(row.qty) }}</template>
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
    <template #header-actions="{ selectedRows }">
      {{ expectString(selectedRows[0].name) }}
    </template>
  </UTable>

  <!-- Regression guard: a child that lacks the parent's members. `getFlatRows` emits it to the
       `cell-*` slots and the selection too, so there the parent's members must be narrowed. -->
  <UTable :columns="columns" :rows="mismatchedNestedRows">
    <!-- `nested-row` only receives the child, so its own members need no narrowing. -->
    <template #nested-row="{ row }">
      <!-- @vue-expect-error the child does not carry the parent's `name`. -->
      {{ expectString(row.name) }}
      {{ expectString(row.label) }}
    </template>
    <template #cell-qty="{ row }">
      <!-- @vue-expect-error a flattened nested child need not carry `qty`. -->
      {{ expectNumber(row.qty) }}
    </template>
    <template #header-actions="{ selectedRows }">
      <!-- @vue-expect-error select-all flattens nested children into the selection. -->
      {{ expectString(selectedRows[0].name) }}
    </template>
  </UTable>

  <!-- Explicitly typed rows with differently-shaped children: `nested-row` gets the inferred
       child type; `cell-*` slots get the parent/child union and narrow with `in`. -->
  <UTable :columns="lineColumns" :rows="lines">
    <template #nested-row="{ row }">{{ expectString(row.label) }}</template>
    <template #cell-name="{ row }">
      <!-- @vue-expect-error `name` exists only on the parent rows; narrow first. -->
      {{ expectString(row.name) }}
      <template v-if="'name' in row">{{ expectString(row.name) }}</template>
    </template>
  </UTable>
  <!-- `v-model:selected-rows` binds a ref typed with the selection type, no casts. -->
  <UTable v-model:selected-rows="selectedUsers" :columns="columns" :rows="typedRows" selectable>
    <template #cell-name="{ row }">{{ expectString(row.name) }}</template>
  </UTable>

  <!-- `selectedRows` does not take part in `TRow` inference: a wider selection must not widen
       the row type that the slots receive. -->
  <UTable :columns="columns" :rows="typedRows" :selected-rows="selectedUsersWithExtra">
    <template #cell-name="{ row }">
      {{ expectString(row.name) }}
      <!-- @vue-expect-error `extra` only exists on the selection, `TRow` comes from `rows`. -->
      {{ row.extra }}
    </template>
  </UTable>

  <!-- The emitted selection includes the flattened nested children. -->
  <UTable
    :columns="lineColumns"
    :rows="lines"
    selectable
    @update:selected-rows="(selected) => expectLineSelection(selected)"
  />

  <!-- @vue-expect-error the emitted selection also holds `ChildLine` rows, not only parents. -->
  <UTable :columns="lineColumns" :rows="lines" selectable @update:selected-rows="onParentsOnly" />

  <!-- @vue-expect-error a selection of another row type is rejected. -->
  <UTable :columns="columns" :rows="typedRows" :selected-rows="wrongSelected" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

import UTable from "../UTable.vue";

import type { Column, SelectedSlotRow } from "../types";

interface UserRow {
  id: number;
  name: string;
  qty: number;
}

const columns = ["name", "qty"] as const;
const objectColumns = [{ key: "name" }, { key: "qty" }] as const;

/* Non-literal column sources — slot keys must degrade to `cell-${string}`. */
const dynamicColumns = ref<Column[]>([]);
const looseColumns: string[] = ["name", "qty"];
const widenedColumns = ["name", "qty"];

/* Empty column sources — `TCol` infers as `never` and must degrade, not collapse.
   The inline `:columns="[]"` form lives in `UTableEmptyColumnsTypes.vue`: alongside other
   `#cell-*` call sites here, Vue reuses a widened instantiation and the guard goes vacuous. */
const emptyRefColumns = ref<Column[]>([]);
const emptyInferredRefColumns = ref([]);
const emptyComputedColumns = computed(() => []);
const emptyConstColumns = [] as const;

const rows = [{ id: 1, name: "a", qty: 2 }];
const typedRows = ref<UserRow[]>([]);

/* Nested children with the parent's own shape. */
const nestedRows = [{ id: 1, name: "parent", qty: 2, row: [{ id: 2, name: "child", qty: 1 }] }];

/* A parent whose child lacks the parent's members. */
const mismatchedNestedRows = [{ id: 1, name: "parent", qty: 2, row: [{ id: 2, label: "child" }] }];

/* Differently-shaped children, declared through row interfaces. */
interface ChildLine {
  id: number;
  label: string;
}

interface ParentLine {
  id: number;
  name: string;
  row?: ChildLine[];
}

const lineColumns = ["name", "label"] as const;
const lines: ParentLine[] = [{ id: 1, name: "parent", row: [{ id: 2, label: "child" }] }];

/* Selected rows, typed with the selection type that `update:selectedRows` emits. */
const selectedUsers = ref<SelectedSlotRow<UserRow>[]>([]);
const selectedUsersWithExtra = ref<(SelectedSlotRow<UserRow> & { extra: string })[]>([]);
const wrongSelected = ref<{ id: number; label: string }[]>([]);

function expectLineSelection(selected: SelectedSlotRow<ParentLine>[]) {
  const [first] = selected;

  /* Nested `ChildLine` rows are part of the selection, so parent members need narrowing. */
  return first && ("name" in first ? first.name : first.label);
}

function onParentsOnly(selected: ParentLine[]) {
  return selected;
}

function expectString(value: string) {
  return value;
}

function expectNumber(value: number) {
  return value;
}

function expectBoolean(value: boolean) {
  return value;
}
</script>
