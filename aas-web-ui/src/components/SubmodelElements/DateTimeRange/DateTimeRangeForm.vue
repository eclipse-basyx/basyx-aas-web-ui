<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div class="d-flex flex-column ga-3 pa-3">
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
        @update:model-value="emit('offset', $event)"
      />
    </div>

    <div class="range-fields">
      <div v-for="endpoint in endpoints" :key="endpoint" class="d-flex flex-column ga-3">
        <v-text-field
          :aria-label="labels[endpoint] + ' date'"
          class="range-date-field"
          :clearable="!timespan"
          density="compact"
          :disabled="disabled"
          :error-messages="dateError(endpoint)"
          :hide-details="!dateError(endpoint) && !hint(endpoint)"
          :hint="hint(endpoint)"
          :label="labels[endpoint] + ' date'"
          :model-value="formatRangeDate(points[endpoint].date)"
          :persistent-hint="Boolean(hint(endpoint))"
          :placeholder="timespan ? 'YYYY-MM-DD' : 'Unbounded'"
          variant="outlined"
          @focus="selectText"
          @keydown.enter.prevent.stop="emit('confirm')"
          @update:model-value="emit('edit', endpoint, 'date', parseDateInput($event || '') || $event || '')"
        />

        <v-mask-input
          :ref="el => { if (endpoint === 'end') endTime = el as TimeInput }"
          :aria-label="labels[endpoint] + ' time'"
          density="compact"
          :disabled="disabled || (!timespan && !points[endpoint].date)"
          :error-messages="timeError(endpoint)"
          :hide-details="!timeError(endpoint)"
          inputmode="numeric"
          :label="labels[endpoint] + ' time'"
          mask="##:##:##.###"
          :model-value="!timespan && !points[endpoint].date ? '' : points[endpoint].time"
          placeholder="HH:mm:ss.SSS"
          variant="outlined"
          @blur="completeTime(endpoint)"
          @focus="selectText"
          @keydown.enter.prevent.stop="completeTime(endpoint); emit('confirm')"
          @update:model-value="emit('edit', endpoint, 'time', String($event ?? ''))"
        />
      </div>
    </div>

    <div v-if="error" class="range-general-error text-error text-body-small" role="alert">{{ error }}</div>
  </div>
</template>

<script lang="ts" setup>
  import type { DisplayOffset, Endpoint, RangePoint } from './dateTimeRange'
  import { validTime } from './dateTimeRange'
  import { formatRangeDate, offsetLabel, parseDateInput, QUICK_RANGES, type QuickRange } from './fixedOffsetRange'

  const props = defineProps<{
    points: Record<Endpoint, RangePoint>
    offset: DisplayOffset
    preset: QuickRange
    timespan: boolean
    disabled?: boolean
    error?: string
  }>()

  const emit = defineEmits<{
    edit: [endpoint: Endpoint, field: 'date' | 'time', value: string]
    preset: [preset: QuickRange]
    offset: [offset: DisplayOffset]
    confirm: []
  }>()

  type TimeInput = { focus: () => void } | null
  const endTime = ref<TimeInput>(null)
  const endpoints = ['start', 'end'] as const
  const labels = { start: 'Start', end: 'End' }
  const zones = Array.from({ length: 105 }, (_, index) => ({ title: offsetLabel(-720 + index * 15), value: -720 + index * 15 }))
  const offsets = computed(() => [
    ...(props.offset === 'mixed' ? [{ title: 'Mixed offsets', value: 'mixed' as const }] : []),
    ...(props.timespan ? [] : [{ title: 'No offset', value: 'none' as const }]),
    ...zones,
  ])

  defineExpose({ focusEnd: () => endTime.value?.focus() })

  function selectText (event: FocusEvent): void {
    (event.target as HTMLInputElement).select()
  }

  function presetProps (preset: QuickRange) {
    // Vuetify suppresses model updates when a rolling preset is selected again.
    return preset !== 'Custom range' && preset === props.preset ? { onClick: () => emit('preset', preset) } : {}
  }

  function dateError (endpoint: Endpoint): string {
    const date = props.points[endpoint].date
    return date && !parseDateInput(date) ? 'Enter a valid date, e.g. 2026-11-19.' : ''
  }

  function hint (endpoint: Endpoint): string {
    if (endpoint === 'end' && props.timespan && parseDateInput(props.points.start.date) && !props.points.end.date) return 'Select an end date'
    return ''
  }

  function timeError (endpoint: Endpoint): string {
    const { date, time } = props.points[endpoint]
    return date && !validTime(time) ? 'Use HH:mm:ss.SSS (24-hour time).' : ''
  }

  function completeTime (endpoint: Endpoint): void {
    const { time } = props.points[endpoint]
    if ([4, 6, 7, 8].includes(time.length)) emit('edit', endpoint, 'time', time.padEnd(9, '0'))
  }
</script>

<style scoped>
  .range-fields {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
  }
</style>
