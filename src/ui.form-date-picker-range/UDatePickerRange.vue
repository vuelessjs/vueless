<script setup lang="ts" generic="TModelValue extends RangeDate">
import { computed, watch, ref, nextTick, provide, useId, useTemplateRef, watchEffect } from "vue";

import { merge } from "lodash-es";

import { useUI } from "../composables/useUI";
import { getDefaults } from "../utils/ui";

import UIcon from "../ui.image-icon/UIcon.vue";
import UInput from "../ui.form-input/UInput.vue";
import UCalendar from "../ui.form-calendar/UCalendar.vue";
import UDatePickerRangePeriodMenu from "./UDatePickerRangePeriodMenu.vue";
import UDatePickerRangeInputs from "./UDatePickerRangeInputs.vue";
import UButton from "../ui.button/UButton.vue";

import vClickOutside from "../v.click-outside/vClickOutside";

import {
  addDays,
  addMonths,
  addYears,
  getEndOfMonth,
  getEndOfQuarter,
  getEndOfWeek,
  getEndOfYear,
  getStartOfMonth,
  getStartOfQuarter,
  getStartOfWeek,
  getStartOfYear,
  getDatesDifference,
  isSameDay,
} from "../ui.form-calendar/utilDate";

import { formatDate, parseDate, dateIsOutOfRange } from "../ui.form-calendar/utilCalendar";

import {
  getWeekDateList,
  getYearDateList,
  getQuartersDateList,
  getMonthsDateList,
  type DatePeriodRange,
} from "./utilDateRange";

import { Direction, useAutoPosition } from "../composables/useAutoPosition";
import { useLocale } from "./useLocale";
import { useUserFormat } from "./useUserFormat";

import defaultConfig from "./config";
import {
  COMPONENT_NAME,
  DATE_PICKER_BUTTON_TYPE,
  DATE_PICKER_INPUT_TYPE,
  INPUT_RANGE_FORMAT,
  ShiftAction,
  Period,
} from "./constants";

import type { Ref, WritableComputedRef } from "vue";
import type {
  IsDatePeriodOutOfRange,
  ShiftActions,
  SortedLocale,
  Props,
  UDatePickerRangeInputsAttrs,
  UDatePickerRangePeriodMenuAttrs,
  Config,
} from "./types";
import type { RangeDate, Config as UCalendarConfig } from "../ui.form-calendar/types";
import type { ComponentExposed, KeyAttrsWithConfig } from "../types";

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<Props<TModelValue>>(), {
  ...getDefaults<Props<TModelValue>, Config>(defaultConfig, COMPONENT_NAME),
  customRangeButton: () => ({ range: { from: null, to: null } }),
  periods: () =>
    getDefaults<Props<TModelValue>, Config>(defaultConfig, COMPONENT_NAME).periods || [],
  modelValue: undefined,
  minDate: undefined,
  maxDate: undefined,
  dayClasses: undefined,
  placeholder: "",
  label: "",
});

const emit = defineEmits([
  /**
   * Triggers when date picker range value changes.
   * @property {object} range
   */
  "update:modelValue",
]);

type UButtonRef = InstanceType<typeof UButton>;
type UInputRef = InstanceType<typeof UInput>;

const isShownMenu = ref(false);
const wrapperRef = useTemplateRef<HTMLDivElement>("wrapper");
const calendarRef = useTemplateRef<ComponentExposed<typeof UCalendar>>("calendar");
const menuRef = useTemplateRef<HTMLDivElement>("menu");
const buttonRef = useTemplateRef<UButtonRef>("button");
const buttonPrevRef = useTemplateRef<UButtonRef>("button-prev");
const buttonNextRef = useTemplateRef<UButtonRef>("button-next");
const inputRef = useTemplateRef<UInputRef>("input");
const rageInputs = useTemplateRef<ComponentExposed<typeof UDatePickerRangeInputs>>("range-inputs");

const { isTop, isRight, adjustPositionY, adjustPositionX } = useAutoPosition(
  wrapperRef,
  menuRef,
  computed(() => ({ x: props.openDirectionX, y: props.openDirectionY })),
  { x: "left", y: "bottom" },
);

const { locale, userFormatLocale } = useLocale(props);

const isPeriod = computed(() => {
  return {
    week: period.value === Period.Week,
    month: period.value === Period.Month,
    quarter: period.value === Period.Quarter,
    year: period.value === Period.Year,
    ownRange: period.value === Period.OwnRange,
    custom: period.value === Period.Custom,
  };
});

const elementId = props.id || useId();

const calendarValue = ref(props.modelValue);
const activeDate: Ref<string | Date | null> = ref(
  props.modelValue.from !== null
    ? parseDate<SortedLocale>(props.modelValue.from, props.dateFormat, locale.value)
    : new Date(),
);
let isInvalidPeriodsWarned = false;
const allowedPeriods = computed(() => getAllowedPeriods());
const isPeriodSwitchShown = computed(() => {
  const hasCustomRange = Boolean(
    props.customRangeButton.range.from && props.customRangeButton.range.to,
  );
  const periodButtonCount = allowedPeriods.value.filter((type) => type !== Period.Custom).length;

  return periodButtonCount + Number(hasCustomRange) > 1;
});
const rawPeriod = ref(Period.OwnRange);
const period = computed({
  get: () => getAllowedPeriod(rawPeriod.value),
  set: (value: Period) => (rawPeriod.value = value),
});
const rangeStart = ref("");
const rangeEnd = ref("");
const inputRangeFromError = ref("");
const inputRangeToError = ref("");
const calendarInnerValue: Ref<RangeDate> = ref({ from: "", to: "" });
const periodDateList: Ref<DatePeriodRange[]> = ref([]);

provide<IsDatePeriodOutOfRange>("isDatePeriodOutOfRange", (datePeriod: DatePeriodRange) => {
  return isDatePeriodOutOfRange(datePeriod);
});

const rangeInputsAttrs = computed(() => ({
  rangeInputFirstAttrs,
  rangeInputLastAttrs,
}));

const rangePeriodMenuAttrs = computed(() => ({
  periodRowAttrs,
  periodButtonAttrs,
  periodButtonActiveAttrs,
  periodDateAttrs,
  periodDateCurrentAttrs,
  periodDateSelectedAttrs,
  periodDateCurrentSelectedAttrs,
  periodDateListAttrs,
  rangeSwitchButtonAttrs,
  rangeSwitchTitleAttrs,
  rangeSwitchWrapperAttrs,
  customRangeButtonAttrs,
  customRangeDescriptionAttrs,
}));

const localValue: WritableComputedRef<RangeDate> = computed({
  get: () => {
    return {
      from: parseDate<SortedLocale>(props.modelValue.from || null, props.dateFormat, locale.value),
      to: parseDate<SortedLocale>(props.modelValue.to || null, props.dateFormat, locale.value),
    };
  },
  set: (value) => {
    const parsedDateFrom = parseDate<SortedLocale>(
      value.from || null,
      props.dateFormat,
      locale.value,
    );
    const parsedDateTo = parseDate<SortedLocale>(value.to || null, props.dateFormat, locale.value);

    if (!value.from && !value.to) {
      emit("update:modelValue", { from: null, to: null });
    } else {
      let from = null;
      let to = null;

      if (parsedDateFrom) {
        from = props.dateFormat
          ? formatDate(parsedDateFrom, props.dateFormat, locale.value)
          : parsedDateFrom;
      }

      if (parsedDateTo) {
        to = props.dateFormat
          ? formatDate(parsedDateTo, props.dateFormat, locale.value)
          : parsedDateTo;
      }

      emit("update:modelValue", { from, to });
    }

    activeDate.value = props.dateFormat ? parsedDateFrom || new Date() : value.from || new Date();
  },
});

const rangeInputName = computed(() => `rangeInput-${elementId}`);

const isVariant = computed(() => ({
  button: props.variant === DATE_PICKER_BUTTON_TYPE,
  input: props.variant === DATE_PICKER_INPUT_TYPE,
}));

const clickOutsideOptions = computed(() => {
  if (isVariant.value.input) {
    return { ignore: [inputRef.value?.inputRef] };
  }

  return {
    ignore: [
      buttonRef.value?.buttonRef,
      buttonPrevRef.value?.buttonRef,
      buttonNextRef.value?.buttonRef,
    ],
  };
});

const { userFormatDate } = useUserFormat(
  localValue,
  userFormatLocale,
  props.dateFormat,
  isPeriod,
  locale,
  props.userDateFormat,
);

watch(calendarValue, () => {
  localValue.value = {
    from: calendarValue.value.from,
    to: calendarValue.value.to,
  };
});

watch(
  () => props.modelValue,
  () => {
    if (String(props.modelValue.to) !== String(calendarValue.value.to)) {
      calendarValue.value.to = props.modelValue.to;
    }

    if (String(props.modelValue.from) !== String(calendarValue.value.from)) {
      calendarValue.value.from = props.modelValue.from;
    }

    const parsedDateFrom = parseDate(props.modelValue.from, props.dateFormat, locale.value);
    const parsedDateTo = parseDate(props.modelValue.to, props.dateFormat, locale.value);

    rangeStart.value = props.modelValue.from
      ? formatDate(parsedDateFrom, INPUT_RANGE_FORMAT, locale.value)
      : "";

    rangeEnd.value = props.modelValue.to
      ? formatDate(parsedDateTo, INPUT_RANGE_FORMAT, locale.value)
      : "";

    inputRangeFromError.value = "";
    inputRangeToError.value = "";
  },
  { deep: true, immediate: true },
);

watch(period, () => {
  const isDate = localValue.value.from !== null;

  if (isDate && !props.dateFormat) {
    activeDate.value = isDate ? localValue.value.from : new Date();
  }

  if (isDate && props.dateFormat) {
    activeDate.value = isDate
      ? parseDate(localValue.value.from, props.dateFormat, locale.value)
      : new Date();
  }
});

function isDatePeriodOutOfRange(datePeriod: DatePeriodRange) {
  const isStartOutOfRange = dateIsOutOfRange(
    datePeriod.startRange,
    props.minDate,
    props.maxDate,
    locale.value,
    props.dateFormat,
  );

  const isEndOutOfRange = dateIsOutOfRange(
    datePeriod.endRange,
    props.minDate,
    props.maxDate,
    locale.value,
    props.dateFormat,
  );

  const minDateWithinRange = props.minDate && datePeriod.startRange <= props.minDate;
  const maxDateWithinRange = props.maxDate && datePeriod.endRange >= props.maxDate;

  return (isStartOutOfRange && !minDateWithinRange) || (isEndOutOfRange && !maxDateWithinRange);
}

function activate() {
  isShownMenu.value = true;

  nextTick(() => {
    adjustPositionY();
    adjustPositionX();

    menuRef.value?.focus({ preventScroll: true });
  });
}

function deactivate() {
  isShownMenu.value = false;
}

function getAllowedPeriods(): readonly Period[] {
  const allPeriods = Object.values(Period);
  const validPeriods = allPeriods.filter((type) => props.periods.includes(type));

  if (validPeriods.length) return validPeriods;

  if (import.meta.env.DEV && !isInvalidPeriodsWarned) {
    // eslint-disable-next-line no-console
    console.warn(`[${COMPONENT_NAME}] No valid "periods" provided, falling back to all periods.`);
    isInvalidPeriodsWarned = true;
  }

  return allPeriods;
}

function getAllowedPeriod(detectedPeriod: Period): Period {
  if (detectedPeriod === Period.Custom || allowedPeriods.value.includes(detectedPeriod)) {
    return detectedPeriod;
  }

  return allowedPeriods.value.includes(Period.OwnRange) ? Period.OwnRange : allowedPeriods.value[0];
}

setDefaultPeriodForButton();

function setDefaultPeriodForButton() {
  const { modelValue, dateFormat } = props;

  const from = parseDate<SortedLocale>(modelValue.from, dateFormat, locale.value) || new Date();
  const to = parseDate<SortedLocale>(modelValue.to, dateFormat, locale.value) || new Date();

  const customFrom = props.customRangeButton.range.from || new Date();
  const customTo = props.customRangeButton.range.to || new Date();

  const isWeekPeriod =
    String(from) === String(getStartOfWeek(from, { weekStartsOn: 1 })) &&
    String(to) === String(getEndOfWeek(to, { weekStartsOn: 1 }));
  const isMonthPeriod =
    String(from) === String(getStartOfMonth(from)) &&
    String(to) === String(getEndOfMonth(to)) &&
    from.getMonth() === to.getMonth();
  const isQuarterPeriod =
    String(from) === String(getStartOfQuarter(from)) && String(to) === String(getEndOfQuarter(to));
  const isYearPeriod =
    String(from) === String(getStartOfYear(from)) && String(to) === String(getEndOfYear(to));
  const isCustomPeriod = String(from) === String(customFrom) && String(to) === String(customTo);

  if (!modelValue.from && !modelValue.to) {
    period.value = Period.OwnRange;
  } else if (isYearPeriod) {
    period.value = Period.Year;
  } else if (isMonthPeriod) {
    period.value = Period.Month;
  } else if (isQuarterPeriod) {
    period.value = Period.Quarter;
  } else if (isWeekPeriod) {
    period.value = Period.Week;
  } else if (isCustomPeriod) {
    period.value = Period.Custom;
  } else {
    period.value = Period.OwnRange;
  }
}

function onClickShiftDatesList(action: ShiftActions) {
  const defaultRange = action === ShiftAction.Prev ? -1 : 1;
  const yearRange = action === ShiftAction.Prev ? -12 : 12;
  const parsedActiveDate = parseDate(activeDate.value, props.dateFormat, locale.value);

  if (isPeriod.value.week && parsedActiveDate) {
    activeDate.value = addMonths(parsedActiveDate, defaultRange);
    periodDateList.value = getWeekDateList(activeDate.value, locale.value.months.shorthand);
  }

  if (isPeriod.value.month && parsedActiveDate) {
    activeDate.value = addYears(parsedActiveDate, defaultRange);
    periodDateList.value = getMonthsDateList(activeDate.value, locale.value.months.longhand);
  }

  if (isPeriod.value.quarter && parsedActiveDate) {
    activeDate.value = addYears(parsedActiveDate, defaultRange);
    periodDateList.value = getQuartersDateList(activeDate.value, locale.value.quarter);
  }

  if (isPeriod.value.year && parsedActiveDate) {
    activeDate.value = addYears(parsedActiveDate, yearRange);
    periodDateList.value = getYearDateList(activeDate.value);
  }
}

function shiftRangeNext(to: Date, from: Date, daysDifference: number) {
  if (isPeriod.value.ownRange) {
    const nextDate = {
      title: "",
      startRange: addDays(from, daysDifference),
      endRange: addDays(to, daysDifference),
    };

    if (isDatePeriodOutOfRange(nextDate)) return;

    localValue.value = {
      from: nextDate.startRange,
      to: nextDate.endRange,
    };

    return;
  }

  let nextDate = periodDateList.value.find((item) => item.startRange > from);

  if (!nextDate) {
    onClickShiftDatesList(ShiftAction.Next);

    nextDate = periodDateList.value.find((item) => item.startRange > from);
  }

  if (nextDate && isDatePeriodOutOfRange(nextDate)) return;

  if (nextDate) {
    localValue.value = {
      from: nextDate.startRange,
      to: nextDate.endRange,
    };
  }
}

function shiftRangePrev(to: Date, from: Date, daysDifference: number) {
  if (isPeriod.value.ownRange) {
    const previousDate = {
      title: "",
      startRange: addDays(from, daysDifference * -1),
      endRange: addDays(to, daysDifference * -1),
    };

    if (isDatePeriodOutOfRange(previousDate)) return;

    localValue.value = {
      from: previousDate.startRange,
      to: previousDate.endRange,
    };
  } else {
    const reverseDatesList = [...periodDateList.value].reverse();

    let previousDate = reverseDatesList.find(
      (item) => localValue.value.to && item.endRange < localValue.value.to,
    );

    if (!previousDate) {
      onClickShiftDatesList(ShiftAction.Prev);

      const reverseDatesList = [...periodDateList.value].reverse();

      previousDate = reverseDatesList.find(
        (item) => localValue.value.to && item.endRange < localValue.value.to,
      );
    }

    if (previousDate && isDatePeriodOutOfRange(previousDate)) return;

    if (previousDate) {
      localValue.value = {
        from: previousDate.startRange,
        to: previousDate.endRange,
      };
    }
  }
}

function getPeriodDateList(date: Date): DatePeriodRange[] {
  if (isPeriod.value.week) return getWeekDateList(date, locale.value.months.shorthand);
  if (isPeriod.value.month) return getMonthsDateList(date, locale.value.months.longhand);
  if (isPeriod.value.quarter) return getQuartersDateList(date, locale.value.quarter);
  if (isPeriod.value.year) return getYearDateList(date);

  return [];
}

function onClickShiftRange(action: ShiftActions) {
  const isLeavingCustom = isPeriod.value.custom;

  if (isLeavingCustom) {
    period.value = Period.OwnRange;
  }

  const millisecondsPerSecond = 1000;
  const secondsPerMinute = 60;
  const minutesPerHour = 60;
  const hoursPerDay = 24;

  const millisecondsPerDay =
    millisecondsPerSecond * secondsPerMinute * minutesPerHour * hoursPerDay;

  const from = parseDate<SortedLocale>(localValue.value.from, props.dateFormat, locale.value);
  let to = parseDate<SortedLocale>(localValue.value.to, props.dateFormat, locale.value);

  if (!from) return;
  to = to || addDays(from, 1);

  if (isLeavingCustom && !isPeriod.value.ownRange) {
    periodDateList.value = getPeriodDateList(from);
  }

  const daysDifference = Math.ceil(Math.abs(getDatesDifference(from, to)) / millisecondsPerDay);

  action === ShiftAction.Next
    ? shiftRangeNext(to, from, daysDifference)
    : shiftRangePrev(to, from, daysDifference);
}

async function focusRangeInput(value: RangeDate) {
  const parsedNewValueFrom = parseDate<SortedLocale>(value.from, props.dateFormat, locale.value);
  const parsedNewDateTo = parseDate<SortedLocale>(value.to, props.dateFormat, locale.value);

  const parsedCurrentValueFrom = parseDate<SortedLocale>(
    calendarInnerValue.value.from || null,
    props.dateFormat,
    locale.value,
  );
  const parsedCurrentValueTo = parseDate<SortedLocale>(
    calendarInnerValue.value.to || null,
    props.dateFormat,
    locale.value,
  );

  const isSameFromValue =
    parsedCurrentValueFrom &&
    parsedNewValueFrom &&
    isSameDay(parsedCurrentValueFrom, parsedNewValueFrom);

  const isSameToValue =
    parsedCurrentValueTo && parsedNewDateTo && isSameDay(parsedCurrentValueTo, parsedNewDateTo);

  await nextTick(() => {
    if (!isSameFromValue || !parsedCurrentValueFrom) {
      (rageInputs.value?.rangeInputStartRef?.inputRef as HTMLInputElement).focus();

      return;
    }

    if (!isSameToValue || !parsedCurrentValueTo) {
      (rageInputs.value?.rangeInputEndRef?.inputRef as HTMLInputElement).focus();

      return;
    }
  });
}

function onInputCalendar(value: RangeDate) {
  if (value.from && value.to) {
    // Wait for modelValue to sync range inputs, otherwise their unmount re-emits stale values.
    nextTick(deactivate);
  } else {
    focusRangeInput(value);
  }

  calendarInnerValue.value = value;
}

defineExpose({
  /**
   * A reference to the component's wrapper element for direct DOM manipulation.
   * @property {HTMLDivElement}
   */
  wrapperRef,

  /**
   * Reference to the UCalendar component instance for direct DOM manipulation.
   * @property {ComponentExposed<typeof UCalendar>}
   */
  calendarRef,
});

/**
 * Get element / nested component attributes for each config token ✨
 * Applies: `class`, `config`, redefined default `props` and dev `vl-...` attributes.
 */
const mutatedProps = computed(() => ({
  openDirectionY: isTop.value ? Direction.Top : Direction.Bottom,
  openDirectionX: isRight.value ? Direction.Right : Direction.Left,
  error: Boolean(props.error),
  description: Boolean(props.description),
  /* component state, not a props */
  opened: isShownMenu.value,
  week: isPeriod.value.week,
  month: isPeriod.value.month,
  quarter: isPeriod.value.quarter,
  year: isPeriod.value.year,
  customRangeButtonDescription: Boolean(props.customRangeButton.description),
  periodSwitch: isPeriodSwitchShown.value,
}));

const {
  getDataTest,
  config,
  wrapperAttrs,
  rightIconAttrs,
  datepickerCalendarAttrs,
  datepickerInputAttrs,
  menuAttrs,
  rangeButtonAttrs,
  rangeButtonShiftAttrs,
  rangeButtonSelectAttrs,
  rangeInputWrapperAttrs,
  rangeInputErrorAttrs,
  datepickerInputActiveAttrs,
  rangeInputFirstAttrs,
  rangeInputLastAttrs,
  periodRowAttrs,
  periodButtonAttrs,
  periodButtonActiveAttrs,
  periodDateAttrs,
  periodDateCurrentAttrs,
  periodDateSelectedAttrs,
  periodDateCurrentSelectedAttrs,
  periodDateListAttrs,
  rangeSwitchButtonAttrs,
  rangeSwitchTitleAttrs,
  rangeSwitchWrapperAttrs,
  customRangeButtonAttrs,
  customRangeDescriptionAttrs,
} = useUI<Config>(defaultConfig, mutatedProps);

/* Merging DatePickerRange's i18n translations into Calendar's i18n translations. */

/* TODO:
   Find way to do it more explicit.
   It is not really clear that i18n changes datepickerCalendarAttrs now.
*/
watchEffect(() => {
  const calendarConfig = datepickerCalendarAttrs.value.config as unknown as UCalendarConfig;

  if (!calendarConfig.i18n || props.config?.i18n) {
    calendarConfig.i18n = merge({}, calendarConfig.i18n, props.config.i18n);
  }
});
</script>

<template>
  <div v-bind="wrapperAttrs" ref="wrapper" :data-test="getDataTest()">
    <UInput
      v-if="isVariant.input"
      :id="elementId"
      ref="input"
      v-model="userFormatDate"
      :size="size"
      :label="label"
      :label-align="labelAlign"
      :disabled="disabled"
      :placeholder="placeholder"
      :description="description"
      :error="error"
      :left-icon="leftIcon"
      :right-icon="rightIcon || config.defaults.calendarIcon"
      no-autocomplete
      readonly
      v-bind="isShownMenu ? datepickerInputActiveAttrs : datepickerInputAttrs"
      :data-test="getDataTest('input')"
      @focus="activate"
      @keydown.esc="deactivate"
    >
      <template #description>
        <!--
          @slot Use this to add custom content instead of the description.
          @binding {string} description
        -->
        <slot name="description" :description="description" />
      </template>

      <template #error>
        <!--
          @slot Use this to add custom content instead of the error message.
          @binding {string | boolean} error
        -->
        <slot name="error" :error="error" />
      </template>

      <template #left="{ iconName }">
        <!--
          @slot Use it to add something before the date.
          @binding {string} icon-name
        -->
        <slot name="left" :icon-name="iconName" />
      </template>

      <template #right="{ iconName }">
        <!--
          @slot Use it to add something after the date.
          @binding {string} icon-name
        -->
        <slot name="right" :icon-name="iconName">
          <UIcon :name="iconName" color="neutral" v-bind="rightIconAttrs" @click="activate" />
        </slot>
      </template>
    </UInput>

    <div v-if="isVariant.button" v-bind="rangeButtonAttrs">
      <UButton
        ref="button-prev"
        square
        :size="size"
        :disabled="disabled"
        variant="soft"
        :icon="config.defaults.prevIcon"
        v-bind="rangeButtonShiftAttrs"
        :data-test="getDataTest('button-prev')"
        @click="onClickShiftRange(ShiftAction.Prev)"
      />

      <UButton
        :id="elementId"
        ref="button"
        square
        :size="size"
        :disabled="disabled"
        :label="userFormatDate"
        variant="soft"
        v-bind="rangeButtonSelectAttrs"
        :data-test="getDataTest('button')"
        @click="activate"
      />

      <UButton
        ref="button-next"
        square
        :size="size"
        :disabled="disabled"
        variant="soft"
        :icon="config.defaults.nextIcon"
        v-bind="rangeButtonShiftAttrs"
        :data-test="getDataTest('button-next')"
        @click="onClickShiftRange(ShiftAction.Next)"
      />
    </div>

    <Transition v-bind="config.menuTransition">
      <div
        v-if="isShownMenu"
        ref="menu"
        v-click-outside="[deactivate, clickOutsideOptions]"
        tabindex="-1"
        v-bind="menuAttrs"
        :data-test="getDataTest('menu')"
        @keydown.esc="deactivate"
      >
        <UDatePickerRangePeriodMenu
          v-model:local-value="localValue"
          v-model:active-date="activeDate"
          v-model:period-date-list="periodDateList"
          v-model:period="period"
          :config="config"
          :is-period="isPeriod"
          :allowed-periods="allowedPeriods"
          :is-period-switch-shown="isPeriodSwitchShown"
          :custom-range-button="customRangeButton"
          :locale="locale"
          :date-format="dateFormat"
          :min-date="minDate"
          :max-date="maxDate"
          :attrs="rangePeriodMenuAttrs as unknown as UDatePickerRangePeriodMenuAttrs"
          :get-data-test="
            (suffix?: string) => getDataTest(suffix ? `period-menu-${suffix}` : 'period-menu')
          "
          @toggle-menu="isShownMenu = !isShownMenu"
          @close-menu="isShownMenu = false"
          @click-prev="onClickShiftDatesList(ShiftAction.Prev)"
          @click-next="onClickShiftDatesList(ShiftAction.Next)"
        />

        <UDatePickerRangeInputs
          v-if="isPeriod.ownRange"
          v-bind="rangeInputWrapperAttrs"
          ref="range-inputs"
          v-model:local-value="localValue"
          v-model:input-range-from-error="inputRangeFromError"
          v-model:input-range-to-error="inputRangeToError"
          v-model:range-start="rangeStart"
          v-model:range-end="rangeEnd"
          :range-input-name="rangeInputName"
          :locale="locale"
          :max-date="maxDate"
          :min-date="minDate"
          :date-format="dateFormat"
          :config="config"
          :attrs="rangeInputsAttrs as unknown as UDatePickerRangeInputsAttrs"
          :get-data-test="
            (suffix?: string) => getDataTest(suffix ? `range-inputs-${suffix}` : 'range-inputs')
          "
        />

        <div
          v-if="inputRangeToError || inputRangeFromError"
          v-bind="rangeInputErrorAttrs"
          :data-test="getDataTest('error')"
        >
          {{ inputRangeToError || inputRangeFromError }}
        </div>

        <UCalendar
          v-if="isPeriod.ownRange"
          ref="calendar"
          v-model="calendarValue"
          :min-date="minDate"
          :max-date="maxDate"
          :date-format="dateFormat"
          :day-classes="dayClasses"
          v-bind="datepickerCalendarAttrs as KeyAttrsWithConfig<UCalendarConfig>"
          range
          :data-test="getDataTest('calendar')"
          @change-range="onInputCalendar"
        />
      </div>
    </Transition>
  </div>
</template>
