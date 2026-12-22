<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-empty-state
    v-if="!descriptor"
    class="text-divider"
    icon="mdi-cube-off-outline"
    text="Select a descriptor to inspect its DTR metadata."
    title="No selected descriptor"
  >
    <template #media>
      <v-icon color="divider" size="56" />
    </template>
  </v-empty-state>

  <v-sheet
    v-else
    border
    class="pa-3"
    rounded="lg"
  >
    <div class="d-flex flex-column flex-md-row align-start justify-space-between ga-3 mb-3">
      <div>
        <div class="text-h5 font-weight-medium text-break">{{ getDescriptorTitle(descriptor) }}</div>
        <div class="text-body-small text-medium-emphasis text-break">{{ descriptor.id }}</div>
      </div>

      <v-chip
        v-if="descriptorTimestamp"
        color="primary"
        prepend-icon="mdi-calendar-clock"
        size="x-small"
        variant="tonal"
      >
        {{ descriptorTimestamp.label }} {{ formatDateTime(descriptorTimestamp.value) }}
      </v-chip>
    </div>

    <div class="d-flex justify-end mb-4">
      <v-btn-toggle
        v-model="descriptorViewMode"
        color="primary"
        density="compact"
        divided
        mandatory
        variant="outlined"
      >
        <v-btn value="details">
          <v-icon start>mdi-table</v-icon>
          Details
        </v-btn>

        <v-btn value="json">
          <v-icon start>mdi-code-json</v-icon>
          JSON
        </v-btn>
      </v-btn-toggle>
    </div>

    <template v-if="descriptorViewMode === 'details'">
      <v-row density="comfortable">
        <v-col
          v-for="item in descriptorSummary"
          :key="item.label"
          cols="12"
          md="6"
        >
          <div class="border rounded pa-3 h-100">
            <div class="text-label-small text-medium-emphasis">{{ item.label }}</div>
            <div class="text-body-small text-break">{{ item.value }}</div>
          </div>
        </v-col>
      </v-row>

      <v-divider class="my-4" />

      <SpecificAssetIdsTable :asset-ids="specificAssetIds" />

      <v-divider class="my-4" />

      <SubmodelDescriptorPanels
        :descriptors="submodelDescriptors"
        :edc-access-enabled="edcAccessEnabled"
        :edc-submodels="edcSubmodels"
        :editable="editable"
        :opening-submodel="openingSubmodel"
        @add-dsp-endpoint="emit('add-dsp-endpoint', $event)"
        @delete-dsp-endpoint="(descriptor, index) => emit('delete-dsp-endpoint', descriptor, index)"
        @edit-dsp-endpoint="(descriptor, index) => emit('edit-dsp-endpoint', descriptor, index)"
        @load-edc-submodel="(descriptor, endpoint) => emit('load-edc-submodel', descriptor, endpoint)"
        @open-submodel="(descriptor, href) => emit('open-submodel', descriptor, href)"
      />
    </template>

    <DescriptorJsonPreview
      v-else
      :descriptor="descriptor"
    />
  </v-sheet>
</template>

<script lang="ts" setup>
  import type { DspEndpointInfo, EdcSubmodelViewState, OpeningSubmodel } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'
  import {
    displayValue,
    formatDateTime,
    getDescriptorTimestampInfo,
    getDescriptorTitle,
    getLangStringText,
    getSpecificAssetIds,
    getSubmodelDescriptors,
  } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'
  import DescriptorJsonPreview from '@/pages/modules/CatenaXplorer/components/DescriptorJsonPreview.vue'
  import SpecificAssetIdsTable from '@/pages/modules/CatenaXplorer/components/SpecificAssetIdsTable.vue'
  import SubmodelDescriptorPanels from '@/pages/modules/CatenaXplorer/components/SubmodelDescriptorPanels.vue'

  const props = defineProps<{
    descriptor: any | null
    edcAccessEnabled?: boolean
    edcSubmodels?: Record<string, EdcSubmodelViewState>
    editable?: boolean
    openingSubmodel?: OpeningSubmodel | null
  }>()

  const emit = defineEmits<{
    'add-dsp-endpoint': [descriptor: any]
    'edit-dsp-endpoint': [descriptor: any, index: number]
    'delete-dsp-endpoint': [descriptor: any, index: number]
    'load-edc-submodel': [descriptor: any, endpoint: DspEndpointInfo]
    'open-submodel': [descriptor: any, href: string]
  }>()

  const descriptorViewMode = ref<'details' | 'json'>('details')
  const specificAssetIds = computed(() => getSpecificAssetIds(props.descriptor))
  const submodelDescriptors = computed(() => getSubmodelDescriptors(props.descriptor))
  const descriptorTimestamp = computed(() => getDescriptorTimestampInfo(props.descriptor))
  const descriptorSummary = computed(() => {
    const descriptor = props.descriptor
    if (!descriptor) {
      return []
    }

    return [
      { label: 'Global Asset ID', value: displayValue(descriptor.globalAssetId) },
      { label: 'Asset Kind', value: displayValue(descriptor.assetKind) },
      { label: 'Asset Type', value: displayValue(descriptor.assetType) },
      { label: 'Description', value: displayValue(getLangStringText(descriptor.description)) },
    ]
  })
</script>
