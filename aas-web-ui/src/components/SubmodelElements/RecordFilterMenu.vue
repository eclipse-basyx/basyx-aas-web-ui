<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <v-menu v-model="open" :close-on-content-click="false" location="bottom end" max-width="460">
    <template #activator="{ props: menuProps }">
      <v-tooltip v-if="compact" text="Filter records">
        <template #activator="{ props: tooltipProps }">
          <v-btn
            v-bind="{ ...menuProps, ...tooltipProps }"
            :aria-label="buttonLabel"
            :color="filters.length > 0 ? 'primary' : undefined"
            icon="mdi-filter-variant"
            size="small"
            variant="text"
          />
        </template>
      </v-tooltip>

      <v-btn
        v-else
        v-bind="menuProps"
        :color="filters.length > 0 ? 'primary' : undefined"
        prepend-icon="mdi-filter-variant"
        rounded="lg"
        size="small"
        variant="outlined"
      >
        {{ buttonLabel }}
      </v-btn>
    </template>

    <v-sheet
      border
      class="d-flex flex-column"
      max-height="min(70vh, 520px)"
      min-width="300"
      rounded="lg"
    >
      <div class="d-flex align-center justify-space-between px-4 py-2 bg-cardHeader">
        <span class="text-title-small">Filter records</span>

        <v-btn
          aria-label="Close filters"
          icon="mdi-close"
          size="small"
          variant="text"
          @click="open = false"
        />
      </div>

      <v-divider />

      <v-card-text class="overflow-y-auto flex-grow-1 pa-3">
        <p class="text-body-small mb-3">All conditions must match. Apply to update the table.</p>

        <div v-for="(filter, index) in draft" :key="index" class="mb-3 pb-2 border-b">
          <v-select
            v-model="filter.key"
            class="mb-2"
            density="compact"
            hide-details
            item-title="title"
            item-value="key"
            :items="columns"
            :label="`Column ${index + 1}`"
            variant="outlined"
            @update:model-value="filter.operator = 'eq'"
          />

          <v-select
            v-model="filter.operator"
            class="mb-2"
            density="compact"
            hide-details
            :items="operators(filter.key)"
            :label="`Operator ${index + 1}`"
            variant="outlined"
          />

          <v-text-field
            v-model="filter.value"
            density="compact"
            :error-messages="filterError(filter)"
            :hide-details="!filterError(filter)"
            :label="`Value ${index + 1}`"
            :suffix="columns.find(column => column.key === filter.key)?.unit"
            variant="outlined"
          />

          <div class="d-flex justify-end mt-1">
            <v-btn
              :aria-label="`Remove condition ${index + 1}`"
              prepend-icon="mdi-delete-outline"
              rounded="lg"
              size="small"
              variant="text"
              @click="draft.splice(index, 1)"
            >Remove</v-btn>
          </div>
        </div>

        <v-btn
          color="primary"
          :disabled="columns.length === 0"
          prepend-icon="mdi-plus"
          rounded="lg"
          size="small"
          variant="text"
          @click="addCondition"
        >Add condition</v-btn>
      </v-card-text>

      <v-divider />

      <v-card-actions class="px-3 py-2">
        <v-btn rounded="lg" size="small" @click="clearFilters">Clear filters</v-btn>
        <v-spacer />

        <v-btn
          class="text-buttonText"
          color="primary"
          :disabled="draft.some(filter => !!recordFilterError(filter, columns))"
          rounded="lg"
          size="small"
          variant="flat"
          @click="apply"
        >Apply filters</v-btn>
      </v-card-actions>
    </v-sheet>
  </v-menu>
</template>

<script setup lang="ts">
  import type { RecordColumn, RecordFilter } from '@/utils/AAS/RecordTableUtils'
  import { recordColumnKind, recordFilterError } from '@/utils/AAS/RecordTableUtils'

  const props = defineProps<{ columns: RecordColumn[], filters: RecordFilter[], compact?: boolean }>()
  const emit = defineEmits<{ apply: [filters: RecordFilter[]] }>()
  const open = ref(false)
  const draft = ref<RecordFilter[]>([])

  const buttonLabel = computed(() => `Filter${props.filters.length > 0 ? ` (${props.filters.length})` : ''}`)

  watch(open, value => {
    if (value) draft.value = props.filters.map(filter => ({ ...filter }))
  })

  watch(() => props.columns, (columns, previous) => {
    draft.value = draft.value.filter(filter => {
      const before = previous.find(column => column.key === filter.key)
      const after = columns.find(column => column.key === filter.key)
      return before && after && (before.valueType ?? '') === (after.valueType ?? '')
    })
  })

  function filterError (filter: RecordFilter): string {
    return filter.value ? recordFilterError(filter, props.columns) : ''
  }

  function operators (key: string) {
    const column = props.columns.find(column => column.key === key)
    // Lead with the symbol so a truncated selection still distinguishes > from ≥.
    const equality = [{ title: '= is equal to', value: 'eq' }, { title: '≠ is not equal to', value: 'ne' }]
    if (!column || recordColumnKind(column) === 'text') return [{ title: 'contains', value: 'contains' }, ...equality]
    return [
      ...equality,
      { title: '> is greater than', value: 'gt' }, { title: '≥ is greater than or equal to', value: 'gte' },
      { title: '< is less than', value: 'lt' }, { title: '≤ is less than or equal to', value: 'lte' },
    ]
  }

  function addCondition (): void {
    draft.value.push({ key: props.columns[0]?.key ?? '', operator: 'eq', value: '' })
  }

  function clearFilters (): void {
    draft.value = []
    emit('apply', [])
    open.value = false
  }

  function apply (): void {
    emit('apply', draft.value.map(filter => ({ ...filter })))
    open.value = false
  }
</script>
