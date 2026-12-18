<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div class="date-range-calendar" :class="{ 'range-primary-adjusted': adjusted }">
    <v-date-picker
      v-model:month="displayedMonth"
      v-model:year="displayedYear"
      bg-color="surface"
      class="timespan-date-picker"
      :disabled="disabled"
      elevation="0"
      hide-header
      max-width="100%"
      :model-value="pickerModel"
      multiple="range"
      show-adjacent-months
      width="100%"
      @update:model-value="handleModelUpdate"
    />
  </div>
</template>

<script lang="ts" setup>
  import { useTheme } from 'vuetify'
  import { calendarDateKey, parseCalendarDate } from './timeRange'
  import { readablePrimaryColor } from './timespan'

  const props = defineProps<{
    start: string
    stop: string
    defaultDate?: string
    disabled?: boolean
  }>()
  const emit = defineEmits<{
    select: [start: string, stop: string]
  }>()

  const theme = useTheme()
  const adjusted = computed(() => readablePrimaryColor(theme.current.value.colors.primary, theme.current.value.dark) !== 'primary')
  const initialDate = parseCalendarDate(props.start) || parseCalendarDate(props.defaultDate || '') || new Date()
  const displayedMonth = ref(initialDate.getMonth())
  const displayedYear = ref(initialDate.getFullYear())

  const pickerModel = computed<Date[]>(() => {
    const startDate = parseCalendarDate(props.start)
    const stopDate = parseCalendarDate(props.stop)
    if (startDate && stopDate) {
      return startDate.getTime() <= stopDate.getTime() ? [startDate, stopDate] : [stopDate, startDate]
    }
    return startDate ? [startDate] : (stopDate ? [stopDate] : [])
  })

  watch(() => [props.start, props.stop, props.defaultDate], (values, previous) => {
    const changed = values[0] === previous[0] ? values[1] : values[0]
    const target = parseCalendarDate(changed || '')
      || parseCalendarDate(values[0] || '')
      || parseCalendarDate(props.defaultDate || '')
      || new Date()
    displayedMonth.value = target.getMonth()
    displayedYear.value = target.getFullYear()
  })

  function toDateKey (value: unknown): string | null {
    if (value instanceof Date && Number.isFinite(value.getTime())) {
      return calendarDateKey(value)
    }
    if (typeof value === 'string') {
      const parsed = parseCalendarDate(value.slice(0, 10))
      return parsed ? calendarDateKey(parsed) : null
    }
    return null
  }

  function handleModelUpdate (value: unknown): void {
    if (props.disabled) return
    const items = Array.isArray(value) ? value : (value ? [value] : [])
    const keys = items
      .map(item => toDateKey(item))
      .filter((key): key is string => key !== null)

    if (keys.length === 0) {
      // Vuetify's range picker emits [] when clicking the already-selected single start day.
      // Treat that second click as a same-day range instead of clearing the start date.
      if (props.start && !props.stop) {
        emit('select', props.start, props.start)
      } else {
        emit('select', '', '')
      }
      return
    }
    if (keys.length === 1) {
      emit('select', keys[0]!, '')
      return
    }
    const ordered = [keys[0]!, keys.at(-1)!].toSorted()
    emit('select', ordered[0]!, ordered[1]!)
  }
</script>

<style scoped>
.date-range-calendar {
  --range-strong: rgb(var(--v-theme-primary));
  --range-on-strong: rgb(var(--v-theme-buttonText));
}

.range-primary-adjusted {
  --range-strong: color-mix(in srgb, rgb(var(--v-theme-primary)) 55%, rgb(var(--v-theme-on-surface)));
  --range-on-strong: rgb(var(--v-theme-surface));
}

.timespan-date-picker :deep(.v-date-picker-month) {
  padding-inline: 4px;
}

.timespan-date-picker :deep(.v-date-picker-month__days) {
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.timespan-date-picker :deep(.v-date-picker-month__day--selected .v-btn),
.timespan-date-picker :deep(.v-date-picker-month__day--range-start .v-btn),
.timespan-date-picker :deep(.v-date-picker-month__day--range-end .v-btn) {
  background-color: var(--range-strong, rgb(var(--v-theme-primary)));
  color: var(--range-on-strong, rgb(var(--v-theme-on-primary)));
}

.timespan-date-picker :deep(.v-date-picker-month__day--range-middle .v-btn) {
  background-color: transparent;
  color: rgb(var(--v-theme-on-surface));
}

.timespan-date-picker :deep(.v-date-picker-month__range-bg--range) {
  background-color: var(--range-tint, rgba(var(--v-theme-primary), 0.14));
}

.timespan-date-picker :deep(.v-date-picker-controls .v-btn) {
  color: var(--range-strong, rgb(var(--v-theme-on-surface)));
}
</style>
