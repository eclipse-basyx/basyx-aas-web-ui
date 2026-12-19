<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <v-sheet class="date-time-range" @keydown.esc.prevent="cancel">
    <div class="range-summary-line d-flex align-center flex-wrap ga-1 px-3 py-2 bg-cardHeader">
      <v-sheet class="flex-grow-1 text-break" color="transparent" width="160">
        <div class="range-summary-label text-title-small">{{ label }}</div>

        <div
          aria-live="polite"
          class="range-summary-value text-body-small"
          :class="summaryToneClass"
          role="status"
        >
          {{ summaryText }}
        </div>
      </v-sheet>

      <v-select
        v-model:focused="offsetFocused"
        aria-label="Time zone fixed offset"
        class="flex-grow-0"
        density="compact"
        :disabled="disabled"
        hide-details
        :items="offsets"
        menu-icon=""
        :model-value="offset"
        variant="plain"
        width="auto"
        @update:model-value="changeOffset"
      >
        <template #selection="{ item }">
          <v-chip
            append-icon="mdi-menu-down"
            border
            class="mb-2 text-body-small font-weight-medium cursor-pointer"
            :class="offsetFocused ? 'border-opacity-100' : 'border-opacity-0'"
            label
            size="small"
          >{{ item.title }}</v-chip>
        </template>
      </v-select>
    </div>

    <v-divider />

    <div
      :aria-label="`Select ${label}`"
      class="date-time-picker"
      role="region"
    >
      <DateTimeRangeForm
        ref="form"
        :can-subtract-hour="Boolean(hourBeforeEnd)"
        :can-use-now="offset !== 'mixed'"
        :disabled="disabled"
        :error="error"
        :points="points"
        :preset="preset"
        :timespan="timespan"
        @confirm="confirm"
        @edit="editTime"
        @preset="selectPreset"
        @shortcut="applyShortcut"
      >
        <v-menu
          v-model="calendarOpen"
          :close-on-content-click="false"
          :disabled="disabled"
          location="bottom start"
          width="344"
          @keydown.esc="cancel"
        >
          <template #activator="{ props: menuProps }">
            <v-text-field
              v-bind="menuProps"
              aria-label="Date range"
              class="range-date-field"
              clearable
              density="compact"
              :disabled="disabled"
              :error-messages="dateError"
              :hide-details="!dateError && !dateHint"
              :hint="dateHint"
              label="Date range"
              :model-value="typedDates ?? dateText"
              persistent-clear
              persistent-hint
              placeholder="YYYY-MM-DD / YYYY-MM-DD"
              prepend-inner-icon="mdi-calendar-range"
              variant="outlined"
              @blur="typedDates = null"
              @keydown.enter.prevent.stop="confirm"
              @update:model-value="editDates"
            />
          </template>

          <v-sheet border rounded="lg" width="344">
            <div class="d-flex align-center justify-space-between bg-cardHeader ps-3 pe-1 py-1">
              <span class="text-title-small">{{ calendarStart && !calendarStop ? 'Select an end date' : 'Select a start date' }}</span>

              <v-btn
                aria-label="Close calendar"
                icon="mdi-close"
                size="small"
                variant="text"
                @click="calendarOpen = false"
              />
            </div>

            <v-divider />

            <DateRangeCalendar
              :default-date="parseDateInput(points.end.date) || currentDate"
              :disabled="disabled"
              :start="calendarStart"
              :stop="calendarStop"
              @select="selectCalendarRange"
            />
          </v-sheet>
        </v-menu>
      </DateTimeRangeForm>
    </div>
  </v-sheet>
</template>

<script lang="ts" setup>
  import type { DateTimeRangeDraft, DateTimeRangeRollback } from '@/store/OperationInputStore'
  import {
    blankPoint, type DisplayOffset, displayOffset, displayPoint, type Endpoint, fitsOffset, formatTime, hasZone,
    parseBound, type RangePoint, serializePoint, validDateTimeRange, validTime, withOffset,
  } from './dateTimeRange'
  import {
    formatRangeDate, isUnselectedTime, offsetLabel, parseDateInput, type QuickRange,
    quickRecordRange, type RecordRange, subMillisecondDigits,
  } from './fixedOffsetRange'

  export type PickerDraftEvent = Pick<DateTimeRangeDraft, 'min' | 'max' | 'mode' | 'editState'>

  const props = withDefaults(defineProps<{
    startValue: string
    endValue: string
    label?: string
    disabled?: boolean
    initialOffset?: number
    savedDraft?: DateTimeRangeDraft
    timespan?: boolean
  }>(), { label: 'Date range', disabled: false, timespan: false })

  const emit = defineEmits<{
    'update-range': [range: RecordRange]
    'editing': [editing: boolean]
    'draft-change': [draft: PickerDraftEvent]
  }>()

  const calendarOpen = ref(false)
  const offsetFocused = ref(false)
  const typedDates = ref<string | null>(null)
  const form = ref<{ focusEnd: () => void } | null>(null)
  const fallback = props.initialOffset ?? -new Date().getTimezoneOffset()
  const offset = ref<DisplayOffset>(displayOffset(props.startValue, props.endValue, fallback, props.timespan))
  const zones = Array.from({ length: 105 }, (_, index) => ({ title: offsetLabel(-720 + index * 15), value: -720 + index * 15 }))
  const offsets = computed(() => [
    ...(offset.value === 'mixed' ? [{ title: 'Mixed offsets', value: 'mixed' as const }] : []),
    ...(props.timespan ? [] : [{ title: 'No offset', value: 'none' as const }]),
    ...zones,
  ])
  const preset = ref<QuickRange>('Custom range')
  const points = reactive({ start: blankPoint('start'), end: blankPoint('end') })
  let rollback: DateTimeRangeRollback | null = null
  let lastApplied = ''

  const minutes = computed(() => typeof offset.value === 'number' ? offset.value : fallback)
  const currentDate = computed(() => displayPoint(new Date().toISOString(), 'start', minutes.value).date)
  const calendarStart = computed(() => parseDateInput(points.start.date) ?? '')
  const calendarStop = computed(() => {
    const end = parseDateInput(points.end.date)
    return calendarStart.value && end && calendarStart.value <= end ? end : ''
  })

  const dateText = computed(() => {
    const { start, end } = points
    if (start.date === '/' && !end.date) return '/'
    return start.date || end.date ? (start.date + ' / ' + end.date).trim() : ''
  })
  const dateError = computed(() => Object.values(points).some(point => point.date && !parseDateInput(point.date))
    ? 'Enter a valid date range, e.g. 2026-11-19 / 2026-11-25.'
    : '')
  const dateHint = computed(() => {
    if (!props.timespan || dateError.value) return ''
    if (points.start.date && !points.end.date) return 'Select an end date'
    if (points.end.date && !points.start.date) return 'Select a start date'
    return ''
  })
  const incompleteField = computed(() => Object.values(points).some(point =>
    point.date && !validTime(point.time)) || Boolean(dateError.value))
  const draft = computed(() => ({
    start: serializePoint(points.start, offset.value),
    end: serializePoint(points.end, offset.value),
  }))
  const hourBeforeEnd = computed(() => {
    if (offset.value === 'mixed' || !validTime(points.end.time)) return null
    const end = parseBound(draft.value.end)
    if (!end) return null
    const tail = subMillisecondDigits(draft.value.end)
    const suffix = offset.value === 'none' ? '' : 'Z'
    const instant = new Date(end.getTime() - 3_600_000).toISOString().slice(0, -1) + tail + suffix
    if (!validDateTimeRange(instant, draft.value.end, props.timespan)) return null
    const point = displayPoint(instant, 'start', offset.value)
    return parseDateInput(point.date) && validTime(point.time) ? point : null
  })

  const error = computed(() => {
    if (incompleteField.value) return ''
    if (offset.value === 'mixed' && Object.values(points).some(point => point.date && !point.original)) {
      return 'Select an offset for the edited range.'
    }
    const { start, end } = draft.value
    if ((start && !parseBound(start)) || (end && !parseBound(end))) return 'The UTC timestamp must fall within years 0001–9999.'
    if (props.timespan && (!start || !end)) return ''
    if (props.timespan && (!hasZone(start) || !hasZone(end))) return 'Timespan requires an explicit UTC offset.'
    if (props.timespan && (isUnselectedTime(start, 'start') || isUnselectedTime(end, 'end'))) return 'Select non-placeholder dates.'
    return validDateTimeRange(start, end, props.timespan) ? '' : 'Start must be on or before end.'
  })
  const incomplete = computed(() => Boolean(incompleteField.value || error.value
    || (props.timespan && (!draft.value.start || !draft.value.end))))
  const summaryText = computed(() => {
    const noun = props.timespan ? 'timespan' : 'range'
    if (error.value || incompleteField.value) return 'Invalid ' + noun
    if (!points.start.date && !points.end.date) return props.timespan ? 'No timespan selected' : 'Unbounded range'
    if (incomplete.value) return points.start.date ? 'Incomplete timespan — select an end date' : 'Incomplete timespan — select a start date'
    const label = (point: RangePoint) => point.date ? formatRangeDate(point.date) + ', ' + formatTime(point.time) : 'Unbounded'
    if (offset.value === 'mixed') return (draft.value.start || 'Unbounded') + ' → ' + (draft.value.end || 'Unbounded')
    return label(points.start) + ' → ' + label(points.end)
  })
  const summaryToneClass = computed(() => error.value || incompleteField.value ? 'text-error' : (incomplete.value ? 'text-medium-emphasis' : ''))

  watch(() => [props.startValue, props.endValue], () => {
    if (JSON.stringify([props.startValue, props.endValue]) === lastApplied) return
    const state = props.savedDraft?.editState
    if (state) {
      points.start = { ...state.start }
      points.end = { ...state.end }
      offset.value = state.offset
      preset.value = state.preset
      rollback = state.rollback
      return
    }
    restore(props.startValue, props.endValue)
    rollback = null
  }, { immediate: true })

  watch(incomplete, value => emit('editing', value), { immediate: true })
  watch(() => props.disabled, disabled => {
    if (disabled) {
      calendarOpen.value = false
      rollback = null
    }
  })

  function restore (start: string, end: string): void {
    typedDates.value = null
    if (props.timespan && (isUnselectedTime(start, 'start') || isUnselectedTime(end, 'end'))) {
      start = end = ''
    }
    points.start = displayPoint(start, 'start', offset.value)
    points.end = displayPoint(end, 'end', offset.value)
  }

  function beginEdit (): void {
    rollback ??= { start: props.startValue, end: props.endValue, offset: offset.value, preset: preset.value }
  }

  function publish (): void {
    if (incomplete.value) {
      emit('draft-change', {
        min: null, max: null, mode: 'editing',
        editState: { start: { ...points.start }, end: { ...points.end }, offset: offset.value, preset: preset.value, rollback },
      })
      return
    }
    const range = draft.value
    lastApplied = JSON.stringify([range.start, range.end])
    emit('update-range', range)
  }

  function editDates (text: string | null): void {
    if (props.disabled) return
    calendarOpen.value = false
    if (!text?.trim()) {
      clearDraft()
      return
    }
    beginEdit()
    preset.value = 'Custom range'
    // Keep the text untouched while typing. Update both bounds in one operation.
    typedDates.value = text
    const slash = text.indexOf('/')
    const start = slash === -1 || text.trim() === '/' ? text : text.slice(0, slash)
    const end = slash === -1 ? '' : text.slice(slash + 1)
    function setDate (endpoint: Endpoint, value: string): void {
      const date = parseDateInput(value) ?? value.trim()
      if (points[endpoint].date === date) return
      points[endpoint] = { date, time: points[endpoint].time }
    }
    setDate('start', start)
    setDate('end', end)
    publish()
  }

  function editTime (endpoint: Endpoint, time: string): void {
    if (props.disabled || points[endpoint].time === time) return
    beginEdit()
    preset.value = 'Custom range'
    points[endpoint] = { date: points[endpoint].date, time }
    publish()
  }

  function applyShortcut (endpoint: Endpoint): void {
    if (props.disabled || offset.value === 'mixed') return
    const point = endpoint === 'start' ? hourBeforeEnd.value : displayPoint(new Date().toISOString(), 'end', minutes.value)
    if (!point) return
    beginEdit()
    typedDates.value = null
    preset.value = 'Custom range'
    points[endpoint] = endpoint === 'start' ? point : { date: point.date, time: point.time }
    publish()
  }

  async function selectCalendarRange (firstDate: string, secondDate: string): Promise<void> {
    if (props.disabled) return
    beginEdit()
    preset.value = 'Custom range'
    typedDates.value = null
    // When Now supplied only the end, the next calendar click fills the missing start.
    const keepEnd = !points.start.date && parseDateInput(points.end.date) && !secondDate
    points.start = { ...blankPoint('start'), date: firstDate }
    if (!keepEnd) points.end = { ...blankPoint('end'), date: secondDate }
    publish()
    if (!points.end.date) return
    calendarOpen.value = false
    await nextTick()
    form.value?.focusEnd()
  }

  function selectPreset (value: QuickRange): void {
    if (props.disabled) return
    beginEdit()
    typedDates.value = null
    preset.value = value
    const range = quickRecordRange(value, minutes.value)
    if (!range) return
    if (offset.value === 'mixed') offset.value = minutes.value
    for (const endpoint of ['start', 'end'] as const) {
      const { date, time } = displayPoint(range[endpoint], endpoint, minutes.value)
      points[endpoint] = { date, time }
    }
    publish()
  }

  function changeOffset (value: DisplayOffset): void {
    if (props.disabled || value === offset.value || value === 'mixed') return
    const prior = draft.value
    if (typeof value === 'number' && !fitsOffset(Object.values(prior).filter(raw => hasZone(raw)), value)) return
    beginEdit()
    offset.value = value
    if (['Today', 'Yesterday', 'This month', 'Last month'].includes(preset.value)) {
      selectPreset(preset.value)
      return
    }
    for (const endpoint of ['start', 'end'] as const) {
      const point = points[endpoint]
      if (!point.date || !parseDateInput(point.date) || !validTime(point.time)) continue
      points[endpoint] = withOffset(point, prior[endpoint], endpoint, value)
    }
    publish()
  }

  function confirm (): void {
    typedDates.value = null
    calendarOpen.value = false
    if (!incomplete.value) rollback = null
  }

  function cancel (): void {
    calendarOpen.value = false
    if (!rollback) return
    const { start, end, offset: previousOffset, preset: previousPreset } = rollback
    rollback = null
    offset.value = previousOffset
    preset.value = previousPreset
    restore(start, end)
    lastApplied = JSON.stringify([start, end])
    emit('update-range', { start, end })
  }

  function clearDraft (): void {
    if (props.disabled) return
    beginEdit()
    restore('', '')
    preset.value = 'Custom range'
    if (props.timespan) emit('draft-change', { min: null, max: null, mode: 'cleared' })
    else publish()
  }
</script>
