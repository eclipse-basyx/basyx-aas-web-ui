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

    <div class="d-flex flex-wrap ga-4">
      <div v-for="bound in ['min', 'max']" :key="bound" class="flex-grow-1 text-body-medium text-break">
        <div class="text-body-small text-medium-emphasis">{{ bound === 'min' ? 'Start' : 'End' }}</div>
        <time v-if="rangeObject[bound]" :datetime="rangeObject[bound]">{{ rangeObject[bound] }}</time>
        <span v-else>—</span>
      </div>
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
  import { useConceptDescriptionHandling } from '@/composables/AAS/ConceptDescriptionHandling'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'

  const props = defineProps({
    rangeObject: {
      type: Object,
      default: () => ({}),
    },
  })

  // Composables
  const { nameToDisplay } = useReferableUtils()
  const { unitSuffix } = useConceptDescriptionHandling()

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
