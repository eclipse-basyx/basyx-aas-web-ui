<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div class="d-flex flex-column ga-3 pa-3">
    <div aria-label="Quick ranges" class="d-flex flex-wrap ga-1" role="group">
      <v-btn
        v-for="range in QUICK_RANGES"
        :key="range"
        :aria-label="range"
        :aria-pressed="preset === range"
        class="px-2 text-body-small"
        :class="{ 'text-buttonText': preset === range }"
        :color="preset === range ? presetColor : 'surface-light'"
        :disabled="disabled"
        rounded="lg"
        size="small"
        variant="flat"
        @click="emit('preset', range)"
      >
        {{ range === 'Last 24 hours' ? 'Last 24 h' : range }}
      </v-btn>
    </div>

    <slot />

    <div class="range-fields">
      <v-mask-input
        v-for="endpoint in endpoints"
        :key="endpoint"
        :ref="el => { if (endpoint === 'end') endTime = el as TimeInput }"
        :aria-label="labels[endpoint] + ' time'"
        density="compact"
        :disabled="disabled"
        :error-messages="timeError(endpoint)"
        :hide-details="!timeError(endpoint)"
        inputmode="numeric"
        :label="labels[endpoint] + ' time'"
        mask="##:##:##.###"
        :model-value="!timespan && !points[endpoint].date ? '' : points[endpoint].time"
        placeholder="HH:mm:ss.SSS"
        :readonly="!timespan && !points[endpoint].date"
        variant="outlined"
        @blur="completeTime(endpoint)"
        @focus="selectText"
        @keydown.enter.prevent.stop="completeTime(endpoint); emit('confirm')"
        @update:model-value="emit('edit', endpoint, String($event ?? ''))"
      >
        <template #append-inner>
          <v-btn
            :aria-label="shortcutLabels[endpoint]"
            class="px-2 text-body-small"
            :disabled="disabled || (endpoint === 'start' ? !canSubtractHour : !canUseNow)"
            size="x-small"
            variant="tonal"
            @click.stop="emit('shortcut', endpoint)"
            @keydown.enter.stop
          >
            {{ endpoint === 'start' ? '−1 h' : 'Now' }}
            <v-tooltip activator="parent" :text="shortcutLabels[endpoint]" />
          </v-btn>
        </template>
      </v-mask-input>
    </div>

    <div v-if="error" class="range-general-error text-error text-body-small" role="alert">{{ error }}</div>
  </div>
</template>

<script lang="ts" setup>
  import { useTheme } from 'vuetify'
  import { type Endpoint, type RangePoint, validTime } from './dateTimeRange'
  import { QUICK_RANGES, type QuickRange } from './fixedOffsetRange'
  import { readablePrimaryColor } from './timespan'

  const props = defineProps<{
    points: Record<Endpoint, RangePoint>
    preset: QuickRange
    timespan: boolean
    canSubtractHour: boolean
    canUseNow: boolean
    disabled?: boolean
    error?: string
  }>()

  const emit = defineEmits<{
    edit: [endpoint: Endpoint, time: string]
    shortcut: [endpoint: Endpoint]
    preset: [preset: QuickRange]
    confirm: []
  }>()

  type TimeInput = { focus: () => void } | null
  const endTime = ref<TimeInput>(null)
  const endpoints = ['start', 'end'] as const
  const shortcutLabels = { start: 'Set start one hour before end', end: 'Set end to now' }
  const labels = { start: 'Start', end: 'End' }
  const theme = useTheme()
  const presetColor = computed(() => readablePrimaryColor(theme.current.value.colors.primary, theme.current.value.dark))

  defineExpose({ focusEnd: () => endTime.value?.focus() })

  function selectText (event: FocusEvent): void {
    (event.target as HTMLInputElement).select()
  }

  function timeError (endpoint: Endpoint): string {
    const { date, time } = props.points[endpoint]
    return date && !validTime(time) ? 'Use HH:mm:ss.SSS (24-hour time).' : ''
  }

  function completeTime (endpoint: Endpoint): void {
    const { time } = props.points[endpoint]
    if ([4, 6, 7, 8].includes(time.length)) emit('edit', endpoint, time.padEnd(9, '0'))
  }
</script>

<style scoped>
  .range-fields {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr));
  }
</style>
