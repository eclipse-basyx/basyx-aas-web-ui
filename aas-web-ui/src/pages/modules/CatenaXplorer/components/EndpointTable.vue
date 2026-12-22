<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <div class="overflow-x-auto">
    <v-table class="border rounded" density="comfortable">
      <thead class="bg-tableHeader">
        <tr>
          <th class="text-titleText">Interface</th>
          <th class="text-titleText">Endpoint</th>
          <th class="text-titleText">Protocol</th>
          <th v-if="loadable" class="text-titleText" />
        </tr>
      </thead>

      <tbody>
        <tr v-for="endpoint in endpoints" :key="`${endpoint.interfaceName}-${endpoint.href}`">
          <td class="text-body-small text-break">{{ endpoint.interfaceName }}</td>

          <td class="text-body-small text-break">
            <div>{{ endpoint.href }}</div>

            <template v-if="endpoint.dsp">
              <v-chip class="mt-1" size="x-small" variant="tonal">DSP</v-chip>
              <div class="text-caption text-medium-emphasis">asset: {{ endpoint.dsp.assetId }}</div>
              <div class="text-caption text-medium-emphasis">dsp: {{ endpoint.dsp.dspEndpoint }}</div>
            </template>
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
                    :disabled="!endpoint.dsp.isComplete || (loadingHref !== '' && loadingHref !== endpoint.href)"
                    :loading="loadingHref === endpoint.href"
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

  withDefaults(defineProps<{
    endpoints?: EndpointRow[]
    loadable?: boolean
    loadingHref?: string
  }>(), {
    endpoints: () => [],
    loadable: false,
    loadingHref: '',
  })

  const emit = defineEmits<{
    load: [dsp: DspEndpointInfo]
  }>()
</script>
