<script setup lang="ts">
import {
  computed,
  useSlots,
  watch,
  useId,
  useTemplateRef,
  nextTick,
  ref,
  onMounted,
  onBeforeUnmount,
} from "vue";

import { useUI } from "../composables/useUI";
import { getDefaults } from "../utils/ui";
import { hasSlotContent } from "../utils/helper";

import ULink from "../ui.button-link/ULink.vue";
import UIcon from "../ui.image-icon/UIcon.vue";
import UHeader from "../ui.text-header/UHeader.vue";
import UButton from "../ui.button/UButton.vue";

import defaultConfig from "./config";
import { COMPONENT_NAME } from "./constants";
import { registerModal, unregisterModal, isTopModal } from "./modalStack";

import type { Props, Config } from "./types";

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<Props>(), {
  ...getDefaults<Props, Config>(defaultConfig, COMPONENT_NAME),
  modelValue: false,
  backTo: "",
  backLabel: "",
});

const emit = defineEmits([
  /**
   * Triggers when the modal is toggled.
   * @property {Boolean} value
   */
  "update:modelValue",

  /**
   * Triggers when a back link is clicked.
   */
  "back",

  /**
   * Triggers when the modal is closed.
   */
  "close",
]);

const elementId = props.id || useId();
const modalKey = Symbol(COMPONENT_NAME);

const slots = useSlots();

const wrapperRef = useTemplateRef<HTMLDivElement>("wrapper");

const isWrapperTransitionComplete = ref(false);
const isMouseDownOnOverlay = ref(false);

const isShownModal = computed({
  get: () => props.modelValue,
  set: (value) => emit("update:modelValue", value),
});

const isShownArrowButton = computed(() => {
  return Object.keys(props.backTo || {}).length > 0;
});

const isExistHeader = computed(() => {
  return (
    props.title ||
    hasSlotContent(slots["before-title"]) ||
    hasSlotContent(slots["title"]) ||
    hasSlotContent(slots["after-title"]) ||
    hasSlotContent(slots["actions"])
  );
});

const isExistFooter = computed(() => {
  return hasSlotContent(slots["footer-left"]) || hasSlotContent(slots["footer-right"]);
});

function getFocusableElements() {
  if (!wrapperRef.value) return [];

  return Array.from(
    wrapperRef.value.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  ).filter(isFocusableElement);
}

function isFocusableElement(element: Element) {
  if (element.matches(":disabled, [tabindex='-1']") || element.closest("[hidden], [inert]")) {
    return false;
  }

  let ancestor: Element | null = element;

  while (ancestor) {
    const style = getComputedStyle(ancestor);

    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.visibility === "collapse"
    ) {
      return false;
    }

    ancestor = ancestor.parentElement;
  }

  return true;
}

function trapFocus(e: KeyboardEvent) {
  if (e.key !== "Tab" || !isTopModal(modalKey)) return;

  const focusableElements = getFocusableElements();

  if (!focusableElements.length) {
    e.preventDefault();
    wrapperRef.value?.focus();

    return;
  }

  const firstElement = focusableElements.at(0) as HTMLElement;
  const lastElement = focusableElements.at(-1) as HTMLElement;

  const activeElement = document.activeElement;
  const isFocusInside = activeElement && wrapperRef.value?.contains(activeElement);

  const isAtStart = activeElement === firstElement || activeElement === wrapperRef.value;
  const shouldWrapBackward = e.shiftKey && (isAtStart || !isFocusInside);
  const shouldWrapForward = !e.shiftKey && (activeElement === lastElement || !isFocusInside);

  // Shift+Tab from the wrapper or first control stays inside the modal.
  if (shouldWrapBackward) {
    e.preventDefault();
    lastElement.focus();

    return;
  }

  // Tab - if focused on the last element, move to the first
  if (shouldWrapForward) {
    e.preventDefault();
    firstElement.focus();
  }
}

watch(isShownModal, (newValue) => {
  onChangeShownModal(newValue);

  if (!newValue) emit("close");
});

function onChangeShownModal(newValue: boolean) {
  toggleEventListeners();
  toggleOverflow();

  if (newValue) {
    nextTick(() => wrapperRef.value?.focus());
  } else {
    isWrapperTransitionComplete.value = false;
  }
}

function toggleOverflow() {
  if (isShownModal.value) {
    registerModal(modalKey, () => wrapperRef.value?.focus());
  } else {
    unregisterModal(modalKey);
  }
}

onMounted(() => {
  if (isShownModal.value) onChangeShownModal(true);
});

onBeforeUnmount(() => {
  document.removeEventListener("keydown", trapFocus);
  document.removeEventListener("keydown", onKeydownEsc);
  unregisterModal(modalKey);
});

function toggleEventListeners() {
  if (isShownModal.value) {
    document.addEventListener("keydown", trapFocus);
    document.addEventListener("keydown", onKeydownEsc);
  } else {
    document.removeEventListener("keydown", trapFocus);
    document.removeEventListener("keydown", onKeydownEsc);
  }
}

function onClickBackLink() {
  emit("back");
}

function onMouseDownOverlay() {
  isMouseDownOnOverlay.value = true;
}

function onClickOutside() {
  if (!props.closeOnOverlay || !isMouseDownOnOverlay.value) return;

  closeModal();
  isMouseDownOnOverlay.value = false;
}

function onKeydownEsc(e: KeyboardEvent) {
  if (e.key !== "Escape" || !props.closeOnEsc || !isTopModal(modalKey)) return false;

  closeModal();

  return true;
}

function onWrapperKeydownEsc(e: KeyboardEvent) {
  if (onKeydownEsc(e)) e.stopPropagation();
}

function closeModal() {
  isShownModal.value = false;

  emit("close");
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
const mutatedProps = computed(() => ({
  /* component state, not a props */
  wrapperTransitionCompleted: isWrapperTransitionComplete.value,
}));

const {
  getDataTest,
  config,
  modalAttrs,
  titleAttrs,
  backLinkWrapperAttrs,
  backLinkAttrs,
  backLinkIconAttrs,
  closeIconAttrs,
  overlayAttrs,
  wrapperAttrs,
  innerWrapperAttrs,
  headerAttrs,
  descriptionAttrs,
  bodyAttrs,
  footerLeftAttrs,
  footerAttrs,
  footerRightAttrs,
  closeButtonAttrs,
  beforeTitleAttrs,
  titleFallbackAttrs,
} = useUI<Config>(defaultConfig, mutatedProps);
</script>

<template>
  <Transition v-bind="config.overlayTransition" appear>
    <div v-if="isShownModal" v-bind="overlayAttrs" />
  </Transition>

  <Transition
    v-bind="config.wrapperTransition"
    appear
    @after-enter="isWrapperTransitionComplete = true"
    @leave="isWrapperTransitionComplete = false"
  >
    <div
      v-if="isShownModal"
      :id="elementId"
      ref="wrapper"
      tabindex="0"
      v-bind="wrapperAttrs"
      :data-test="getDataTest()"
      @keydown.self.esc="onWrapperKeydownEsc"
    >
      <div
        v-bind="innerWrapperAttrs"
        @mousedown.self="onMouseDownOverlay"
        @click.self="onClickOutside"
      >
        <div v-bind="modalAttrs">
          <div v-if="isExistHeader" v-bind="headerAttrs">
            <div v-bind="beforeTitleAttrs">
              <!-- @slot Use it to add something before the header title. -->
              <slot name="before-title" />
              <!--
                @slot Use it to add something to the left side of the header.
                @binding {string} title
              -->
              <slot name="title" :title="title">
                <div v-bind="titleFallbackAttrs">
                  <div v-if="isShownArrowButton" v-bind="backLinkWrapperAttrs">
                    <UIcon
                      size="2xs"
                      color="neutral"
                      :name="config.defaults.backIcon"
                      v-bind="backLinkIconAttrs"
                    />

                    <ULink
                      size="sm"
                      color="neutral"
                      :to="backTo"
                      :label="backLabel"
                      v-bind="backLinkAttrs"
                      @click="onClickBackLink"
                    />
                  </div>

                  <UHeader :label="title" size="sm" v-bind="titleAttrs" />
                  <div v-if="description" v-bind="descriptionAttrs" v-text="description" />
                </div>
              </slot>
              <!-- @slot Use it to add something after the header title. -->
              <slot name="after-title" />
            </div>

            <!--
              @slot Use it to add something instead of the close button.
              @binding {string} icon-name
              @binding {function} close
            -->
            <slot name="actions" :icon-name="config.defaults.closeIcon" :close="closeModal">
              <UButton
                v-if="closeOnCross"
                size="2xs"
                square
                color="grayscale"
                variant="ghost"
                v-bind="closeButtonAttrs"
                @click="closeModal"
              >
                <UIcon
                  interactive
                  size="sm"
                  color="grayscale"
                  :name="config.defaults.closeIcon"
                  v-bind="closeIconAttrs"
                  :data-test="getDataTest('close')"
                />
              </UButton>
            </slot>
          </div>

          <div v-bind="bodyAttrs">
            <!-- @slot Use it to add something into the modal body. -->
            <slot />
          </div>

          <div v-if="isExistFooter" v-bind="footerAttrs">
            <div v-if="hasSlotContent($slots['footer-left'])" v-bind="footerLeftAttrs">
              <!-- @slot Use it to add something to the left side of the footer. -->
              <slot name="footer-left" />
            </div>

            <div v-if="hasSlotContent($slots['footer-right'])" v-bind="footerRightAttrs">
              <!-- @slot Use it to add something to the right side of the footer. -->
              <slot name="footer-right" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>
