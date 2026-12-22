<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <div v-if="hasId" class="d-flex justify-end ga-2 mt-4">
    <v-btn
      :aria-label="getAriaLabel('Add DSP Endpoint')"
      data-testid="add-dsp-endpoint"
      prepend-icon="mdi-plus-network-outline"
      size="small"
      variant="tonal"
      @click="emit('add-dsp-endpoint', descriptor)"
    >
      Add DSP Endpoint
    </v-btn>
  </div>
</template>

<script lang="ts" setup>
  import { getDescriptorTitle } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'

  const props = defineProps<{
    descriptor: any
  }>()

  const emit = defineEmits<{
    'add-dsp-endpoint': [descriptor: any]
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
