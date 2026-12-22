<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <div class="overflow-x-auto">
    <v-table class="border rounded" density="comfortable">
      <thead class="bg-tableHeader">
        <tr>
          <th class="text-titleText pe-0" />
          <th class="text-titleText">Interface</th>
          <th class="text-titleText">Endpoint</th>
          <th class="text-titleText">Protocol</th>
          <th v-if="loadable" class="text-titleText" />
        </tr>
      </thead>

      <tbody>
        <tr v-for="endpoint in endpoints" :key="`${endpoint.interfaceName}-${getRowKey(endpoint)}`">
          <td class="pe-0">
            <v-chip v-if="endpoint.dsp" size="x-small" variant="tonal">DSP</v-chip>
          </td>

          <td class="text-body-small text-break">{{ endpoint.interfaceName }}</td>

          <td class="text-body-small text-break">
            <div>{{ endpoint.href }}</div>

            <dl v-if="endpoint.dsp" class="dsp-details mt-2">
              <dt class="text-medium-emphasis">EDC Asset:</dt>
              <dd>{{ endpoint.dsp.assetId }}</dd>
              <dt class="text-medium-emphasis">DSP:</dt>
              <dd>{{ endpoint.dsp.dspEndpoint }}</dd>
            </dl>
          </td>

          <td class="text-body-small text-break">{{ endpoint.endpointProtocol || '-' }}</td>

          <td v-if="loadable" class="text-body-small text-right">
            <v-tooltip
              v-if="endpoint.dsp"
              :disabled="endpoint.dsp.isComplete"
              text="This DSP endpoint has no asset ID or DSP endpoint."
            >
              <template #activator="{ props: tooltipProps }">
                <span v-bind="tooltipProps">
                  <v-btn
                    data-testid="load-submodel"
                    :disabled="!endpoint.dsp.isComplete || (loadingEndpointKey !== '' && loadingEndpointKey !== getRowKey(endpoint))"
                    :loading="loadingEndpointKey === getRowKey(endpoint)"
                    prepend-icon="mdi-download-network-outline"
                    size="small"
                    variant="tonal"
                    @click="emit('load', endpoint.dsp)"
                  >
                    Load Submodel
                  </v-btn>
                </span>
              </template>
            </v-tooltip>
          </td>
        </tr>
      </tbody>
    </v-table>
  </div>
</template>

<script lang="ts" setup>
  import type { DspEndpointInfo, EndpointRow } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'
  import { getEndpointKey } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'

  withDefaults(defineProps<{
    endpoints?: EndpointRow[]
    loadable?: boolean
    loadingEndpointKey?: string
  }>(), {
    endpoints: () => [],
    loadable: false,
    loadingEndpointKey: '',
  })

  const emit = defineEmits<{
    load: [dsp: DspEndpointInfo]
  }>()

  function getRowKey (endpoint: EndpointRow): string {
    return getEndpointKey(endpoint.href, endpoint.dsp?.subprotocolBody)
  }
</script>

<style scoped>
.dsp-details {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 16px;
}

.dsp-details dd {
  margin: 0;
}
</style>
