import type { Component, InjectionKey, Ref } from "vue";

/*
  This const is needed to prevent the issue in script setup:
 `defineProps` is referencing locally declared variables. (vue/valid-define-props)
 */
export const COMPONENT_NAME = "UTable";

/*
  Provide a ref to a component here to replace the default empty state of every table;
  it gets the `description` prop. It replaces UEmpty together with the table's `bodyEmptyState`
  config, which styles UEmpty's own parts. A null value keeps the default UEmpty.
 */
export const TableEmptyStateSymbol: InjectionKey<Readonly<Ref<Component | null>>> = Symbol.for(
  "vueless:table-empty-state",
);
