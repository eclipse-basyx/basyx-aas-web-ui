<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <!-- Button opening the dialog -->
  <v-tooltip location="bottom" text="Select from Infrastructures">
    <template #activator="{ props: tooltipProps }">
      <v-btn
        v-bind="tooltipProps"
        :aria-label="`Select ${endpointLabel} from Infrastructures`"
        density="comfortable"
        icon="mdi-server-network"
        variant="text"
        @click="dialog = true"
      />
    </template>
  </v-tooltip>

  <v-dialog v-model="dialog" width="600px">
    <v-sheet border rounded="lg">
      <v-card-title class="bg-cardHeader">
        Select {{ endpointLabel }}
      </v-card-title>

      <v-divider />

      <v-card-text>
        <v-select
          v-model="selectedInfrastructureId"
          density="compact"
          :hide-details="!selectedUrl"
          :hint="selectedUrl"
          :item-props="endpoint => ({ subtitle: endpoint.url || `No ${endpointLabel} URL configured`, disabled: !endpoint.url })"
          item-title="name"
          item-value="id"
          :items="endpoints"
          label="Select Infrastructure"
          no-data-text="No Catena-X infrastructure with direct access configured"
          persistent-hint
          prepend-inner-icon="mdi-server-network"
          variant="outlined"
        />
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />

        <v-btn
          rounded="lg"
          text="Cancel"
          @click="dialog = false"
        />

        <v-btn
          class="text-buttonText"
          color="primary"
          :disabled="!selectedUrl"
          rounded="lg"
          text="Select"
          variant="flat"
          @click="selectEndpoint"
        />
      </v-card-actions>
    </v-sheet>
  </v-dialog>
</template>

<script lang="ts" setup>
  import type { InfrastructureEndpointFieldKey } from '@/utils/InfrastructureUtils'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { AAS_REGISTRY_ENDPOINT_PATH, SUBMODEL_REPOSITORY_ENDPOINT_PATH } from '@/utils/EndpointUrls'
  import { getActiveComponentUrlForTemplate, getEndpointFieldByKey } from '@/utils/InfrastructureUtils'
  import { normalizeEndpointUrl, stripLastSegmentOf } from '@/utils/url'

  const props = defineProps<{
    endpointKey: InfrastructureEndpointFieldKey // Endpoint of a Catena-X infrastructure, e.g. `DigitalTwinRegistry`
  }>()

  const emit = defineEmits<{
    (event: 'select', url: string): void
  }>()

  // Stores
  const infrastructureStore = useInfrastructureStore()

  // Data
  const dialog = ref(false)
  const selectedInfrastructureId = ref<string | null>(null)

  // Computed properties
  const endpointLabel = computed(() => getEndpointFieldByKey('catena-x', props.endpointKey)?.label ?? '')
  // The Digital Twin Registry also covers AAS Discovery, which may have its own URL, but consumers request the AAS Registry
  const componentKey = computed(() => props.endpointKey === 'DigitalTwinRegistry' ? 'AASRegistry' : 'SubmodelRepo')
  // Consumers of the Asset append the endpoint path themselves, a configured URL may end in it already
  const endpointPath = computed(() => props.endpointKey === 'DigitalTwinRegistry' ? AAS_REGISTRY_ENDPOINT_PATH : SUBMODEL_REPOSITORY_ENDPOINT_PATH)
  // Only Catena-X infrastructures with direct access have the endpoint fields of the Catena-X services
  const endpoints = computed(() => infrastructureStore.getInfrastructures
    .filter(infrastructure => getEndpointFieldByKey(infrastructure, props.endpointKey))
    .map(infrastructure => ({
      id: infrastructure.id,
      name: infrastructure.name,
      url: stripLastSegmentOf(normalizeEndpointUrl(getActiveComponentUrlForTemplate(infrastructure, componentKey.value)), endpointPath.value),
    })))
  const selectedUrl = computed(() => endpoints.value.find(endpoint => endpoint.id === selectedInfrastructureId.value)?.url ?? '')

  // Methods
  function selectEndpoint (): void {
    emit('select', selectedUrl.value)
    dialog.value = false
  }
</script>
