<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <v-sheet border class="read-records-range mb-3" :class="{ 'range-primary-adjusted': accentColor !== 'primary' }" rounded="lg">
    <div class="range-summary-line d-flex flex-wrap align-center justify-space-between ga-2 px-4 py-2 bg-cardHeader">
      <div class="range-summary-content">
        <div class="range-summary-label text-title-small">{{ label }}</div>

        <div
          aria-live="polite"
          class="range-summary-value text-body-small"
          :class="summaryToneClass"
          role="status"
        >
          {{ summaryText }}
        </div>
      </div>

      <v-btn
        class="range-clear"
        :color="accentColor"
        :disabled="disabled"
        rounded="lg"
        size="small"
        variant="outlined"
        @click="clearDraft"
      >Clear range</v-btn>
    </div>

    <v-divider />

    <div
      :aria-label="`Select ${label}`"
      class="read-records-picker"
      role="region"
      @keydown.esc.prevent="cancel"
    >
      <ReadRecordsRangeForm
        ref="form"
        :active-endpoint="activeEndpoint"
        :disabled="disabled"
        :end="draftEnd"
        :end-date-touched="endDateTouched"
        :error="visibleError"
        :hour-format="hourFormat"
        :offset="draftOffset"
        :preset="draftPreset"
        :start="draftStart"
        :start-date-touched="startDateTouched"
        @activate="activateEndpoint"
        @calendar-select="selectCalendarRange"
        @cancel="cancel"
        @commit-dates="commitDateFields"
        @confirm="apply"
        @offset="changeOffset"
        @point-change="updatePart"
        @preset="selectPreset"
      />
    </div>
  </v-sheet>
</template>

<script lang="ts" setup>
  import type { TimespanDraft, TimespanDraftMode, TimespanEditState, TimespanRollback } from '@/store/OperationInputStore'
  import { useTheme } from 'vuetify'
  import {
    emptyTimePoint, formatRangeTimestamp, isUnselectedTime, offsetLabel,
    parseDateInput, parseTimespanTimestamp, pointError, pointFromUtc, pointToUtc,
    type QuickRange, quickRecordRange, type RecordRange, recordRangeValid, type TimePoint, validOffset,
  } from './fixedOffsetRange'
  import { readablePrimaryColor } from './timespan'

  export type PickerDraftEvent = {
    min: string | null
    max: string | null
    mode: TimespanDraftMode
    editState?: TimespanEditState
  }

  const props = withDefaults(defineProps<{
    startValue: string
    endValue: string
    label?: string
    disabled?: boolean
    initialOffset?: number
    savedDraft?: TimespanDraft
  }>(), { label: 'Time range', disabled: false })

  const emit = defineEmits<{
    'update-range': [range: RecordRange]
    'editing': [editing: boolean]
    'draft-change': [draft: PickerDraftEvent]
  }>()

  const theme = useTheme()
  const isDark = computed(() => Boolean(theme?.global?.current?.value?.dark))
  const accentColor = computed(() => readablePrimaryColor(theme?.current?.value?.colors?.primary, isDark.value))
  const hourFormat = '24'
  const browserOffset = props.initialOffset ?? -new Date().getTimezoneOffset()
  const appliedOffset = ref(validOffset(browserOffset) ? browserOffset : 0)
  const draftOffset = ref(appliedOffset.value)
  const appliedPreset = ref<QuickRange>('Custom range')
  const draftPreset = ref<QuickRange>('Custom range')
  const mode = ref<TimespanDraftMode>('valid')
  const startDateTouched = ref(false)
  const endDateTouched = ref(false)
  const startTimeTouched = ref(false)
  const endTimeTouched = ref(false)
  const timeTouched = ref(false)
  const draftStart = ref<TimePoint>(emptyTimePoint(false, hourFormat))
  const draftEnd = ref<TimePoint>(emptyTimePoint(true, hourFormat))
  const activeEndpoint = ref<'start' | 'end'>('end')
  const form = ref<{ focusHour: (endpoint: 'start' | 'end') => void } | null>(null)
  let lastAppliedKey = ''
  let cancelSnapshot: TimespanRollback | null = null
  let hydrating = false

  const draftError = computed(() => {
    const startErr = pointError(draftStart.value, hourFormat)
    const endErr = pointError(draftEnd.value, hourFormat)
    if (startErr) return `Start: ${startErr}`
    if (endErr) return `End: ${endErr}`
    if (!validOffset(draftOffset.value)) return 'Select a valid fixed offset.'
    let startUtc: string
    let endUtc: string
    try {
      startUtc = pointToUtc(draftStart.value, draftOffset.value, hourFormat)
      endUtc = pointToUtc(draftEnd.value, draftOffset.value, hourFormat)
    } catch {
      return 'The UTC timestamps must fall within years 0001–9999.'
    }
    if (Date.parse(startUtc) > Date.parse(endUtc)) {
      return 'Start must be on or before end.'
    }
    return null
  })

  const draftRange = computed<RecordRange | null>(() => {
    if (mode.value === 'cleared' || draftError.value) return null
    const startUtc = pointToUtc(draftStart.value, draftOffset.value, hourFormat)
    const endUtc = pointToUtc(draftEnd.value, draftOffset.value, hourFormat)
    return recordRangeValid(startUtc, endUtc) ? { start: startUtc, end: endUtc } : null
  })

  const visibleError = computed(() => {
    if (mode.value === 'cleared') return undefined
    const waitingForEnd = Boolean(parseDateInput(draftStart.value.date)) && !draftEnd.value.date.trim() && !endDateTouched.value
    const waitingForStart = Boolean(parseDateInput(draftEnd.value.date)) && !draftStart.value.date.trim() && !startDateTouched.value
    if (waitingForEnd || waitingForStart) return undefined
    if (!startDateTouched.value && !endDateTouched.value && !timeTouched.value) return undefined
    return draftError.value || undefined
  })

  const isIncomplete = computed(() => mode.value === 'cleared' || !draftRange.value)

  const summaryText = computed(() => {
    if (mode.value === 'cleared' || (!draftStart.value.date.trim() && !draftEnd.value.date.trim())) {
      return 'No timespan selected'
    }
    if (draftRange.value) {
      return `${formatRangeTimestamp(draftRange.value.start, draftOffset.value, hourFormat)} → ${formatRangeTimestamp(draftRange.value.end, draftOffset.value, hourFormat)} (${offsetLabel(draftOffset.value)})`
    }
    if (parseDateInput(draftStart.value.date) && !draftEnd.value.date.trim() && !endDateTouched.value) {
      return 'Incomplete timespan — select an end date'
    }
    return visibleError.value ? `Invalid timespan — ${visibleError.value}` : 'Incomplete timespan'
  })

  const summaryToneClass = computed(() => {
    if (draftRange.value) return ''
    if (visibleError.value) return 'text-error'
    return 'text-medium-emphasis'
  })

  watch(() => [props.startValue, props.endValue], values => {
    const key = JSON.stringify(values)
    if (key === lastAppliedKey) return
    if (props.savedDraft?.mode === 'editing' && props.savedDraft.editState) {
      hydrateFromEditState(props.savedDraft.editState)
      return
    }
    if (props.savedDraft?.mode === 'cleared') {
      hydrateCleared()
      return
    }
    appliedPreset.value = 'Custom range'
    cancelSnapshot = null
    loadDraft()
  }, { immediate: true })

  watch([draftRange, draftOffset, draftPreset, mode, draftStart, draftEnd, startDateTouched, endDateTouched], () => {
    if (hydrating || props.disabled) return
    if (mode.value === 'editing' && draftRange.value) {
      saveRange(draftRange.value)
      return
    }
    if (mode.value === 'cleared' || mode.value === 'editing') {
      emitDraftSnapshot()
    }
  }, { deep: true, flush: 'sync' })

  watch(isIncomplete, value => emit('editing', value), { immediate: true })

  watch(() => props.disabled, value => {
    if (value) {
      cancelSnapshot = null
      loadDraft()
    }
  })

  function currentEditState (): TimespanEditState {
    return {
      start: { ...draftStart.value },
      end: { ...draftEnd.value },
      offset: draftOffset.value,
      preset: draftPreset.value,
      activeEndpoint: activeEndpoint.value,
      startDateTouched: startDateTouched.value,
      endDateTouched: endDateTouched.value,
      startTimeTouched: startTimeTouched.value,
      endTimeTouched: endTimeTouched.value,
      rollback: cancelSnapshot ? { ...cancelSnapshot } : null,
    }
  }

  function emitDraftSnapshot (): void {
    emit('draft-change', {
      min: mode.value === 'valid' && draftRange.value ? draftRange.value.start : null,
      max: mode.value === 'valid' && draftRange.value ? draftRange.value.end : null,
      mode: mode.value,
      editState: mode.value === 'editing' ? currentEditState() : undefined,
    })
  }

  function hydrateFromEditState (state: TimespanEditState): void {
    hydrating = true
    draftStart.value = { ...state.start }
    draftEnd.value = { ...state.end }
    draftOffset.value = state.offset
    draftPreset.value = state.preset
    activeEndpoint.value = state.activeEndpoint
    startDateTouched.value = state.startDateTouched
    endDateTouched.value = state.endDateTouched
    startTimeTouched.value = state.startTimeTouched
    endTimeTouched.value = state.endTimeTouched
    timeTouched.value = state.startTimeTouched || state.endTimeTouched
    cancelSnapshot = state.rollback ? { ...state.rollback } : null
    mode.value = 'editing'
    nextTick(() => {
      hydrating = false
    })
  }

  function hydrateCleared (): void {
    hydrating = true
    draftStart.value = emptyTimePoint(false, hourFormat)
    draftEnd.value = emptyTimePoint(true, hourFormat)
    draftPreset.value = 'Custom range'
    activeEndpoint.value = 'start'
    startDateTouched.value = false
    endDateTouched.value = false
    startTimeTouched.value = false
    endTimeTouched.value = false
    timeTouched.value = false
    mode.value = 'cleared'
    nextTick(() => {
      hydrating = false
    })
  }

  function storedBoundToPoint (raw: string, endpoint: 'start' | 'end'): { point: TimePoint, invalid: boolean } {
    if (!raw || isUnselectedTime(raw, endpoint)) {
      return { point: emptyTimePoint(endpoint === 'end', hourFormat), invalid: false }
    }
    if (parseTimespanTimestamp(raw)) {
      return { point: pointFromUtc(raw, appliedOffset.value, hourFormat), invalid: false }
    }
    // Preserve an invalid stored calendar date (e.g. 2026-02-29T00:00:00Z) visibly as an error
    // instead of silently normalizing it to March 1.
    const datePart = /^\d{4}-\d{2}-\d{2}/.exec(raw.trim())?.[0] ?? raw.trim()
    return {
      point: { ...emptyTimePoint(endpoint === 'end', hourFormat), date: datePart },
      invalid: true,
    }
  }

  function loadDraft (range?: RecordRange): void {
    hydrating = true
    const savedRange = range ?? { start: props.startValue, end: props.endValue }
    draftOffset.value = appliedOffset.value
    draftPreset.value = appliedPreset.value
    startTimeTouched.value = false
    endTimeTouched.value = false
    timeTouched.value = false

    const hasValidRange = recordRangeValid(savedRange.start, savedRange.end)
    if (hasValidRange) {
      draftStart.value = pointFromUtc(savedRange.start, appliedOffset.value, hourFormat)
      draftEnd.value = pointFromUtc(savedRange.end, appliedOffset.value, hourFormat)
      startDateTouched.value = false
      endDateTouched.value = false
      activeEndpoint.value = 'end'
      mode.value = 'valid'
    } else {
      const startLoaded = storedBoundToPoint(savedRange.start, 'start')
      const endLoaded = storedBoundToPoint(savedRange.end, 'end')
      const startValid = parseTimespanTimestamp(savedRange.start) !== null && !isUnselectedTime(savedRange.start, 'start')
      const endValid = parseTimespanTimestamp(savedRange.end) !== null && !isUnselectedTime(savedRange.end, 'end')
      const reversedValid = startValid && endValid && Date.parse(savedRange.start) > Date.parse(savedRange.end)
      const showStoredError = startLoaded.invalid || endLoaded.invalid || reversedValid
      // Repository arguments are only an applied range when both bounds are valid and non-placeholder.
      // Only surface partial stored values when an invalid calendar date or reversed range needs correction.
      draftStart.value = showStoredError ? startLoaded.point : emptyTimePoint(false, hourFormat)
      draftEnd.value = showStoredError ? endLoaded.point : emptyTimePoint(true, hourFormat)
      startDateTouched.value = startLoaded.invalid || reversedValid
      endDateTouched.value = endLoaded.invalid || reversedValid
      activeEndpoint.value = draftStart.value.date ? 'end' : 'start'
      mode.value = showStoredError ? 'editing' : 'cleared'
    }
    nextTick(() => {
      hydrating = false
    })
  }

  function beginEdit (): void {
    cancelSnapshot ??= {
      start: props.startValue,
      end: props.endValue,
      offset: appliedOffset.value,
      preset: appliedPreset.value,
    }
    mode.value = 'editing'
  }

  function updatePart (endpoint: 'start' | 'end', field: keyof TimePoint, value: string): void {
    if (props.disabled) return
    beginEdit()
    const point = endpoint === 'start' ? draftStart.value : draftEnd.value
    const next = { ...point, [field]: value }
    if (endpoint === 'start') {
      draftStart.value = next
      if (field === 'date') startDateTouched.value = true
      else {
        startTimeTouched.value = true
        timeTouched.value = true
      }
    } else {
      draftEnd.value = next
      if (field === 'date') endDateTouched.value = true
      else {
        endTimeTouched.value = true
        timeTouched.value = true
      }
    }
    draftPreset.value = 'Custom range'
  }

  function activateEndpoint (endpoint: 'start' | 'end'): void {
    activeEndpoint.value = endpoint
  }

  function commitDateFields (): void {
    if (mode.value === 'editing' && (draftStart.value.date.trim() || draftEnd.value.date.trim())) {
      startDateTouched.value = Boolean(draftStart.value.date.trim()) || startDateTouched.value
      endDateTouched.value = Boolean(draftEnd.value.date.trim()) || endDateTouched.value
    }
  }

  async function selectCalendarRange (firstDate: string, secondDate: string): Promise<void> {
    if (props.disabled) return
    beginEdit()
    draftPreset.value = 'Custom range'
    if (!firstDate && !secondDate) {
      clearDraft()
      return
    }
    if (firstDate && !secondDate) {
      // First day clicked: keep untouched End date neutral ("Select an end date") without marking it invalid.
      startTimeTouched.value = false
      endTimeTouched.value = false
      timeTouched.value = false
      draftStart.value = { ...emptyTimePoint(false, hourFormat), date: firstDate }
      draftEnd.value = emptyTimePoint(true, hourFormat)
      startDateTouched.value = true
      endDateTouched.value = false
      activeEndpoint.value = 'end'
      return
    }
    // Both days chosen (chronologically ordered firstDate <= secondDate).
    // Apply untouched start-of-day / end-of-day defaults to the chronological endpoints
    // so reversed clicks (Dec 15 then Dec 14) yield the full two-day span, never 1 ms.
    const [orderedStart, orderedEnd] = [firstDate, secondDate].toSorted()
    draftStart.value = startTimeTouched.value
      ? { ...draftStart.value, date: orderedStart! }
      : { ...emptyTimePoint(false, hourFormat), date: orderedStart! }
    draftEnd.value = endTimeTouched.value
      ? { ...draftEnd.value, date: orderedEnd! }
      : { ...emptyTimePoint(true, hourFormat), date: orderedEnd! }
    startDateTouched.value = true
    endDateTouched.value = true
    activeEndpoint.value = 'end'
    await nextTick()
    form.value?.focusHour('end')
  }

  function selectPreset (preset: QuickRange): void {
    if (props.disabled) return
    beginEdit()
    draftPreset.value = preset
    const range = quickRecordRange(preset, draftOffset.value)
    if (range) {
      draftStart.value = pointFromUtc(range.start, draftOffset.value, hourFormat)
      draftEnd.value = pointFromUtc(range.end, draftOffset.value, hourFormat)
      startDateTouched.value = false
      endDateTouched.value = false
      startTimeTouched.value = false
      endTimeTouched.value = false
      timeTouched.value = false
    }
  }

  function changeOffset (offset: number): void {
    if (props.disabled || !validOffset(offset)) return
    beginEdit()
    const start = validInstant(draftStart.value)
    const end = validInstant(draftEnd.value)
    draftOffset.value = offset
    if (['Today', 'Yesterday', 'This month', 'Last month'].includes(draftPreset.value)) {
      selectPreset(draftPreset.value)
    } else {
      if (start) draftStart.value = pointFromUtc(start, offset, hourFormat)
      if (end) draftEnd.value = pointFromUtc(end, offset, hourFormat)
    }
  }

  function validInstant (point: TimePoint): string | null {
    try {
      return pointToUtc(point, draftOffset.value, hourFormat)
    } catch {
      return null
    }
  }

  function apply (): void {
    startDateTouched.value = true
    endDateTouched.value = true
    timeTouched.value = true
    if (props.disabled || !draftRange.value) return
    const range = draftRange.value
    saveRange(range)
    cancelSnapshot = null
    draftStart.value = pointFromUtc(range.start, appliedOffset.value, hourFormat)
    draftEnd.value = pointFromUtc(range.end, appliedOffset.value, hourFormat)
    mode.value = 'valid'
    startDateTouched.value = false
    endDateTouched.value = false
    timeTouched.value = false
    activeEndpoint.value = 'end'
  }

  function saveRange (range: RecordRange): void {
    appliedOffset.value = draftOffset.value
    appliedPreset.value = draftPreset.value
    lastAppliedKey = JSON.stringify([range.start, range.end])
    if (lastAppliedKey !== JSON.stringify([props.startValue, props.endValue])) {
      emit('update-range', range)
    }
  }

  function cancel (): void {
    const snapshot = cancelSnapshot
    cancelSnapshot = null
    if (!snapshot) {
      loadDraft()
      return
    }
    appliedOffset.value = snapshot.offset
    appliedPreset.value = snapshot.preset
    // Emit the exact original strings (preserving sub-millisecond precision and offsets).
    lastAppliedKey = JSON.stringify([snapshot.start, snapshot.end])
    emit('update-range', { start: snapshot.start, end: snapshot.end })
    loadDraft({ start: snapshot.start, end: snapshot.end })
    emit('draft-change', {
      min: snapshot.start || null,
      max: snapshot.end || null,
      mode: recordRangeValid(snapshot.start, snapshot.end) ? 'valid' : 'cleared',
      editState: undefined,
    })
  }

  function clearDraft (): void {
    if (props.disabled) return
    beginEdit()
    draftStart.value = emptyTimePoint(false, hourFormat)
    draftEnd.value = emptyTimePoint(true, hourFormat)
    draftPreset.value = 'Custom range'
    activeEndpoint.value = 'start'
    startDateTouched.value = false
    endDateTouched.value = false
    startTimeTouched.value = false
    endTimeTouched.value = false
    timeTouched.value = false
    mode.value = 'cleared'
    emitDraftSnapshot()
  }
</script>

<style scoped>
.read-records-range {
  /* Use the active theme's primary directly whenever it meets WCAG AA contrast (e.g. corporate
     red/green or dark-mode BaSyx orange). Only when the configured primary is too light/dark,
     range-primary-adjusted darkens/lightens it strictly along its own hue via on-surface. */
  --range-strong: rgb(var(--v-theme-primary));
  --range-on-strong: rgb(var(--v-theme-buttonText));
  --range-tint: rgba(var(--v-theme-primary), 0.14);
  --range-border: rgba(var(--v-border-color), var(--v-border-opacity));
  container-type: inline-size;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  overflow: hidden;
}

.read-records-range.range-primary-adjusted {
  --range-strong: color-mix(in srgb, rgb(var(--v-theme-primary)) 55%, rgb(var(--v-theme-on-surface)));
  --range-on-strong: rgb(var(--v-theme-surface));
}

.range-summary-content {
  flex: 1 1 240px;
  min-width: 0;
}

.read-records-picker {
  width: 100%;
}
</style>
