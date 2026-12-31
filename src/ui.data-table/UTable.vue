<script setup lang="ts" generic="TRow extends TableRow, TCol extends string = string">
import {
  shallowRef,
  ref,
  computed,
  watch,
  watchEffect,
  useSlots,
  nextTick,
  onMounted,
  onBeforeUpdate,
  onBeforeUnmount,
  useTemplateRef,
  h,
  inject,
} from "vue";
import { isEqual } from "lodash-es";

import { useUI } from "../composables/useUI";
import { useVirtualScroll } from "../composables/useVirtualScroll";
import { useComponentLocaleMessages } from "../composables/useComponentLocaleMassages";
import { getDefaults, cx, getMergedConfig } from "../utils/ui";
import { hasSlotContent } from "../utils/helper";

import { PX_IN_REM } from "../constants";
import { COMPONENT_NAME, TableEmptyStateSymbol } from "./constants";

import defaultConfig from "./config";
import { normalizeColumns, getFlatRows, getRowChildrenIds } from "./utilTable";
import { StickySide } from "./types";

import UEmpty from "../ui.container-empty/UEmpty.vue";
import UCheckbox from "../ui.form-checkbox/UCheckbox.vue";
import ULoaderProgress from "../ui.loader-progress/ULoaderProgress.vue";
import UDivider from "../ui.container-divider/UDivider.vue";
import USkeleton from "../ui.skeleton/USkeleton.vue";
import UTableRow from "./UTableRow.vue";

import type { ComputedRef, VNode } from "vue";
import type { Config as UDividerConfig } from "../ui.container-divider/types";
import type {
  Cell,
  Row,
  RowId,
  Props,
  UTableRowAttrs,
  Config,
  DateDivider,
  FlatRow,
  ColumnObject,
  SearchMatch,
  TableRow,
  UTableRowProps,
  UTableSlots,
  SelectedSlotRow,
} from "./types";

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<Props<TRow, TCol>>(), {
  ...getDefaults<Props<TRow, TCol>, Config>(defaultConfig, COMPONENT_NAME),
  columns: () => [],
  rows: () => [],
  dateDivider: () => [],
  selectedRows: () => [],
  expandedRows: () => [],
  skeletonWidths: () => defaultConfig.defaults.skeletonWidths,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
const emit = defineEmits<{
  /**
   * Triggers when the row is clicked.
   * @property {object} row
   */
  clickRow: [row: any];

  /**
   * Triggers when the row is double-clicked.
   * @property {object} row
   */
  doubleClickRow: [row: any];

  /**
   * Triggers when the cell is clicked.
   * @property {object} cell
   */
  clickCell: [cell: any, row: any, key: any];

  /**
   * Triggers when row expanded.
   * @property {object} row
   */
  "row-expand": [row: any];

  /**
   * Triggers when row collapsed.
   * @property {object} row
   */
  "row-collapse": [row: any];

  /**
   * Triggers when table row selected.
   * @property {array} row
   */
  "update:selectedRows": [rows: SelectedSlotRow<TRow>[]];

  /**
   * Triggers when nested row expanded.
   * @property {array} rowId
   */
  "update:expandedRows": [rowId: any];

  /**
   * Triggers when search matches are found.
   * @property {number} totalMatches
   */
  search: [totalMatches: any];
}>();
/* eslint-enable @typescript-eslint/no-explicit-any */

defineSlots<UTableSlots<TRow, TCol>>();

const slots = useSlots();

const selectAll = ref(false);
const canSelectAll = ref(true);
const tableWidth = ref(0);
const tableHeight = ref(0);
const pagePositionY = ref(0);

const wrapperRef = useTemplateRef<HTMLDivElement>("wrapper");
const headerRowRef = useTemplateRef<HTMLTableRowElement>("header-row");
const footerRowRef = useTemplateRef<HTMLTableRowElement>("footer-row");
const tableWrapperRef = useTemplateRef<HTMLDivElement>("table-wrapper");
const stickyFooterRowRef = useTemplateRef<HTMLTableRowElement>("sticky-footer-row");
const stickyHeaderRowRef = useTemplateRef<HTMLDivElement>("sticky-header-row");
const stickyActionHeaderRowRef = useTemplateRef<HTMLDivElement>("sticky-action-header-row");
const actionHeaderRowRef = useTemplateRef<HTMLDivElement>("action-header-row");

const emptyStateComponent = inject(TableEmptyStateSymbol, null);

const { localeMessages } = useComponentLocaleMessages<typeof defaultConfig.i18n>(
  COMPONENT_NAME,
  defaultConfig.i18n,
  props?.config?.i18n,
);

const localSelectedRows = shallowRef<Row[]>([]);
const localExpandedRows = shallowRef<RowId[]>([]);

const expandedRowsSet = computed(() => new Set(localExpandedRows.value));

const sortedRows: ComputedRef<FlatRow[]> = computed(() => {
  const headerKeys = props.columns.map((column) =>
    typeof column === "object" ? column.key : column,
  );

  const keyOrder = new Map<string, number>(headerKeys.map((key, i) => [key, i]));

  return flatTableRows.value.map((row) => {
    const entries = Object.entries(row);

    entries.sort((a, b) => {
      const aIdx = keyOrder.get(a[0]) ?? Infinity;
      const bIdx = keyOrder.get(b[0]) ?? Infinity;

      return aIdx - bIdx;
    });

    return Object.fromEntries(entries) as FlatRow;
  });
});

const isFooterSticky = computed(() => {
  return (
    Number(window?.innerHeight) < tableHeight.value &&
    props.stickyFooter &&
    !isShownFooterPosition.value
  );
});

const normalizedColumns = computed(() => normalizeColumns(props.columns));

/* Slot keys are narrowed to `TCol` for callers; internal dispatch is driven by runtime strings. */
function headerSlotName(key: string) {
  return `header-${key}` as `header-${TCol}`;
}

const visibleColumns = computed(() => {
  return normalizedColumns.value.filter((column) => column.isShown !== false);
});

const columnPositions = shallowRef<Map<string, number>>(new Map());

const colsCount = computed(() => {
  return visibleColumns.value.length + Number(props.selectable);
});

const isShownActionsHeader = computed(() => {
  const hasSelectedRows = Boolean(localSelectedRows.value.length);
  const hasHeaderActions = hasSlotContent(slots["header-actions"], {
    "selected-rows": localSelectedRows.value,
  });

  return hasSelectedRows && hasHeaderActions;
});

const headerOffsetTop = ref(0);

const isHeaderSticky = computed(() => {
  return headerOffsetTop.value <= pagePositionY.value && props.stickyHeader;
});

const isShownFooterPosition = computed(() => {
  const pageBottom = pagePositionY.value + Number(window?.innerHeight);
  const positionForFixFooter =
    Number(footerRowRef.value?.getBoundingClientRect()?.bottom) + Number(window?.scrollY);

  return pageBottom >= positionForFixFooter;
});

const isCheckedMoreOneTableItems = computed(() => {
  return Boolean(localSelectedRows.value.length);
});

/* Select-all includes nested children; `SelectedSlotRow` types them from `TRow`'s children. */
const selectedRowsSlotValue = computed(() => localSelectedRows.value as SelectedSlotRow<TRow>[]);

const tableRowWidthStyle = computed(() => ({
  width: `${tableWidth.value / PX_IN_REM}rem`,
}));

const flatTableRows = computed(() => getFlatRows(props.rows as Row[]));

const visibleFlatRows = computed(() => {
  const expanded = expandedRowsSet.value;

  return flatTableRows.value.filter((row) => !row.parentRowId || expanded.has(row.parentRowId));
});

const showSkeletonLoading = computed(() => {
  return props.skeletonLoading && !sortedRows.value.length;
});

const progressLoading = computed(() => {
  return showSkeletonLoading.value ? false : props.loading;
});

const skeletonRowIndexes = computed(() => {
  return Array.from({ length: props.skeletonRows }, (_, index) => index);
});

const virtualScroll = useVirtualScroll({
  containerRef: tableWrapperRef,
  totalCount: computed(() => (props.virtualScroll ? visibleFlatRows.value.length : 0)),
  rowHeight: props.rowHeight,
  bufferSize: props.bufferSize,
});

const renderedRows = computed(() => {
  if (props.virtualScroll) {
    // For virtual scroll, we still need to slice based on visible rows
    // but we need to map back to the actual rows from flatTableRows
    const visibleSlice = visibleFlatRows.value.slice(
      virtualScroll.startIndex.value,
      virtualScroll.endIndex.value,
    );
    const visibleIds = new Set(visibleSlice.map((row) => row.id));

    return flatTableRows.value.filter((row) => visibleIds.has(row.id));
  }

  return flatTableRows.value;
});

function isRowVisible(row: FlatRow): boolean {
  return !row.parentRowId || expandedRowsSet.value.has(row.parentRowId);
}

function getSkeletonWidthClass(columnIndex: number, rowIndex: number): string {
  return props.skeletonWidths[(columnIndex + rowIndex) % props.skeletonWidths.length];
}

const searchMatches = computed<SearchMatch[]>(() => {
  const query = props.search?.toLowerCase();

  if (!query) return [];

  const matches: SearchMatch[] = [];
  const columns = visibleColumns.value;
  const rows = visibleFlatRows.value;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    for (let j = 0; j < columns.length; j++) {
      const key = columns[j].key;
      const cellValue = row[key];
      const text = getCellTextValue(cellValue);

      if (!text) continue;

      const lowerText = text.toLowerCase();
      const indices: number[] = [];
      let pos = 0;

      while ((pos = lowerText.indexOf(query, pos)) !== -1) {
        indices.push(pos);
        pos += query.length;
      }

      if (indices.length) {
        matches.push({ rowId: row.id, columnKey: key, indices });
      }
    }
  }

  return matches;
});

const searchMatchColumnSets = computed(() => {
  const map = new Map<RowId, Set<string>>();

  for (const match of searchMatches.value) {
    let set = map.get(match.rowId);

    if (!set) {
      set = new Set();
      map.set(match.rowId, set);
    }

    set.add(match.columnKey);
  }

  return map;
});

const activeMatch = computed(() => {
  const idx = props.searchMatch;

  if (idx === undefined || idx < 0 || !searchMatches.value.length) return null;

  let globalIndex = 0;

  for (const match of searchMatches.value) {
    if (globalIndex + match.indices.length > idx) {
      return {
        rowId: match.rowId,
        columnKey: match.columnKey,
        charIndex: match.indices[idx - globalIndex],
      };
    }

    globalIndex += match.indices.length;
  }

  return null;
});

const totalSearchMatches = computed(() => {
  let count = 0;

  for (const match of searchMatches.value) {
    count += match.indices.length;
  }

  return count;
});

const selectedRowIds = computed(() => {
  return new Set(localSelectedRows.value.map((row) => row.id));
});

const isSelectedAllRows = computed(() => {
  return localSelectedRows.value.length === flatTableRows.value.length;
});

// Conditional watchers - only create listeners when their associated features are enabled
// Using watchEffect to dynamically create/destroy watchers based on feature state

// Search-related watchers
// Note: totalSearchMatches watcher always runs to emit events (even when search is cleared)
watch(totalSearchMatches, (count) => emit("search", count), { flush: "post" });

// activeMatch watcher - only created when search is active
let stopActiveMatchWatch: (() => void) | null = null;

watchEffect(() => {
  if (props.search) {
    // Create watcher if it doesn't exist
    if (!stopActiveMatchWatch) {
      stopActiveMatchWatch = watch(
        activeMatch,
        (match) => {
          if (!match) return;

          if (props.virtualScroll) {
            const rowIndex = visibleFlatRows.value.findIndex((row) => row.id === match.rowId);

            if (rowIndex === -1) return;

            virtualScroll.scrollToIndex(rowIndex);
          } else {
            scrollToRow(match.rowId);
          }
        },
        { flush: "post" },
      );
    }
  } else {
    // Cleanup watcher if it exists
    if (stopActiveMatchWatch) {
      stopActiveMatchWatch();
      stopActiveMatchWatch = null;
    }
  }
});

// Selection-related watchers (only created when selectable is enabled)
let stopLocalSelectedRowsWatch: (() => void) | null = null;
let stopSelectedRowsWatch: (() => void) | null = null;
let stopSelectAllWatch: (() => void) | null = null;

watchEffect(() => {
  if (props.selectable) {
    // Create watchers if they don't exist
    if (!stopLocalSelectedRowsWatch) {
      stopLocalSelectedRowsWatch = watch(localSelectedRows, onChangeLocalSelectedRows);
    }

    if (!stopSelectedRowsWatch) {
      stopSelectedRowsWatch = watch(() => props.selectedRows, onChangeSelectedRows, {
        immediate: true,
      });
    }

    if (!stopSelectAllWatch) {
      stopSelectAllWatch = watch(selectAll, onChangeSelectAll);
    }
  } else {
    // Cleanup watchers if they exist
    if (stopLocalSelectedRowsWatch) {
      stopLocalSelectedRowsWatch();
      stopLocalSelectedRowsWatch = null;
    }

    if (stopSelectedRowsWatch) {
      stopSelectedRowsWatch();
      stopSelectedRowsWatch = null;
    }

    if (stopSelectAllWatch) {
      stopSelectAllWatch();
      stopSelectAllWatch = null;
    }
  }
});

// Expansion watcher (always register as it's a core feature)
watch(() => props.expandedRows, onChangeExpandedRows, { immediate: true });

// Sticky header watcher (only created when stickyHeader is enabled)
let stopHeaderStickyWatch: (() => void) | null = null;

watchEffect(() => {
  if (props.stickyHeader) {
    // Create watcher if it doesn't exist
    if (!stopHeaderStickyWatch) {
      stopHeaderStickyWatch = watch(isHeaderSticky, setHeaderCellWidth);
    }
  } else {
    // Cleanup watcher if it exists
    if (stopHeaderStickyWatch) {
      stopHeaderStickyWatch();
      stopHeaderStickyWatch = null;
    }
  }
});

// Sticky footer watcher (only created when stickyFooter is enabled)
let stopFooterStickyWatch: (() => void) | null = null;

watchEffect(() => {
  if (props.stickyFooter) {
    // Create watcher if it doesn't exist
    if (!stopFooterStickyWatch) {
      stopFooterStickyWatch = watch(isFooterSticky, (newValue) =>
        newValue ? nextTick(setFooterCellWidth) : setFooterCellWidth(null),
      );
    }
  } else {
    // Cleanup watcher if it exists
    if (stopFooterStickyWatch) {
      stopFooterStickyWatch();
      stopFooterStickyWatch = null;
    }
  }
});

let resizeObserver: ResizeObserver | null = null;
let scrollRafId: number | null = null;
let resizeDebounceId: ReturnType<typeof setTimeout> | null = null;

function scheduleWindowResize(tableRectWidth: number, tableRectHeight: number) {
  if (resizeDebounceId) clearTimeout(resizeDebounceId);

  resizeDebounceId = setTimeout(() => {
    resizeDebounceId = null;
    onWindowResize();

    tableHeight.value = tableRectHeight;
    tableWidth.value = tableRectWidth;
  }, 300);
}

onMounted(async () => {
  document.addEventListener("keyup", onKeyupEsc);
  document.addEventListener("scroll", onScroll, { passive: true });

  await nextTick();
  updateHeaderOffsetTop();
  calculateStickyColumnPositions();

  if (tableWrapperRef.value) {
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];

      if (!entry) return;

      scheduleWindowResize(entry.contentRect.width, entry.contentRect.height);
    });

    resizeObserver.observe(tableWrapperRef.value);
  }
});

onBeforeUnmount(() => {
  document.removeEventListener("keyup", onKeyupEsc);
  document.removeEventListener("scroll", onScroll);
  resizeObserver?.disconnect();

  if (scrollRafId !== null) {
    cancelAnimationFrame(scrollRafId);
  }

  if (resizeDebounceId !== null) {
    clearTimeout(resizeDebounceId);
  }
});

function onChangeSelectedRows() {
  if (!isEqual(props.selectedRows, localSelectedRows.value)) {
    localSelectedRows.value = props.selectedRows as Row[];
  }
}

function onChangeExpandedRows() {
  if (!isEqual(props.expandedRows, localExpandedRows.value)) {
    localExpandedRows.value = props.expandedRows;
  }
}

function onWindowResize() {
  updateHeaderOffsetTop();
  setHeaderCellWidth();
  setFooterCellWidth();
  calculateStickyColumnPositions();
}

function updateHeaderOffsetTop() {
  if (headerRowRef.value) {
    headerOffsetTop.value = headerRowRef.value.getBoundingClientRect().top + window.scrollY;
  }
}

function calculateStickyColumnPositions() {
  if (!headerRowRef.value) return;

  const headerCells = [...headerRowRef.value.children] as HTMLElement[];
  const positions = new Map<string, number>();
  let leftOffset = 0;

  if (props.selectable) {
    leftOffset = headerCells[0]?.offsetWidth || 0;
  }

  visibleColumns.value.forEach((column, index) => {
    const cellIndex = props.selectable ? index + 1 : index;
    const cell = headerCells[cellIndex];

    if (!cell) return;

    if (column.sticky === StickySide.Left) {
      positions.set(column.key, leftOffset);
      leftOffset += cell.offsetWidth;
    }
  });

  let rightOffset = 0;

  for (let i = visibleColumns.value.length - 1; i >= 0; i--) {
    const column = visibleColumns.value[i];
    const cellIndex = props.selectable ? i + 1 : i;
    const cell = headerCells[cellIndex];

    if (!cell) continue;

    if (column.sticky === StickySide.Right) {
      positions.set(column.key, rightOffset);
      rightOffset += cell.offsetWidth;
    }
  }

  let hasChanged = positions.size !== columnPositions.value.size;

  if (!hasChanged) {
    for (const [key, value] of positions) {
      if (columnPositions.value.get(key) !== value) {
        hasChanged = true;
        break;
      }
    }
  }

  if (hasChanged) {
    columnPositions.value = positions;
  }
}

function getStickyColumnStyle(column: ColumnObject) {
  const position = columnPositions.value.get(column.key);

  if (position === undefined) return {};

  if (column.sticky === StickySide.Left) {
    return { left: `${position / PX_IN_REM}rem` };
  }

  if (column.sticky === StickySide.Right) {
    return { right: `${position / PX_IN_REM}rem` };
  }

  return {};
}

function getStickyColumnClass(column: ColumnObject) {
  if (column.sticky === StickySide.Left) {
    return headerCellStickyLeftAttrs.value.class as string;
  }

  if (column.sticky === StickySide.Right) {
    return headerCellStickyRightAttrs.value.class as string;
  }

  return "";
}

function getHeaderCheckboxCellClass() {
  return cx([
    headerCellCheckboxAttrs.value.class as string,
    visibleColumns.value[0]?.sticky === StickySide.Left
      ? (headerCellStickyLeftAttrs.value.class as string)
      : "",
  ]);
}

function getHeaderCellClass(column: ColumnObject) {
  return cx([
    headerCellBaseAttrs.value.class as string,
    column.thClass,
    getStickyColumnClass(column),
  ]);
}

function getDateDividerData(rowDate: string | Date | undefined) {
  if (!rowDate) {
    return {
      date: "",
      label: "",
      config: {},
    };
  }

  let dividerItem = {} as DateDivider;

  if (Array.isArray(props.dateDivider)) {
    const dividerItemData = props.dateDivider.find((dateItem) => dateItem.date === rowDate);

    if (dividerItemData) {
      dividerItem = dividerItemData;
    }
  }

  return {
    date: dividerItem?.date || "",
    label: dividerItem?.label || String(rowDate),
    config: dividerItem?.config,
  };
}

function setFooterCellWidth(zero?: null) {
  const ZERO_WIDTH = 0;

  if (!props.stickyFooter || !footerRowRef.value || !stickyFooterRowRef.value) {
    return;
  }

  const mainFooterItems = [...footerRowRef.value.children] as HTMLElement[];
  const stickyFooterItems = [...stickyFooterRowRef.value.children] as HTMLElement[];

  stickyFooterItems.forEach((item, index) => {
    item.style.width =
      zero === null ? `${ZERO_WIDTH}rem` : `${mainFooterItems[index].offsetWidth / PX_IN_REM}rem`;
  });
}

function setHeaderCellWidth() {
  if (
    !headerRowRef.value ||
    !stickyHeaderRowRef.value ||
    !stickyActionHeaderRowRef.value ||
    !actionHeaderRowRef.value
  ) {
    return;
  }

  const mainHeaderItems = [...headerRowRef.value.children] as HTMLElement[];
  const stickyHeaderItems = [
    ...stickyHeaderRowRef.value.children,
    ...stickyActionHeaderRowRef.value.children,
    ...actionHeaderRowRef.value.children,
  ] as HTMLElement[];

  stickyHeaderItems.forEach((item, index) => {
    item.style.width = `${mainHeaderItems[index]?.offsetWidth / PX_IN_REM}rem`;
  });
}

function onScroll() {
  if (scrollRafId !== null) return;

  scrollRafId = requestAnimationFrame(() => {
    pagePositionY.value = Number(window?.scrollY);
    scrollRafId = null;
  });
}

function onKeyupEsc(event: KeyboardEvent) {
  if (event.code === "Escape" && props.selectable) {
    localSelectedRows.value = [];
  }
}

function isShownDateDivider(rowIndex: number) {
  const prevIndex = rowIndex ? rowIndex - 1 : rowIndex;
  const prevItem = props.rows[prevIndex];
  const currentItem = props.rows[rowIndex];

  if (rowIndex === 0) {
    return false;
  }

  const isPrevSameDate = prevItem?.rowDate === currentItem?.rowDate;

  return Boolean(!isPrevSameDate && props.dateDivider);
}

function onClickRow(row: Row) {
  emit("clickRow", row);
}

function onDoubleClickRow(row: Row) {
  emit("doubleClickRow", row);
}

function onClickCell(cell: Cell, row: Row, key: string | number) {
  emit("clickCell", cell, row, key);
}

function onBodyClick(event: MouseEvent) {
  const target = event.target as HTMLElement;

  const row = target.closest("tr");

  if (!row) return;

  const rowId = row.getAttribute("data-row-id");

  if (!rowId) return;

  const rowData = flatTableRows.value.find((r) => String(r.id) === rowId);

  if (!rowData) return;

  // Handle checkbox toggle via event delegation.
  // When unchecking, UCheckbox.onIconClick() calls input.click() which dispatches
  // a second (programmatic) click event with target=INPUT and isTrusted=false.
  // Without this guard, onToggleRowCheckbox fires twice (deselect then reselect).
  const checkboxCell = target.closest("td[data-checkbox-id]");

  if (checkboxCell) {
    if (target.tagName === "INPUT" && !event.isTrusted) return;

    onToggleRowCheckbox(rowData);

    return;
  }

  // Handle expand icon toggle via event delegation
  const expandIconElement = target.closest("[data-expand-icon]");

  if (expandIconElement) {
    onToggleExpand(rowData);

    return;
  }

  // Handle row click via event delegation
  onClickRow(rowData);

  // Handle cell click via event delegation
  const cell = target.closest("td");

  if (cell) {
    const cellKey = cell.getAttribute("data-cell-key");

    if (cellKey) {
      const cellValue = rowData[cellKey];

      onClickCell(cellValue, rowData, cellKey);
    }
  }
}

function onBodyDoubleClick(event: MouseEvent) {
  const target = event.target as HTMLElement;

  const row = target.closest("tr");

  if (!row) return;

  const rowId = row.getAttribute("data-row-id");

  if (!rowId) return;

  const rowData = flatTableRows.value.find((r) => String(r.id) === rowId);

  if (!rowData) return;

  const selection = window.getSelection();

  if (selection) {
    selection.removeAllRanges();
  }

  onDoubleClickRow(rowData);
}

// Cells are always clipped (`truncate`), so show the full value in a native tooltip when it is.
const OVERFLOW_THRESHOLD_PX = 1;

function isElementOverflown(element: HTMLElement) {
  return (
    element.scrollWidth - element.clientWidth > OVERFLOW_THRESHOLD_PX ||
    element.scrollHeight - element.clientHeight > OVERFLOW_THRESHOLD_PX
  );
}

/** Content may be clipped by the cell itself or by any wrapper inside it (slot content included). */
function isCellContentTruncated(cell: HTMLElement) {
  return [cell, ...cell.querySelectorAll<HTMLElement>("*")].some(isElementOverflown);
}

function onBodyPointerOver(event: PointerEvent) {
  const target = event.target as HTMLElement;
  const cell = target.closest("td");
  const previousCell = (event.relatedTarget as HTMLElement | null)?.closest("td");

  // Moving between elements of the same cell needs no re-measure.
  if (!cell || cell === previousCell) return;

  if (isCellContentTruncated(cell)) {
    cell.setAttribute("title", cell.textContent?.trim() || "");
  } else {
    cell.removeAttribute("title");
  }
}

// Detect double-tap on touch devices and dispatch a native `dblclick`,
// which bubbles to the tbody and triggers onBodyDoubleClick.
const DOUBLE_TAP_DELAY = 300;
const DOUBLE_TAP_MAX_MOVE = 24;

let lastTapTime = 0;
let lastTapRow: Element | null = null;
let lastTapX = 0;
let lastTapY = 0;

function onBodyTouchEnd(event: TouchEvent) {
  if (event.changedTouches.length !== 1) return;

  const [touch] = event.changedTouches;
  const target = touch.target as HTMLElement | null;
  const row = target?.closest("tr[data-row-id]") ?? null;

  if (!row) {
    lastTapRow = null;

    return;
  }

  const now = event.timeStamp;
  const isSameRow = row === lastTapRow;
  const isQuick = now - lastTapTime < DOUBLE_TAP_DELAY;
  const isNear =
    Math.abs(touch.clientX - lastTapX) < DOUBLE_TAP_MAX_MOVE &&
    Math.abs(touch.clientY - lastTapY) < DOUBLE_TAP_MAX_MOVE;

  if (isSameRow && isQuick && isNear) {
    lastTapTime = 0;
    lastTapRow = null;
    row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));

    return;
  }

  lastTapTime = now;
  lastTapRow = row;
  lastTapX = touch.clientX;
  lastTapY = touch.clientY;
}

function onChangeSelectAll(selectAll: boolean) {
  if (selectAll && canSelectAll.value) {
    localSelectedRows.value = [...flatTableRows.value];
  } else if (!selectAll) {
    localSelectedRows.value = [];
  }

  canSelectAll.value = true;
}

function onChangeLocalSelectedRows(selectedRows: Row[]) {
  if (selectedRows.length) {
    canSelectAll.value = false;

    isCheckedMoreOneTableItems.value && setFooterCellWidth();
  } else {
    nextTick(setHeaderCellWidth);
  }

  // Set flag to prevent selectAll watcher from triggering
  selectAll.value = !!selectedRows.length;

  emit("update:selectedRows", selectedRowsSlotValue.value);
}

function clearSelectedItems() {
  localSelectedRows.value = [];
}

function onToggleExpand(row: Row) {
  const expanded = localExpandedRows.value;

  if (expandedRowsSet.value.has(row.id)) {
    const idsToRemove = new Set([row.id, ...getRowChildrenIds(row)]);

    localExpandedRows.value = expanded.filter((id) => !idsToRemove.has(id));
    emit("row-collapse", row);
  } else {
    localExpandedRows.value = [...expanded, row.id];
    emit("row-expand", row);
  }

  emit("update:expandedRows", localExpandedRows.value);
}

function isRowSelectedWithin(rowIndex: number) {
  const prevRow = sortedRows.value[rowIndex - 1];
  const targetRow = sortedRows.value[rowIndex];

  const isPrevRowChecked = prevRow && isRowSelected(prevRow);
  const isTargetRowChecked = targetRow && isRowSelected(targetRow);

  if (prevRow) {
    return isPrevRowChecked && isTargetRowChecked;
  }

  return isTargetRowChecked;
}

function onToggleRowCheckbox(row: Row) {
  const targetIndex = localSelectedRows.value.findIndex((selectedRow) => selectedRow.id === row.id);

  localSelectedRows.value = ~targetIndex
    ? localSelectedRows.value.filter((_, i) => i !== targetIndex)
    : [...localSelectedRows.value, row];
}

function getDateDividerConfig(row: Row, isSelected: boolean) {
  const defaultConfig = isSelected
    ? bodySelectedDateDividerAttrs.value.config
    : bodyDateDividerAttrs.value.config;

  return getMergedConfig({
    defaultConfig,
    globalConfig: getDateDividerData(row.rowDate).config,
  }) as UDividerConfig;
}

function isRowSelected(row: Row | undefined) {
  if (!row) return false;

  return selectedRowIds.value.has(row.id);
}

function getCellTextValue(cellValue: unknown): string {
  if (cellValue == null) return "";

  if (typeof cellValue === "object" && "value" in (cellValue as Record<string, unknown>)) {
    const val = (cellValue as Record<string, unknown>).value;

    return val != null ? String(val) : "";
  }

  return String(cellValue);
}

function getRowSearchMatchColumns(row: FlatRow): Set<string> | undefined {
  return searchMatchColumnSets.value.get(row.id);
}

function getRowActiveSearchMatchColumn(row: FlatRow): string | undefined {
  if (!activeMatch.value || activeMatch.value.rowId !== row.id) {
    return;
  }

  return activeMatch.value.columnKey;
}

function scrollToRow(rowId: RowId) {
  if (!tableWrapperRef.value) return;

  const targetRow = tableWrapperRef.value.querySelector<HTMLTableRowElement>(
    `tr[data-row-id="${rowId}"]`,
  );

  if (!targetRow) return;

  const containerRect = tableWrapperRef.value.getBoundingClientRect();
  const rowRect = targetRow.getBoundingClientRect();

  if (rowRect.top < containerRect.top || rowRect.bottom > containerRect.bottom) {
    targetRow.scrollIntoView({ block: "center" });
  }
}

defineExpose({
  /**
   * Allows to clear selected rows.
   * @property {Function}
   */
  clearSelectedItems,

  /**
   * A reference to the component's wrapper element for direct DOM manipulation.
   * @property {HTMLDivElement}
   */
  wrapperRef,
});

/* Cached slot-content checks to avoid re-creating VNodes on every render. */
const hasBeforeHeaderSlot = computed(() => {
  return hasSlotContent(slots["before-header"]);
});

const hasBeforeFirstRowSlot = computed(() => {
  return hasSlotContent(slots["before-first-row"]);
});

const hasAfterLastRowSlot = computed(() => {
  return hasSlotContent(slots["after-last-row"]);
});

const hasFooterSlot = computed(() => {
  return hasSlotContent(slots["footer"]);
});

/**
 * Get element / nested component attributes for each config token ✨
 * Applies: `class`, `config`, redefined default `props` and dev `vl-...` attributes.
 */
const mutatedProps = computed(() => ({
  /* component state, not a props */
  actionsHeader: isShownActionsHeader.value,
  stickedHeader: isHeaderSticky.value,
  stickedFooter: isFooterSticky.value,
}));

const {
  getDataTest,
  config,
  wrapperAttrs,
  stickyHeaderCellAttrs,
  stickyHeaderAttrs,
  tableWrapperAttrs,
  headerRowAttrs,
  beforeHeaderRowAttrs,
  beforeHeaderCellAttrs,
  afterBodyRowAttrs,
  beforeBodyRowAttrs,
  beforeBodyRowCheckedAttrs,
  beforeBodyRowCellAttrs,
  footerAttrs,
  bodyRowDateDividerAttrs,
  bodyRowCheckedDateDividerAttrs,
  bodyDateDividerAttrs,
  bodySelectedDateDividerAttrs,
  bodyCellDateDividerAttrs,
  headerCellBaseAttrs,
  headerCellCheckboxAttrs,
  headerActionsCheckboxAttrs,
  stickyHeaderCheckboxAttrs,
  headerCheckboxAttrs,
  headerCounterAttrs,
  bodyEmptyStateAttrs,
  bodyEmptyStateCellAttrs,
  headerActionsCounterAttrs,
  stickyHeaderCounterAttrs,
  stickyHeaderLoaderAttrs,
  tableAttrs,
  headerLoaderAttrs,
  bodyAttrs,
  footerRowAttrs,
  stickyFooterRowAttrs,
  headerAttrs,
  bodyCellContentAttrs,
  bodyCellCheckboxAttrs,
  bodyCheckboxAttrs,
  bodyCellNestedAttrs,
  bodyCellNestedExpandIconAttrs,
  bodyCellNestedCollapseIconAttrs,
  bodyCellBaseAttrs,
  bodyCellNestedIconWrapperAttrs,
  bodyRowCheckedAttrs,
  bodyRowAttrs,
  headerCellStickyLeftAttrs,
  headerCellStickyRightAttrs,
  bodyCellStickyLeftAttrs,
  bodyCellStickyRightAttrs,
  bodyCellSearchMatchAttrs,
  bodyCellSearchMatchTextAttrs,
  bodyCellSearchMatchActiveAttrs,
  bodyCellSearchMatchTextActiveAttrs,
  skeletonCellAttrs,
  skeletonCheckboxAttrs,
} = useUI<Config>(defaultConfig, mutatedProps);

/* Plain object — inner refs are already reactive and identity-stable (see useUI). */
const tableRowAttrs = {
  bodyCellContentAttrs,
  bodyCellCheckboxAttrs,
  bodyCheckboxAttrs,
  bodyCellNestedAttrs,
  bodyCellNestedExpandIconAttrs,
  bodyCellNestedCollapseIconAttrs,
  bodyCellBaseAttrs,
  bodyCellNestedIconWrapperAttrs,
  bodyRowCheckedAttrs,
  bodyRowAttrs,
  bodyCellStickyLeftAttrs,
  bodyCellStickyRightAttrs,
  bodyCellSearchMatchAttrs,
  bodyCellSearchMatchTextAttrs,
  bodyCellSearchMatchActiveAttrs,
  bodyCellSearchMatchTextActiveAttrs,
} as unknown as UTableRowAttrs;

function renderDateDividerRow(row: FlatRow, rowIndex: number): VNode | null {
  if (!isShownDateDivider(rowIndex) || !row.rowDate) return null;

  const isSelected = isRowSelectedWithin(rowIndex);

  const propsDateDivider = isSelected
    ? bodyRowCheckedDateDividerAttrs.value
    : bodyRowDateDividerAttrs.value;

  const dividerNode = h(UDivider, {
    label: getDateDividerData(row.rowDate).label,
    ...(isSelected ? bodySelectedDateDividerAttrs.value : bodyDateDividerAttrs.value),
    config: getDateDividerConfig(row, isSelected),
  });

  return h("tr", { ...propsDateDivider, key: `date-divider-${row.id}` }, [
    h(
      "td",
      {
        ...bodyCellDateDividerAttrs.value,
        colspan: colsCount.value,
      },
      [dividerNode],
    ),
  ]);
}

/**
 * Per-row VNode memo cache. Toggling one checkbox invalidates the `selectedRowIds`
 * computed, which re-runs the body render function. Without memoization every row's
 * VNode would be rebuilt and diffed on each toggle (200+ rows → visible lag). We cache
 * each row's VNode keyed by row id and only rebuild it when an input that actually
 * affects that row changes — so an unrelated row keeps the same VNode reference and
 * Vue skips it entirely during patch.
 */
const rowVNodeCache = new Map<RowId, { signature: string; row: FlatRow; vnode: VNode }>();

function getRowSignature(row: FlatRow, rowIndex: number): string {
  return [
    rowIndex,
    Number(isRowSelected(row)),
    Number(expandedRowsSet.value.has(row.id)),
    Number(isRowVisible(row)),
    props.selectable ? 1 : 0,
    props.search || "",
    getRowActiveSearchMatchColumn(row) || "",
    [...(getRowSearchMatchColumns(row) || [])].join(","),
  ].join("|");
}

function renderTableRow(row: FlatRow, rowIndex: number): VNode {
  const signature = getRowSignature(row, rowIndex);
  const cached = rowVNodeCache.get(row.id);

  // `row` identity guards against stale data: `flatTableRows` yields fresh row
  // objects whenever `props.rows` changes, so a new reference means new cell data.
  if (cached && cached.row === row && cached.signature === signature) {
    return cached.vnode;
  }

  const vnode = h(
    UTableRow,
    {
      key: row.id,
      selectable: props.selectable,
      rowIndex,
      row,
      columns: normalizedColumns.value,
      config: config.value,
      attrs: tableRowAttrs as unknown as UTableRowAttrs,
      colsCount: colsCount.value,
      nestedLevel: Number(row.nestedLevel || 0),
      emptyCellLabel: props.emptyCellLabel,
      "data-test": getDataTest("row"),
      "data-row-id": row.id,
      isExpanded: expandedRowsSet.value.has(row.id),
      isChecked: isRowSelected(row),
      isVisible: isRowVisible(row),
      columnPositions: columnPositions.value,
      search: props.search,
      searchMatchColumns: getRowSearchMatchColumns(row),
      activeSearchMatchColumn: getRowActiveSearchMatchColumn(row),
      textEllipsis: props.textEllipsis,
    } as unknown as UTableRowProps,
    slots,
  );

  rowVNodeCache.set(row.id, { signature, row, vnode });

  return vnode;
}

/* Column layout / config changes affect every row — invalidate the whole cache. */
watch(
  [
    normalizedColumns,
    config,
    columnPositions,
    () => props.textEllipsis,
    () => props.emptyCellLabel,
  ],
  () => rowVNodeCache.clear(),
);

/* Drop cache entries for rows that no longer exist (filters, pagination reset). */
watch(flatTableRows, (rows) => {
  const liveIds = new Set(rows.map((row) => row.id));

  for (const id of rowVNodeCache.keys()) {
    if (!liveIds.has(id)) rowVNodeCache.delete(id);
  }
});

/* Dynamic slots (e.g. `v-if` on a slot template) swap slot functions without changing row data. */
const slotsVersion = ref(0);
let renderedSlots = { ...slots };

onBeforeUpdate(() => {
  const slotNames = Object.keys(slots);
  const isSlotsChanged =
    slotNames.length !== Object.keys(renderedSlots).length ||
    slotNames.some((name) => renderedSlots[name] !== slots[name]);

  if (!isSlotsChanged) return;

  renderedSlots = { ...slots };
  rowVNodeCache.clear();
  slotsVersion.value++;
});

function renderRowTemplate(row: FlatRow, rowIndex: number): VNode[] {
  return [renderDateDividerRow(row, rowIndex), renderTableRow(row, rowIndex)].filter(
    Boolean,
  ) as VNode[];
}

/**
 * Stable functional component for the body rows. Defined once so its type
 * identity never changes across parent re-renders — a previous inline `:is`
 * arrow created a new type on every render, forcing Vue to unmount and rebuild
 * the entire tbody (e.g. on a sticky-header toggle). Reading `renderedRows`
 * through the closure keeps it reactive while row keys drive reconciliation.
 */
const BodyRows = () => {
  /* Subscribe to slot changes, the parent re-render alone does not reach this component. */
  void slotsVersion.value;

  return renderedRows.value.map((row, rowIndex) => renderRowTemplate(row, rowIndex)).flat();
};
</script>

<template>
  <div ref="wrapper" v-bind="wrapperAttrs" :data-test="getDataTest()">
    <div
      v-show="isHeaderSticky && !isShownActionsHeader"
      ref="sticky-header-row"
      :style="tableRowWidthStyle"
      v-bind="stickyHeaderAttrs"
    >
      <div v-bind="stickyHeaderCellAttrs">
        <UCheckbox
          v-if="selectable"
          v-model="selectAll"
          size="md"
          :partial="!isSelectedAllRows"
          v-bind="stickyHeaderCheckboxAttrs"
          :data-test="getDataTest('select-all')"
        />

        <div v-if="localSelectedRows.length" v-bind="stickyHeaderCounterAttrs">
          <!--
            @slot Use it to customize header counter.
            @binding {number} total
          -->
          <slot name="header-counter" :total="localSelectedRows.length">
            {{ localSelectedRows.length }}
          </slot>
        </div>
      </div>

      <!-- TODO: Remove any when key attrs are typed-->
      <div
        v-for="(column, index) in normalizedColumns"
        :key="index"
        v-bind="stickyHeaderCellAttrs"
        :class="cx([(stickyHeaderCellAttrs as any).class, column.thClass])"
      >
        <template v-if="hasSlotContent($slots[`header-${column.key}`], { column, index })">
          <!--
            @slot Use it to customize needed header cell.
            @binding {object} column
            @binding {number} index
          -->
          <slot :name="headerSlotName(column.key)" :column="column" :index="index" />
        </template>

        <template v-else>
          {{ column.label }}
        </template>
      </div>

      <ULoaderProgress :loading="progressLoading" v-bind="stickyHeaderLoaderAttrs" />
    </div>

    <div
      v-show="isShownActionsHeader && isHeaderSticky"
      ref="sticky-action-header-row"
      :style="tableRowWidthStyle"
      v-bind="stickyHeaderAttrs"
    >
      <div v-bind="stickyHeaderCellAttrs">
        <UCheckbox
          v-if="selectable"
          v-model="selectAll"
          size="md"
          :partial="!isSelectedAllRows"
          v-bind="headerActionsCheckboxAttrs"
          :data-test="getDataTest('select-all')"
        />
      </div>

      <div
        v-if="localSelectedRows.length"
        v-bind="headerActionsCounterAttrs"
        v-text="localSelectedRows.length"
      />

      <!--
        @slot Use it to add action buttons within the actions header, which appear when rows are selected.
        @binding {array} selected-rows
      -->
      <slot name="header-actions" :selected-rows="selectedRowsSlotValue" />

      <ULoaderProgress :loading="progressLoading" v-bind="stickyHeaderLoaderAttrs" />
    </div>

    <div
      v-show="isShownActionsHeader && !isHeaderSticky"
      ref="action-header-row"
      :style="tableRowWidthStyle"
      v-bind="stickyHeaderAttrs"
    >
      <div v-bind="stickyHeaderCellAttrs">
        <UCheckbox
          v-if="selectable"
          v-model="selectAll"
          size="md"
          :partial="!isSelectedAllRows"
          v-bind="headerActionsCheckboxAttrs"
          :data-test="getDataTest('select-all')"
        />
      </div>

      <div
        v-if="localSelectedRows.length"
        v-bind="headerActionsCounterAttrs"
        v-text="localSelectedRows.length"
      />

      <!--
        @slot Use it to add action buttons within the actions header, which appear when rows are selected.
        @binding {array} selected-rows
      -->
      <slot name="header-actions" :selected-rows="selectedRowsSlotValue" />

      <ULoaderProgress :loading="progressLoading" v-bind="stickyHeaderLoaderAttrs" />
    </div>

    <div ref="table-wrapper" v-bind="tableWrapperAttrs" @scroll="virtualScroll.onScroll">
      <table v-bind="tableAttrs">
        <thead v-bind="headerAttrs" :style="tableRowWidthStyle">
          <tr v-if="hasBeforeHeaderSlot" v-bind="beforeHeaderRowAttrs">
            <!--
              @slot Use it to add something before header row.
              @binding {number} cols-count
              @binding {string} classes
            -->
            <slot
              name="before-header"
              :cols-count="colsCount"
              :classes="beforeHeaderCellAttrs.class"
            />
          </tr>

          <tr ref="header-row" v-bind="headerRowAttrs">
            <th
              v-if="selectable"
              v-bind="headerCellCheckboxAttrs"
              :class="getHeaderCheckboxCellClass()"
              :style="visibleColumns[0]?.sticky === StickySide.Left ? { left: '0' } : {}"
            >
              <UCheckbox
                v-model="selectAll"
                size="md"
                :partial="!isSelectedAllRows"
                v-bind="headerCheckboxAttrs"
                :data-test="getDataTest('select-all')"
              />

              <div v-if="localSelectedRows.length" v-bind="headerCounterAttrs">
                <!--
                  @slot Use it to customize header counter.
                  @binding {number} total
                -->
                <slot name="header-counter" :total="localSelectedRows.length">
                  {{ localSelectedRows.length }}
                </slot>
              </div>
            </th>

            <th
              v-for="(column, index) in visibleColumns"
              :key="index"
              v-bind="headerCellBaseAttrs"
              :class="getHeaderCellClass(column)"
              :style="getStickyColumnStyle(column)"
            >
              <!--
                @slot Use it to customize needed header cell.
                @binding {object} column
                @binding {number} index
              -->
              <slot
                v-if="
                  hasSlotContent($slots[`header-${column.key}`], {
                    column,
                    index,
                  })
                "
                :name="headerSlotName(column.key)"
                :column="column"
                :index="index"
              />

              <template v-else>
                {{ column.label }}
              </template>
            </th>
          </tr>

          <ULoaderProgress :loading="progressLoading" v-bind="headerLoaderAttrs" />
        </thead>

        <tbody
          v-if="sortedRows.length"
          v-bind="bodyAttrs"
          @click="onBodyClick"
          @dblclick="onBodyDoubleClick"
          @touchend="onBodyTouchEnd"
          @pointerover="onBodyPointerOver"
        >
          <tr
            v-if="hasBeforeFirstRowSlot"
            v-bind="isRowSelected(sortedRows[0]) ? beforeBodyRowCheckedAttrs : beforeBodyRowAttrs"
          >
            <td :colspan="colsCount" v-bind="beforeBodyRowCellAttrs">
              <!-- @slot Use it to add something before first row. -->
              <slot name="before-first-row" />
            </td>
          </tr>

          <tr v-if="props.virtualScroll && virtualScroll.topSpacerHeight.value">
            <td
              :colspan="colsCount"
              :style="{ height: `${virtualScroll.topSpacerHeight.value}px` }"
            />
          </tr>

          <component :is="BodyRows" />

          <tr v-if="props.virtualScroll && virtualScroll.bottomSpacerHeight.value > 0">
            <td
              :colspan="colsCount"
              :style="{ height: `${virtualScroll.bottomSpacerHeight.value}px` }"
            />
          </tr>

          <tr v-if="hasAfterLastRowSlot" v-bind="afterBodyRowAttrs">
            <!--
                @slot Use it to add something after last row.
                @binding {number} cols-count
                @classes {string} classes
              -->
            <slot
              name="after-last-row"
              :cols-count="colsCount"
              :classes="bodyCellBaseAttrs.class"
            />
          </tr>
        </tbody>

        <tbody v-else-if="showSkeletonLoading" v-bind="bodyAttrs">
          <tr
            v-for="rowIndex in skeletonRowIndexes"
            :key="`skeleton-row-${rowIndex}`"
            v-bind="bodyRowAttrs"
          >
            <td v-if="selectable" v-bind="bodyCellCheckboxAttrs">
              <USkeleton v-bind="skeletonCheckboxAttrs" />
            </td>

            <td
              v-for="(column, columnIndex) in visibleColumns"
              :key="`${column.key}-skeleton-${rowIndex}`"
              v-bind="bodyCellBaseAttrs"
              :style="getStickyColumnStyle(column)"
            >
              <USkeleton
                v-bind="skeletonCellAttrs"
                :class="getSkeletonWidthClass(columnIndex, rowIndex)"
              />
            </td>
          </tr>
        </tbody>

        <tbody v-else>
          <tr>
            <td :colspan="colsCount" v-bind="bodyEmptyStateCellAttrs">
              <!-- @slot Use it to add custom empty state. -->
              <slot name="empty-state">
                <component
                  :is="emptyStateComponent"
                  v-if="emptyStateComponent"
                  :description="localeMessages.noData"
                  :data-test="getDataTest('empty')"
                />
                <UEmpty
                  v-else
                  size="md"
                  :description="localeMessages.noData"
                  v-bind="bodyEmptyStateAttrs"
                  :data-test="getDataTest('empty')"
                />
              </slot>
            </td>
          </tr>
        </tbody>

        <tfoot v-if="hasFooterSlot" v-bind="footerAttrs">
          <tr ref="footer-row" v-bind="footerRowAttrs">
            <td v-if="selectable" />

            <!--
              @slot Use it to add something into the table footer.
              @binding {number} cols-count
            -->
            <slot name="footer" :cols-count="colsCount" />
          </tr>

          <tr ref="sticky-footer-row" :style="tableRowWidthStyle" v-bind="stickyFooterRowAttrs">
            <td v-if="selectable" />

            <!--
              @slot Use it to add something into the table footer.
              @binding {number} cols-count
            -->
            <slot name="footer" :cols-count="colsCount" />
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
</template>
