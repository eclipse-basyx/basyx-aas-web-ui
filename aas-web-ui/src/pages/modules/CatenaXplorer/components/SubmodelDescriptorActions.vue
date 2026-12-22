<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <div
    v-if="hasId || hasSubmodelEndpoint(descriptor)"
    class="d-flex justify-end ga-2 mt-4"
  >
    <v-btn
      v-if="hasId"
      :aria-label="getAriaLabel('Add DSP Endpoint')"
      data-testid="add-dsp-endpoint"
      prepend-icon="mdi-plus-network-outline"
      size="small"
      variant="tonal"
      @click="emit('add-dsp-endpoint', descriptor)"
    >
      Add DSP Endpoint
    </v-btn>

    <v-tooltip
      v-if="hasSubmodelEndpoint(descriptor)"
      :disabled="getOpenSubmodelHref(descriptor) !== ''"
      text="This submodel descriptor has only DSP endpoints."
    >
      <template #activator="{ props: tooltipProps }">
        <span v-bind="tooltipProps">
          <v-btn
            :aria-label="getAriaLabel('Open Submodel')"
            data-testid="open-submodel"
            :disabled="openingSubmodelKey !== '' || getOpenSubmodelHref(descriptor) === ''"
            :loading="openingSubmodelKey === getDescriptorKey(descriptor)"
            prepend-icon="mdi-arrow-right-circle-outline"
            size="small"
            variant="tonal"
            @click="emit('open-submodel', descriptor)"
          >
            Open Submodel
          </v-btn>
        </span>
      </template>
    </v-tooltip>
  </div>
</template>

<script lang="ts" setup>
  import {
    getDescriptorKey,
    getDescriptorTitle,
    getOpenSubmodelHref,
    hasSubmodelEndpoint,
  } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'

  const props = withDefaults(defineProps<{
    descriptor: any
    openingSubmodelKey?: string
  }>(), {
    openingSubmodelKey: '',
  })

  const emit = defineEmits<{
    'add-dsp-endpoint': [descriptor: any]
    'open-submodel': [descriptor: any]
  }>()

  const id = computed(() => typeof props.descriptor?.id === 'string' ? props.descriptor.id.trim() : '')
  const hasId = computed(() => id.value !== '')

  function getAriaLabel (action: string): string {
    const title = getDescriptorTitle(props.descriptor)
    return id.value !== '' && id.value !== title
      ? `${action} ${title} (${id.value})`
      : `${action} ${title}`
  }
</script>
