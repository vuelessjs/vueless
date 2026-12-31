<!-- Type-level fixture: checked by `npm run ts:check`, never mounted.
     Proves slot props infer from the `list` prop at a real call site. -->
<template>
  <UDataList :list="list">
    <!-- The items have no differently-shaped children, so the caller's members are guaranteed;
         the reserved keys (`crossed`, `actions`, `children`) are optional. -->
    <template #label="{ item, crossed }">
      {{ expectString(item.label) }}
      {{ expectString(item.owner) }}
      {{ expectNumber(item.value) }}
      {{ expectBoolean(crossed) }}
    </template>

    <template #drag="{ item, iconName }">
      {{ expectString(item.label) }}
      {{ expectString(iconName) }}
    </template>

    <template #actions="{ item }">
      {{ expectString(item.owner) }}
    </template>

    <template #empty="{ emptyTitle, emptyDescription }">
      {{ expectString(emptyTitle) }}
      {{ expectString(emptyDescription) }}
    </template>
  </UDataList>

  <!-- A list from a non-literal source still exposes the declared item shape. -->
  <UDataList :list="typedList">
    <template #label="{ item }">{{ expectString(item.label) }}</template>
  </UDataList>

  <UDataList :list="list">
    <template #label="{ item }">
      <!-- @vue-expect-error `nonExistent` is not a key of the inferred item. -->
      {{ item.nonExistent }}
    </template>
  </UDataList>

  <!-- Regression guard: the component renders ITSELF with `:list="element.children"`, so nested
       children reach every item slot. A grandchild without `owner` makes the slot item a union:
       `owner` must be narrowed, while members every level has stay guaranteed. -->
  <UDataList :list="deepList">
    <template #label="{ item }">
      <!-- @vue-expect-error a grandchild at depth 2 does not carry `owner`. -->
      {{ expectString(item.owner) }}
      <template v-if="'owner' in item">{{ expectString(item.owner) }}</template>
    </template>
    <template #drag="{ item }">{{ expectString(item.label) }}</template>
    <template #actions="{ item }">{{ expectNumber(item.value) }}</template>
  </UDataList>
</template>

<script setup lang="ts">
import { ref } from "vue";

import UDataList from "../UDataList.vue";

interface UserItem {
  value: number;
  label: string;
  owner: string;
}

const list = [{ value: 1, label: "a", owner: "alice" }];
const typedList = ref<UserItem[]>([]);

/* A parent whose grandchild lacks `owner` and adds `extraOnly`. */
const deepList = [
  {
    value: 1,
    label: "Parent",
    owner: "alice",
    children: [
      {
        value: 11,
        label: "Child",
        children: [{ value: 111, label: "Grandchild", extraOnly: true }],
      },
    ],
  },
];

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
