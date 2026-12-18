<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div ref="container" class="range-form" :class="{ 'range-form-narrow': compactPresets }">
    <aside v-if="!compactPresets" class="range-sidebar pa-3 d-flex flex-column ga-1">
      <div class="text-body-small font-weight-bold text-medium-emphasis px-3 pb-2">QUICK RANGES</div>

      <v-btn
        v-for="item in QUICK_RANGES"
        :key="item"
        :aria-pressed="preset === item"
        class="range-preset"
        :class="{ selected: preset === item }"
        :disabled="disabled"
        :elevation="0"
        height="44"
        rounded="lg"
        type="button"
        variant="text"
        width="100%"
        @click="emit('preset', item)"
      >
        {{ item }}
        <v-icon v-if="preset === item" icon="mdi-check" size="18" />
      </v-btn>
    </aside>

    <div class="range-main pa-4">
      <v-select
        v-if="compactPresets"
        aria-label="Quick range"
        bg-color="surface"
        class="range-preset-select mb-3"
        density="compact"
        :disabled="disabled"
        hide-details
        :items="QUICK_RANGES"
        label="Quick range"
        :model-value="preset"
        variant="outlined"
        @update:model-value="emit('preset', $event as QuickRange)"
      />

      <div class="range-date-fields mb-3">
        <v-text-field
          aria-label="Start date"
          bg-color="surface"
          class="range-date-field"
          density="compact"
          :disabled="disabled"
          :error-messages="dateError('start')"
          :hide-details="!dateError('start') && !dateHint('start')"
          :hint="dateHint('start')"
          label="Start date"
          :model-value="formatDateDisplay(start.date)"
          :persistent-hint="Boolean(dateHint('start'))"
          variant="outlined"
          @blur="emit('commit-dates')"
          @focus="activate('start', $event)"
          @keydown.enter.prevent.stop="emit('confirm')"
          @keydown.esc.prevent.stop="emit('cancel')"
          @update:model-value="updateDate('start', $event)"
        />

        <span aria-hidden="true" class="range-date-arrow text-medium-emphasis">→</span>

        <v-text-field
          aria-label="End date"
          bg-color="surface"
          class="range-date-field"
          density="compact"
          :disabled="disabled"
          :error-messages="dateError('end')"
          :hide-details="!dateError('end') && !dateHint('end')"
          :hint="dateHint('end')"
          label="End date"
          :model-value="formatDateDisplay(end.date)"
          :persistent-hint="Boolean(dateHint('end'))"
          variant="outlined"
          @blur="emit('commit-dates')"
          @focus="activate('end', $event)"
          @keydown.enter.prevent.stop="emit('confirm')"
          @keydown.esc.prevent.stop="emit('cancel')"
          @update:model-value="updateDate('end', $event)"
        />
      </div>

      <DateRangeCalendar
        :default-date="currentDate"
        :disabled="disabled"
        :start="calendarStart"
        :stop="calendarStop"
        @select="(first, second) => emit('calendar-select', first, second)"
      />

      <div class="range-time-rows d-flex flex-column ga-4">
        <RangeTimeRow
          ref="startRow"
          :disabled="disabled"
          :error="timeError('start')"
          :hour-format="hourFormat"
          label="Start time"
          :point="start"
          @cancel="emit('cancel')"
          @confirm="emit('confirm')"
          @part-change="(field: keyof TimePoint, value: string) => emit('point-change', 'start', field, value)"
        />

        <RangeTimeRow
          ref="endRow"
          :disabled="disabled"
          :error="timeError('end')"
          :hour-format="hourFormat"
          label="End time"
          :point="end"
          @cancel="emit('cancel')"
          @confirm="emit('confirm')"
          @part-change="(field: keyof TimePoint, value: string) => emit('point-change', 'end', field, value)"
        />

        <div class="range-timezone">
          <div class="text-body-small text-medium-emphasis mb-1">Time zone · Fixed offset</div>

          <v-select
            aria-label="Time zone fixed offset"
            bg-color="surface"
            class="font-weight-medium"
            density="compact"
            :disabled="disabled"
            hide-details
            :items="offsets"
            :model-value="offset"
            variant="outlined"
            @update:model-value="emit('offset', Number($event))"
          />
        </div>
      </div>

      <div v-if="rangeError" class="range-general-error text-error text-body-small mt-2" role="alert">{{ rangeError }}</div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import {
    formatRangeDate, type HourFormat, offsetLabel, parseDateInput, pointError, pointFromUtc,
    QUICK_RANGES, type QuickRange, type TimePoint,
  } from './fixedOffsetRange'

  const props = defineProps<{
    start: TimePoint
    end: TimePoint
    offset: number
    hourFormat: HourFormat
    preset: QuickRange
    activeEndpoint: 'start' | 'end'
    startDateTouched: boolean
    endDateTouched: boolean
    disabled?: boolean
    error?: string
  }>()

  const emit = defineEmits<{
    'point-change': [endpoint: 'start' | 'end', field: keyof TimePoint, value: string]
    'activate': [endpoint: 'start' | 'end']
    'calendar-select': [start: string, stop: string]
    'commit-dates': []
    'preset': [preset: QuickRange]
    'offset': [offset: number]
    'confirm': []
    'cancel': []
  }>()

  const container = ref<HTMLElement>()
  const panelWidth = ref(Number.POSITIVE_INFINITY)
  const startRow = ref<{ focusHour: () => void } | null>(null)
  const endRow = ref<{ focusHour: () => void } | null>(null)
  const today = new Date().toISOString()
  const currentDate = computed(() => pointFromUtc(today, props.offset).date)
  const offsets = Array.from({ length: 105 }, (_, index) => ({ title: offsetLabel(-720 + index * 15), value: -720 + index * 15 }))
  // On narrow panels (< 680px, including 1366px split view), use a compact preset select
  // so presets do not push the calendar, time controls and Execute below the fold.
  const compactPresets = computed(() => panelWidth.value < 680)
  const parsedStartDate = computed(() => parseDateInput(props.start.date) ?? '')
  const parsedEndDate = computed(() => parseDateInput(props.end.date) ?? '')
  const calendarStart = computed(() => {
    if (parsedStartDate.value && parsedEndDate.value) {
      return parsedStartDate.value <= parsedEndDate.value ? parsedStartDate.value : ''
    }
    return parsedStartDate.value
  })
  const calendarStop = computed(() => {
    if (parsedStartDate.value && parsedEndDate.value && parsedStartDate.value <= parsedEndDate.value) {
      return parsedEndDate.value
    }
    return ''
  })

  const rangeError = computed(() => {
    if (!props.error) return ''
    if (dateError('start') || dateError('end') || timeError('start') || timeError('end')) return ''
    return props.error
  })

  let resizeObserver: ResizeObserver | undefined
  onMounted(() => {
    if (!container.value || typeof ResizeObserver === 'undefined') return
    resizeObserver = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) {
        panelWidth.value = entry.contentRect.width
      }
    })
    resizeObserver.observe(container.value)
  })
  onBeforeUnmount(() => resizeObserver?.disconnect())

  defineExpose({ focusHour: (endpoint: 'start' | 'end') => (endpoint === 'start' ? startRow : endRow).value?.focusHour() })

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
    if (endpoint === 'end' && !props.endDateTouched && parsedStartDate.value && !props.end.date.trim()) {
      return 'Select an end date'
    }
    return ''
  }

  function timeError (endpoint: 'start' | 'end'): string | undefined {
    if (!props.error || !parseDateInput(point(endpoint).date)) return undefined
    return pointError(point(endpoint), props.hourFormat) || undefined
  }

  function activate (endpoint: 'start' | 'end', event: FocusEvent): void {
    emit('activate', endpoint)
    const target = event.target as HTMLInputElement | null
    target?.select?.()
  }

  function updateDate (endpoint: 'start' | 'end', value: string | null = ''): void {
    const text = value || ''
    emit('point-change', endpoint, 'date', parseDateInput(text) || text)
  }
</script>

<style scoped>
.range-form {
  display: grid;
  grid-template-columns: 184px minmax(0, 1fr);
}

.range-form-narrow {
  grid-template-columns: minmax(0, 1fr);
}

.range-sidebar {
  background: rgba(var(--v-theme-on-surface), 0.03);
  border-right: 1px solid var(--range-border);
}

.range-preset {
  flex: 0 0 auto;
  justify-content: flex-start;
  text-align: left;
  padding: 0 12px;
  color: rgb(var(--v-theme-on-surface));
  letter-spacing: normal;
  box-shadow: none;
}

.range-preset :deep(.v-btn__content) {
  display: flex;
  width: 100%;
  justify-content: space-between;
  align-items: center;
}

.range-preset:hover {
  background: rgba(var(--v-theme-on-surface), 0.04);
}

.range-preset.selected {
  background: var(--range-tint);
  color: var(--range-strong);
  font-weight: 600;
}

.range-main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(260px, 0.9fr);
  column-gap: 28px;
  min-width: 0;
}

.range-preset-select,
.range-general-error {
  grid-column: 1 / -1;
}

.range-date-fields {
  grid-column: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 24px minmax(0, 1fr);
  align-items: start;
}

.range-date-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 40px;
}

.range-main > :deep(.date-range-calendar) {
  grid-column: 1;
}

.range-time-rows {
  grid-column: 2;
  grid-row: 1 / span 3;
  min-width: 0;
}

.range-time-rows :deep(.range-time-row) {
  grid-template-columns: 1fr;
  gap: 6px;
}

.range-timezone {
  max-width: 240px;
}

@container (max-width: 960px) {
  .range-main {
    grid-template-columns: minmax(0, 1fr);
  }

  .range-time-rows {
    grid-column: 1;
    grid-row: auto;
    margin-top: 12px;
  }
}

@container (max-width: 420px) {
  .range-date-fields {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 8px;
  }

  .range-date-arrow {
    display: none;
  }
}
</style>
