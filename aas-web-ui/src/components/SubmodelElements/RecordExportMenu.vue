<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <v-menu v-model="open" :close-on-content-click="false" location="bottom end" max-width="400">
    <template #activator="{ props: menuProps }">
      <v-tooltip v-if="compact" text="Export CSV">
        <template #activator="{ props: tooltipProps }">
          <v-btn
            v-bind="{ ...menuProps, ...tooltipProps }"
            aria-label="Export CSV"
            icon="mdi-download"
            size="small"
            variant="text"
          />
        </template>
      </v-tooltip>

      <v-btn
        v-else
        v-bind="menuProps"
        border
        color="surface-light"
        prepend-icon="mdi-download"
        rounded="lg"
        size="small"
        variant="flat"
      >Export CSV</v-btn>
    </template>

    <v-sheet
      border
      class="d-flex flex-column"
      max-height="min(70vh, 520px)"
      min-width="300"
      rounded="lg"
    >
      <div class="d-flex align-center justify-space-between px-4 py-2 bg-cardHeader">
        <span class="text-title-small">Export CSV</span>

        <v-btn
          aria-label="Close export"
          icon="mdi-close"
          size="small"
          variant="text"
          @click="open = false"
        />
      </div>

      <v-divider />

      <v-card-text class="overflow-y-auto flex-grow-1 pa-3">
        <v-text-field
          v-model="filename"
          class="mb-3"
          density="compact"
          hide-details
          label="File name"
          variant="outlined"
        />

        <v-radio-group
          v-model="scope"
          class="mb-3"
          density="compact"
          hide-details
          label="Records to export"
          @update:model-value="userChoseScope = true"
        >
          <v-radio :label="`All records (${allRows.length})`" value="all" />
          <v-radio :label="`Filtered records (${filteredRows.length})`" value="filtered" />
          <v-radio :label="`Current page (${pageRows.length})`" value="page" />
        </v-radio-group>

        <v-select
          v-model="columnScope"
          class="mb-2"
          density="compact"
          hide-details
          :items="[{ title: `Visible columns (${visibleColumns.length})`, value: 'visible' }, { title: `All columns (${columns.length})`, value: 'all' }]"
          label="Columns to export"
          variant="outlined"
        />

        <v-checkbox v-model="includeHeaders" density="compact" hide-details label="Include column headers" />
        <p class="text-body-small text-medium-emphasis mt-2 mb-0" role="status">{{ selectedRows.length }} records · {{ selectedColumns.length }} columns · UTF-8 · Comma-separated</p>
      </v-card-text>

      <v-divider />

      <v-card-actions class="px-3 py-2">
        <v-btn rounded="lg" size="small" @click="open = false">Cancel</v-btn>
        <v-spacer />

        <v-btn
          class="text-buttonText"
          color="primary"
          :disabled="!filename.trim() || selectedColumns.length === 0"
          prepend-icon="mdi-download"
          rounded="lg"
          size="small"
          variant="flat"
          @click="download"
        >Export {{ selectedRows.length }} records</v-btn>
      </v-card-actions>
    </v-sheet>
  </v-menu>
</template>

<script setup lang="ts">
  import type { RecordColumn, RecordRow } from '@/utils/AAS/RecordTableUtils'
  import { recordsCsv } from '@/utils/AAS/RecordTableUtils'

  const props = defineProps<{
    allRows: RecordRow[]
    filteredRows: RecordRow[]
    pageRows: RecordRow[]
    columns: RecordColumn[]
    visibleColumns: RecordColumn[]
    hasActiveFilter?: boolean
    compact?: boolean
  }>()
  const open = ref(false)
  const filename = ref('records.csv')
  const scope = ref<'all' | 'filtered' | 'page'>(props.hasActiveFilter ? 'filtered' : 'all')
  const userChoseScope = ref(false)
  const columnScope = ref('visible')
  const includeHeaders = ref(true)
  const selectedRows = computed(() => scope.value === 'page' ? props.pageRows : (scope.value === 'filtered' ? props.filteredRows : props.allRows))
  const selectedColumns = computed(() => columnScope.value === 'visible' ? props.visibleColumns : props.columns)

  watch(open, isOpen => {
    if (isOpen && !userChoseScope.value) {
      scope.value = props.hasActiveFilter ? 'filtered' : 'all'
    }
  })

  watch(() => props.hasActiveFilter, active => {
    if (!userChoseScope.value) {
      scope.value = active ? 'filtered' : 'all'
    }
  })

  function download (): void {
    const blob = new Blob([recordsCsv(selectedRows.value, selectedColumns.value, includeHeaders.value)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const name = filename.value.trim().replaceAll(/[\\/]/g, '_')
    link.href = url
    link.download = name.toLowerCase().endsWith('.csv') ? name : `${name}.csv`
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    open.value = false
  }
</script>
