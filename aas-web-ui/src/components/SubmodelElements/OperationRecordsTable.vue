<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div ref="root" class="operation-records">
    <v-sheet border rounded="lg">
      <div class="d-flex flex-wrap align-center ga-2 px-3 py-2 bg-cardHeader">
        <div class="d-flex flex-wrap align-center ga-2 flex-grow-1">
          <div :aria-label="`${title} (${rows.length})`" class="text-title-small text-no-wrap">
            {{ title }} <v-chip class="ml-1" color="primary" size="x-small">{{ rows.length }}</v-chip>
          </div>

          <v-text-field
            v-model="search"
            aria-label="Search records"
            class="flex-grow-1"
            clearable
            density="compact"
            hide-details
            label="Search records"
            max-width="240"
            min-width="140"
            prepend-inner-icon="mdi-magnify"
            variant="outlined"
          />
        </div>

        <component
          :is="compactToolbar ? VBtnGroup : 'div'"
          v-bind="compactToolbar ? { border: true, divided: true, rounded: 'lg', size: 'small' } : {}"
          :class="compactToolbar ? 'ml-auto flex-shrink-0' : 'd-flex align-center flex-nowrap ga-2 ml-auto flex-shrink-0'"
        >
          <RecordFilterMenu :columns="columns" :compact="compactToolbar" :filters="filters" @apply="filters = $event" />

          <v-menu :close-on-content-click="false" location="bottom end" max-width="320">
            <template #activator="{ props: menuProps }">
              <v-tooltip v-if="compactToolbar" text="Visible columns">
                <template #activator="{ props: tooltipProps }">
                  <v-btn
                    v-bind="{ ...menuProps, ...tooltipProps }"
                    aria-label="Columns"
                    icon="mdi-view-column-outline"
                    size="small"
                    variant="text"
                  />
                </template>
              </v-tooltip>

              <v-btn
                v-else
                v-bind="menuProps"
                prepend-icon="mdi-view-column-outline"
                rounded="lg"
                size="small"
                variant="outlined"
              >Columns</v-btn>
            </template>

            <template #default="{ isActive }">
              <v-sheet
                border
                class="d-flex flex-column"
                max-height="min(70vh, 520px)"
                min-width="280"
                rounded="lg"
              >
                <div class="d-flex align-center justify-space-between px-4 py-2 bg-cardHeader">
                  <span class="text-title-small">Visible columns</span>

                  <v-btn
                    aria-label="Close columns"
                    icon="mdi-close"
                    size="small"
                    variant="text"
                    @click="isActive.value = false"
                  />
                </div>

                <v-divider />

                <v-card-text class="overflow-y-auto flex-grow-1 pa-3">
                  <p class="text-body-small mb-2">{{ visibleColumns.length }} of {{ columns.length }} visible</p>

                  <v-checkbox
                    v-for="column in columns"
                    :key="column.key"
                    v-model="selectedKeys"
                    density="compact"
                    :disabled="selectedKeys.length === 1 && selectedKeys.includes(column.key)"
                    hide-details
                    :label="column.title"
                    :value="column.key"
                  />
                </v-card-text>

                <v-divider />

                <v-card-actions class="px-3 py-2">
                  <v-btn rounded="lg" size="small" @click="selectedKeys = columns.map(column => column.key)">Reset to default</v-btn>
                  <v-spacer />

                  <v-btn
                    class="text-buttonText"
                    color="primary"
                    rounded="lg"
                    size="small"
                    variant="flat"
                    @click="isActive.value = false"
                  >Done</v-btn>
                </v-card-actions>
              </v-sheet>
            </template>
          </v-menu>

          <RecordExportMenu
            :all-rows="sortedAll"
            :columns="columns"
            :compact="compactToolbar"
            :filtered-rows="sortedRows"
            :has-active-filter="hasActiveFilter"
            :page-rows="pageRows"
            :visible-columns="visibleColumns"
          />
        </component>
      </div>

      <v-divider />

      <div v-if="hasActiveFilter" class="px-3 py-2 text-body-small d-flex flex-wrap align-center ga-2" role="status">
        <span>{{ sortedRows.length }} of {{ rows.length }} records match. Search includes hidden columns.</span>
        <v-btn rounded="lg" size="small" variant="text" @click="clearSearchAndFilters">Clear search and filters</v-btn>
      </div>

      <v-data-table-server
        v-model:sort-by="sortBy"
        :cell-props="{ class: 'text-no-wrap' }"
        class="records-table"
        density="comfortable"
        :header-props="{ class: 'bg-surface-light text-no-wrap' }"
        :headers="headers"
        hide-default-footer
        :items="pageRows"
        :items-length="sortedRows.length"
        :items-per-page="pageSize"
        :page="page"
      >
        <template v-for="column in visibleColumns" :key="column.key" #[`header.${column.key}`]="{ column: tableColumn, isSorted, getSortIcon }">
          <div>
            <div class="d-flex align-center ga-1" :class="recordColumnKind(column) === 'number' ? 'justify-end' : ''">
              {{ column.title }}
              <v-icon :color="isSorted(tableColumn) ? 'primary' : undefined" :icon="isSorted(tableColumn) ? getSortIcon(tableColumn) : 'mdi-unfold-more-horizontal'" size="x-small" />
            </div>

            <div v-if="column.unit" class="text-body-small text-medium-emphasis">{{ column.unit }}</div>
          </div>
        </template>

        <template v-for="column in visibleColumns" :key="column.key" #[`item.${column.key}`]="{ item }">
          <span v-if="item[column.key] == null" aria-label="No value" class="text-medium-emphasis">—</span>
          <span v-else class="records-digits">{{ item[column.key] }}</span>
        </template>

        <template #no-data>
          {{ rows.length > 0 ? 'No records match the search and filters.' : 'No records returned.' }}
        </template>
      </v-data-table-server>

      <div class="bg-surface-light px-3 py-2 text-body-small text-medium-emphasis d-flex flex-wrap ga-3">
        <span>Field types:</span>
        <span v-for="group in fieldTypes" :key="group.type">{{ group.names.join(', ') }}: {{ group.type }}</span>
        <span>Timestamp values retain their original timezone.</span>
      </div>

      <v-divider />

      <div class="d-flex flex-wrap align-center justify-space-between ga-3 px-3 py-2">
        <span class="text-body-small" role="status">{{ startRow }}–{{ endRow }} of {{ sortedRows.length }} records</span>

        <v-select
          v-model="pageSize"
          density="compact"
          hide-details
          :items="[10, 25, 50, 100]"
          label="Rows per page"
          max-width="150"
          variant="outlined"
        />

        <div class="flex-1-1-100 records-pager">
          <v-pagination
            v-model="page"
            color="primary"
            :length="pageCount"
            :show-first-last-page="!narrow"
            size="small"
          />
        </div>
      </div>
    </v-sheet>
  </div>
</template>

<script setup lang="ts">
  import type { RecordColumn, RecordFilter, RecordRow, RecordSort } from '@/utils/AAS/RecordTableUtils'
  import { VBtnGroup } from 'vuetify/components'
  import { filterRecordRows, recordColumnKind, sortRecordRows } from '@/utils/AAS/RecordTableUtils'

  const props = defineProps<{ title: string, columns: RecordColumn[], rows: RecordRow[] }>()
  const root = ref<HTMLElement>()
  const panelWidth = ref(Number.POSITIVE_INFINITY)
  const search = ref<string | null>('')
  const filters = ref<RecordFilter[]>([])
  const selectedKeys = ref(props.columns.map(column => column.key))
  const sortBy = ref<RecordSort[]>(defaultSort())
  const page = ref(1)
  const pageSize = ref(10)
  const hasActiveFilter = computed(() => Boolean((search.value ?? '').trim() || filters.value.length > 0))
  const visibleColumns = computed(() => props.columns.filter(column => selectedKeys.value.includes(column.key)))
  const headers = computed(() => visibleColumns.value.map(column => ({
    title: column.title, key: column.key, align: recordColumnKind(column) === 'number' ? 'end' as const : 'start' as const,
    headerProps: { 'aria-label': `${column.title}${column.unit ? ` [${column.unit}]` : ''}` },
  })))
  const filteredRows = computed(() => filterRecordRows(props.rows, props.columns, search.value ?? '', filters.value))
  const sortedRows = computed(() => sortRecordRows(filteredRows.value, props.columns, sortBy.value))
  const sortedAll = computed(() => sortRecordRows(props.rows, props.columns, sortBy.value))
  const pageCount = computed(() => Math.max(1, Math.ceil(sortedRows.value.length / pageSize.value)))
  const pageRows = computed(() => sortedRows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
  const startRow = computed(() => sortedRows.value.length > 0 ? (page.value - 1) * pageSize.value + 1 : 0)
  const endRow = computed(() => Math.min(page.value * pageSize.value, sortedRows.value.length))
  // First/last shortcuts need four extra pagination slots; keep Previous/Next usable in narrow panels.
  const narrow = computed(() => panelWidth.value < 480)
  const compactToolbar = computed(() => panelWidth.value < 680)
  const columnSignature = computed(() => props.columns.map(column => `${column.key}\u0000${column.valueType ?? ''}`).join('\u0001'))
  let previousColumnTypes = new Map(props.columns.map(column => [column.key, column.valueType ?? '']))
  const fieldTypes = computed(() => {
    const groups = new Map<string, string[]>()
    for (const column of visibleColumns.value) {
      if (!column.valueType) continue
      const names = groups.get(column.valueType) ?? []
      names.push(column.title)
      groups.set(column.valueType, names)
    }
    return [...groups].map(([type, names]) => ({ type, names }))
  })

  watch([search, filters, pageSize, sortBy, () => props.rows], () => {
    page.value = 1
  }, { deep: true })
  watch(columnSignature, () => {
    // Late metadata may reorder or add columns; keep state for fields whose identity and type are unchanged.
    const currentTypes = new Map(props.columns.map(column => [column.key, column.valueType ?? '']))
    const unchanged = (key: string) => previousColumnTypes.has(key) && currentTypes.has(key) && previousColumnTypes.get(key) === currentTypes.get(key)
    selectedKeys.value = props.columns.filter(column => !previousColumnTypes.has(column.key) || selectedKeys.value.includes(column.key)).map(column => column.key)
    filters.value = filters.value.filter(filter => unchanged(filter.key))
    sortBy.value = sortBy.value.some(rule => unchanged(rule.key)) ? sortBy.value.filter(rule => unchanged(rule.key)) : defaultSort()
    previousColumnTypes = currentTypes
    page.value = 1
  })

  let resizeObserver: ResizeObserver | undefined
  onMounted(() => {
    if (!root.value || typeof ResizeObserver === 'undefined') return
    resizeObserver = new ResizeObserver(([entry]) => {
      panelWidth.value = entry.contentRect.width
    })
    resizeObserver.observe(root.value)
  })
  onBeforeUnmount(() => resizeObserver?.disconnect())

  function clearSearchAndFilters (): void {
    search.value = ''
    filters.value = []
  }

  function defaultSort (): RecordSort[] {
    const time = props.columns.find(column => recordColumnKind(column) === 'time')
    return time ? [{ key: time.key, order: 'asc' }] : []
  }
</script>

<style scoped>
  .records-pager {
    min-width: 0;
  }

  .records-digits {
    font-variant-numeric: tabular-nums;
  }
</style>
