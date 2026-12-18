<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div ref="root" class="operation-records">
    <v-sheet border rounded="lg">
      <div class="d-flex align-center ga-2 px-3 py-2 bg-cardHeader" :class="{ 'flex-wrap': narrow }">
        <div
          :aria-label="`${title} (${rows.length})`"
          class="d-flex align-center ga-2 overflow-hidden"
          :class="{ 'flex-1-1-0': narrow }"
        >
          <span class="text-title-small text-truncate" :title="title">{{ title }}</span>
          <v-chip class="flex-shrink-0" size="x-small">{{ rows.length }}</v-chip>
        </div>

        <v-text-field
          v-model="search"
          aria-label="Search records"
          :class="narrow ? 'order-last flex-1-1-100' : 'flex-grow-1'"
          clearable
          density="compact"
          hide-details
          label="Search records"
          :max-width="narrow ? undefined : 320"
          min-width="140"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
        />

        <div class="d-flex align-center ml-auto flex-shrink-0">
          <RecordFilterMenu :columns="columns" :filters="filters" @apply="filters = $event" />

          <v-menu :close-on-content-click="false" location="bottom end" width="320">
            <template #activator="{ props: menuProps }">
              <v-btn
                v-bind="menuProps"
                aria-label="Columns"
                icon
                size="small"
                variant="text"
              >
                <v-icon icon="mdi-view-column" />
                <v-tooltip activator="parent" text="Visible columns" />
              </v-btn>
            </template>

            <template #default="{ isActive }">
              <v-sheet
                border
                class="d-flex flex-column"
                max-height="min(70vh, 520px)"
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
                  <v-btn
                    border
                    color="surface-light"
                    rounded="lg"
                    size="small"
                    variant="flat"
                    @click="selectedKeys = columns.map(column => column.key)"
                  >Reset to default</v-btn>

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
            :filtered-rows="sortedRows"
            :has-active-filter="hasActiveFilter"
            :page-rows="pageRows"
            :visible-columns="visibleColumns"
          />
        </div>
      </div>

      <v-divider />

      <div v-if="hasActiveFilter" class="px-3 py-2 text-body-small d-flex flex-wrap align-center ga-2" role="status">
        <span>{{ sortedRows.length }} of {{ rows.length }} records match.</span>
        <span v-if="search?.trim() && visibleColumns.length < columns.length">Search includes hidden columns.</span>
        <v-btn rounded="lg" size="small" variant="text" @click="clearSearchAndFilters">Clear search and filters</v-btn>
      </div>

      <v-data-table-server
        v-model:items-per-page="pageSize"
        v-model:page="page"
        v-model:sort-by="sortBy"
        :cell-props="{ class: 'text-no-wrap' }"
        class="records-table"
        density="compact"
        :header-props="{ class: 'bg-surface-light text-no-wrap' }"
        :headers="headers"
        :hide-default-footer="sortedRows.length <= 10"
        :items="pageRows"
        :items-length="sortedRows.length"
        :items-per-page-options="[10, 25, 50, 100]"
        items-per-page-text="Rows per page"
        page-text="{0}–{1} of {2} records"
        :show-first-last-page="!narrow"
      >
        <template v-for="column in visibleColumns" :key="column.key" #[`item.${column.key}`]="{ item }">
          <span v-if="item[column.key] == null" aria-label="No value" class="text-medium-emphasis">—</span>
          <template v-else>{{ item[column.key] }}</template>
        </template>

        <template #no-data>
          {{ rows.length > 0 ? 'No records match the search and filters.' : 'No records returned.' }}
        </template>
      </v-data-table-server>

      <div v-if="fieldTypes.length > 0" class="border-t px-3 py-2 text-body-small text-medium-emphasis text-break">
        <span class="font-weight-medium">Field types:</span>

        <div v-for="group in fieldTypes" :key="group.type">
          {{ group.type }} · {{ group.names.join(', ') }}
        </div>
      </div>
    </v-sheet>
  </div>
</template>

<script setup lang="ts">
  import type { RecordColumn, RecordFilter, RecordRow, RecordSort } from '@/utils/AAS/RecordTableUtils'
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
  const headers = computed(() => visibleColumns.value.map(column => {
    const title = column.unit ? `${column.title} [${column.unit}]` : column.title
    return {
      title,
      key: column.key,
      align: recordColumnKind(column) === 'number' ? 'end' as const : 'start' as const,
      headerProps: { 'aria-label': title },
    }
  }))
  const filteredRows = computed(() => filterRecordRows(props.rows, props.columns, search.value ?? '', filters.value))
  const sortedRows = computed(() => sortRecordRows(filteredRows.value, props.columns, sortBy.value))
  const sortedAll = computed(() => sortRecordRows(props.rows, props.columns, sortBy.value))
  const pageRows = computed(() => sortedRows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
  const narrow = computed(() => panelWidth.value < 480)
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
