<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div class="range-form d-flex flex-column ga-3 pa-3">
    <div class="range-fields">
      <v-select
        aria-label="Quick range"
        class="range-preset-select"
        density="compact"
        :disabled="disabled"
        hide-details
        :item-props="presetProps"
        :items="QUICK_RANGES"
        label="Quick range"
        :model-value="preset"
        variant="outlined"
        @update:model-value="emit('preset', $event as QuickRange)"
      />

      <v-select
        aria-label="Time zone fixed offset"
        density="compact"
        :disabled="disabled"
        hide-details
        :items="offsets"
        label="Fixed UTC offset"
        :model-value="offset"
        variant="outlined"
        @update:model-value="emit('offset', Number($event))"
      />
    </div>

    <div class="range-fields">
      <v-text-field
        v-for="endpoint in endpoints"
        :key="endpoint"
        :aria-label="endpoint === 'start' ? 'Start date' : 'End date'"
        class="range-date-field"
        density="compact"
        :disabled="disabled"
        :error-messages="dateError(endpoint)"
        :hide-details="!dateError(endpoint) && !dateHint(endpoint)"
        :hint="dateHint(endpoint)"
        :label="endpoint === 'start' ? 'Start date' : 'End date'"
        :model-value="formatDateDisplay(point(endpoint).date)"
        :persistent-hint="Boolean(dateHint(endpoint))"
        variant="outlined"
        @blur="emit('commit-dates')"
        @focus="selectDateText"
        @keydown.enter.prevent.stop="emit('confirm')"
        @keydown.esc.prevent.stop="emit('cancel')"
        @update:model-value="updateDate(endpoint, $event)"
      />
    </div>

    <div class="range-time-rows">
      <RangeTimeRow
        v-for="endpoint in endpoints"
        :key="endpoint"
        :ref="row => rows[endpoint] = row as TimeRow"
        :disabled="disabled"
        :error="timeError(endpoint)"
        :hour-format="hourFormat"
        :label="endpoint === 'start' ? 'Start time' : 'End time'"
        :point="point(endpoint)"
        @cancel="emit('cancel')"
        @confirm="emit('confirm')"
        @part-change="(field: keyof TimePoint, value: string) => emit('point-change', endpoint, field, value)"
      />
    </div>

    <div v-if="rangeError" class="range-general-error text-error text-body-small" role="alert">{{ rangeError }}</div>
  </div>
</template>

<script lang="ts" setup>
  import type RangeTimeRow from './RangeTimeRow.vue'
  import {
    formatRangeDate, type HourFormat, offsetLabel, parseDateInput, pointError,
    QUICK_RANGES, type QuickRange, type TimePoint,
  } from './fixedOffsetRange'

  const props = defineProps<{
    start: TimePoint
    end: TimePoint
    offset: number
    hourFormat: HourFormat
    preset: QuickRange
    startDateTouched: boolean
    endDateTouched: boolean
    disabled?: boolean
    error?: string
  }>()

  const emit = defineEmits<{
    'point-change': [endpoint: 'start' | 'end', field: keyof TimePoint, value: string]
    'commit-dates': []
    'preset': [preset: QuickRange]
    'offset': [offset: number]
    'confirm': []
    'cancel': []
  }>()

  const endpoints = ['start', 'end'] as const
  type TimeRow = InstanceType<typeof RangeTimeRow> | null
  const rows: Partial<Record<typeof endpoints[number], TimeRow>> = {}
  const offsets = Array.from({ length: 105 }, (_, index) => ({ title: offsetLabel(-720 + index * 15), value: -720 + index * 15 }))
  const rangeError = computed(() => {
    if (!props.error) return ''
    if (dateError('start') || dateError('end') || timeError('start') || timeError('end')) return ''
    return props.error
  })

  defineExpose({ focusHour: (endpoint: 'start' | 'end') => rows[endpoint]?.focusHour() })

  // Vuetify skips update:model-value when the same preset is picked again.
  function presetProps (preset: QuickRange) {
    return preset !== 'Custom range' && preset === props.preset ? { onClick: () => emit('preset', preset) } : {}
  }

  function point (endpoint: 'start' | 'end'): TimePoint {
    return endpoint === 'start' ? props.start : props.end
  }

  function formatDateDisplay (value: string): string {
    return parseDateInput(value) ? formatRangeDate(value) : value
  }

  function dateError (endpoint: 'start' | 'end'): string {
    const touched = endpoint === 'start' ? props.startDateTouched : props.endDateTouched
    if (!touched) return ''
    const value = point(endpoint).date
    return parseDateInput(value) ? '' : (pointError(point(endpoint), props.hourFormat) || 'Enter a valid date.')
  }

  function dateHint (endpoint: 'start' | 'end'): string {
    if (endpoint === 'end' && !props.endDateTouched && parseDateInput(props.start.date) && !props.end.date.trim()) {
      return 'Select an end date'
    }
    return ''
  }

  function timeError (endpoint: 'start' | 'end'): string | undefined {
    if (!props.error || !parseDateInput(point(endpoint).date)) return undefined
    return pointError(point(endpoint), props.hourFormat) || undefined
  }

  function selectDateText (event: FocusEvent): void {
    const target = event.target as HTMLInputElement | null
    target?.select?.()
  }

  function updateDate (endpoint: 'start' | 'end', value: string | null = ''): void {
    const text = value || ''
    emit('point-change', endpoint, 'date', parseDateInput(text) || text)
  }
</script>

<style scoped>
  .range-fields,
  .range-time-rows {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .range-time-rows {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 440px), 1fr));
  }

  @container (max-width: 360px) {
    .range-fields {
      grid-template-columns: 1fr;
    }
  }
</style>
