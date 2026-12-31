<script setup lang="ts" generic="TItem extends DataListItem">
import { useTemplateRef } from "vue";
import draggable from "vuedraggable/src/vuedraggable";

import { useUI } from "../composables/useUI";
import { getDefaults } from "../utils/ui";
import { hasSlotContent } from "../utils/helper";

import UIcon from "../ui.image-icon/UIcon.vue";
import UEmpty from "../ui.container-empty/UEmpty.vue";

import { COMPONENT_NAME } from "./constants";
import defaultConfig from "./config";
import { useComponentLocaleMessages } from "../composables/useComponentLocaleMassages";

import type { UnknownObject } from "../types";
import type { Props, DataListItem, SlotItem, UDataListSlots, Config } from "./types";

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<Props<TItem>>(), {
  ...getDefaults<Props<TItem>, Config>(defaultConfig, COMPONENT_NAME),
  list: () => [],
});

defineSlots<UDataListSlots<TItem>>();

const emit = defineEmits([
  /**
   * Triggers when item is sorted (after drag).
   * @property {array} sortData
   */
  "dragSort",
]);

const wrapperRef = useTemplateRef<HTMLDivElement>("wrapper");

const { localeMessages } = useComponentLocaleMessages<typeof defaultConfig.i18n>(
  COMPONENT_NAME,
  defaultConfig.i18n,
  props?.config?.i18n,
);

function isCrossed(element: DataListItem) {
  return Boolean(element.crossed);
}

function hasNestedList(element: DataListItem) {
  return Boolean(
    element.children?.length || (props.nestedKey && (element as UnknownObject)[props.nestedKey]),
  );
}

function onDragEnd() {
  const sortData = prepareSortData(props.list);

  emit("dragSort", sortData);
}

function prepareSortData(list: DataListItem[] = [], parentValue: string | number | null = null) {
  const sortData: DataListItem[] = [];

  list.forEach((item: DataListItem) => {
    const hasItemChildren = item?.children?.length;

    if (hasItemChildren) {
      const childrenItem = prepareSortData(
        item.children,
        (item as UnknownObject)[props.valueKey] as string | number | null,
      );

      childrenItem.forEach((item) => sortData.push(item));
    }

    const parentItem = { ...item, parentValue };

    sortData.push(parentItem);
  });

  return sortData;
}

defineExpose({
  /**
   * A reference to the component's wrapper element for direct DOM manipulation.
   * @property {HTMLDivElement}
   */
  wrapperRef,
});

/**
 * Get element / nested component attributes for each config token ✨
 * Applies: `class`, `config`, redefined default `props` and dev `vl-...` attributes.
 */
const {
  getDataTest,
  config,
  wrapperAttrs,
  emptyAttrs,
  draggableAttrs,
  nestedAttrs,
  itemWrapperAttrs,
  itemAttrs,
  labelAttrs,
  labelCrossedAttrs,
  customActionsAttrs,
  dragIconAttrs,
  dragAttrs,
} = useUI<Config>(defaultConfig);
</script>

<template>
  <div ref="wrapper" v-bind="wrapperAttrs">
    <!--
      @slot Use it to add custom empty state.
      @binding {string} empty-title
      @binding {string} empty-description
    -->
    <slot
      v-if="!hideEmptyStateForNesting && !list?.length"
      name="empty"
      :empty-title="localeMessages.emptyTitle"
      :empty-description="localeMessages.emptyDescription"
    >
      <UEmpty
        :title="localeMessages.emptyTitle"
        :description="localeMessages.emptyDescription"
        v-bind="emptyAttrs"
      />
    </slot>

    <draggable
      v-else
      :list="list"
      :item-key="valueKey"
      :group="{ name: group }"
      handle=".icon-drag"
      :animation="animationDuration"
      :ghost-class="config.draggableGhost"
      :drag-class="config.draggableDrag"
      :force-fallback="forceFallback"
      :fallback-on-body="fallbackOnBody"
      :fallback-class="fallbackClass"
      v-bind="draggableAttrs"
      :data-test="getDataTest()"
      @end="onDragEnd"
    >
      <template #item="{ element }">
        <div :id="element[valueKey]" v-bind="itemWrapperAttrs" :data-test="getDataTest('item')">
          <div v-bind="itemAttrs" :data-test="getDataTest(`item-${element[valueKey]}`)">
            <div v-bind="dragAttrs">
              <!--
                @slot Use it to add something instead of the drag icon.
                @binding {object} item
                @binding {string} icon-name
              -->
              <slot name="drag" :item="element" :icon-name="config.defaults.dragIcon">
                <UIcon
                  color="neutral"
                  variant="light"
                  :name="config.defaults.dragIcon"
                  v-bind="dragIconAttrs"
                />
              </slot>
            </div>

            <div v-bind="isCrossed(element) ? labelCrossedAttrs : labelAttrs">
              <!--
                @slot Use it to modify label.
                @binding {object} item
                @binding {boolean} crossed
              -->
              <slot name="label" :item="element" :crossed="isCrossed(element)">
                {{ element[labelKey] }}
              </slot>
            </div>

            <template v-if="element.actions !== false">
              <div
                v-if="hasSlotContent($slots['actions'], { item: element })"
                v-bind="customActionsAttrs"
              >
                <!--
                  @slot Use it to add custom actions.
                  @binding {object} item
                -->
                <slot name="actions" :item="element" />
              </div>
            </template>
          </div>

          <UDataList
            v-if="hasNestedList(element)"
            hide-empty-state-for-nesting
            :list="element.children"
            :group="group"
            :size="size"
            :label-key="labelKey"
            :value-key="valueKey"
            :nested-key="nestedKey"
            :animation-duration="animationDuration"
            :force-fallback="forceFallback"
            :fallback-on-body="fallbackOnBody"
            :fallback-class="fallbackClass"
            v-bind="nestedAttrs"
            :class="!element.children?.length && 'min-h-4'"
            :data-test="getDataTest('table')"
            @drag-sort="onDragEnd"
          >
            <!-- The nested list is built from the untyped `element.children`, so it yields
                 `SlotItem<DataListItem>`. `SlotItem<TItem>` already includes every nested child
                 type of `TItem`, so forwarding it as `SlotItem<TItem>` promises nothing extra. -->
            <template #drag="slotProps">
              <!--
                @slot Use it to add something instead of the drag icon.
                @binding {object} item
                @binding {string} icon-name
              -->
              <slot
                name="drag"
                :item="slotProps.item as SlotItem<TItem>"
                :icon-name="slotProps.iconName"
              />
            </template>

            <template #label="slotProps">
              <!--
                @slot Use it to modify label.
                @binding {object} item
                @binding {boolean} crossed
              -->
              <slot
                name="label"
                :item="slotProps.item as SlotItem<TItem>"
                :crossed="slotProps.crossed"
              />
            </template>

            <template #actions="slotProps">
              <!--
                @slot Use it to add custom actions.
                @binding {object} item
              -->
              <slot name="actions" :item="slotProps.item as SlotItem<TItem>" />
            </template>
          </UDataList>
        </div>
      </template>
    </draggable>
  </div>
</template>
