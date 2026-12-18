<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-list-item v-if="rangeObject?.valueType === 'xs:dateTime'" class="py-2">
    <div class="d-flex align-center flex-wrap ga-2 mb-1">
      <span class="text-title-small text-break">{{ nameToDisplay(rangeObject) || 'Range' }}</span>
      <v-chip border color="primary" label size="x-small">{{ rangeObject.valueType }}</v-chip>
    </div>

    <div v-if="isTimespanRange(rangeObject) && !timespanHasBounds(rangeObject)" class="text-body-medium text-medium-emphasis" role="status">
      No timespan selected
    </div>

    <div v-else class="d-flex flex-wrap ga-4">
      <div v-for="bound in ['min', 'max']" :key="bound" class="flex-grow-1 text-body-medium text-break">
        <div class="text-body-small text-medium-emphasis">{{ bound === 'min' ? 'Start' : 'End' }}</div>
        <time v-if="rangeObject[bound]" :datetime="rangeObject[bound]">{{ rangeObject[bound] }}</time>
        <span v-else>—</span>
      </div>
    </div>

    <div v-if="editingInstruction" class="text-body-small mt-2">
      {{ editingInstruction }}
    </div>
  </v-list-item>

  <v-container v-else class="pa-0" fluid>
    <v-list-item class="px-1 pb-1 pt-0">
      <v-list-item-title class="text-title-small mt-2">{{ 'Range: ' }}</v-list-item-title>
    </v-list-item>

    <v-card v-if="rangeObject" class="pt-10 pb-5 px-3" color="elevatedCard">
      <v-range-slider
        v-model="range"
        class="align-center"
        color="primary"
        hide-details
        :max="max"
        :min="min"
        readonly
        thumb-label="always"
      >
        <template #thumb-label="{ modelValue }">
          <span class="text-no-wrap">{{ modelValue + ' ' + unitSuffix(rangeObject) }}</span>
        </template>
      </v-range-slider>
    </v-card>
  </v-container>
</template>

<script lang="ts" setup>
  import { useRoute } from 'vue-router'
  import { isDateTimeRange, isTimespanRange, timespanHasBounds } from '@/components/SubmodelElements/DateTimeRange/timespan'
  import { useConceptDescriptionHandling } from '@/composables/AAS/ConceptDescriptionHandling'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
  import { useEnvStore } from '@/store/EnvironmentStore'

  const props = defineProps({
    rangeObject: {
      type: Object,
      default: () => ({}),
    },
  })

  // Router & Stores
  const route = useRoute()
  const envStore = useEnvStore()

  // Composables
  const { nameToDisplay } = useReferableUtils()
  const { unitSuffix } = useConceptDescriptionHandling()

  // Only direct date-time input ranges of an Operation have a picker (never outputs, nested or standalone ranges).
  const isDirectDateTimeInput = computed(() => {
    const persistence = props.rangeObject?.persistence
    return isDateTimeRange(props.rangeObject) && persistence?.kind === 'operation'
      && Array.isArray(persistence.locator)
      && persistence.locator.length === 3
      && persistence.locator[0] === 'inputVariables'
      && persistence.locator[2] === 'value'
  })

  const owningOperationName = computed(() => {
    if (!isDirectDateTimeInput.value) return ''
    const operationPath = props.rangeObject?.persistence?.operationPath
    if (typeof operationPath !== 'string') return ''
    const idShortPath = decodeURIComponent(operationPath.split('/submodel-elements/').at(-1) ?? '')
    return idShortPath.split('.').at(-1) ?? ''
  })

  const editorMode = computed(() => ['AASEditor', 'SMEditor'].includes(String(route?.name ?? '')))

  const editingInstruction = computed(() => {
    if (!owningOperationName.value || !envStore.getAllowEditing) return ''
    const noun = isTimespanRange(props.rangeObject) ? 'timespan' : 'date range'
    return editorMode.value
      ? `Select the ${owningOperationName.value} Operation to choose a ${noun} and execute it.`
      : `Open the ${owningOperationName.value} Operation in AAS Editor to choose a ${noun} and execute it.`
  })

  // Returns the range as an Array [min, max]
  const range = computed(() => {
    if (props.rangeObject) {
      return [Number.parseInt(props.rangeObject.min), Number.parseInt(props.rangeObject.max)]
    }
    return [0, 0]
  })

  // Returns the min value - 10% of the range
  const min = computed(() => {
    if (props.rangeObject) {
      return (
        Number.parseInt(props.rangeObject.min)
        - (Number.parseInt(props.rangeObject.max) - Number.parseInt(props.rangeObject.min)) * 0.1
      )
    }
    return 0
  })

  // Returns the max value + 10% of the range
  const max = computed(() => {
    if (props.rangeObject) {
      return (
        Number.parseInt(props.rangeObject.max)
        + (Number.parseInt(props.rangeObject.max) - Number.parseInt(props.rangeObject.min)) * 0.1
      )
    }
    return 0
  })
</script>
