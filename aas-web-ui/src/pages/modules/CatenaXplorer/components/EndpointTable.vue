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
          <th v-if="hasActions" class="text-titleText" />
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

            <LabeledList
              v-if="endpoint.dsp"
              class="mt-2"
              :items="[{ label: 'EDC Asset', value: endpoint.dsp.assetId }, { label: 'DSP', value: endpoint.dsp.dspEndpoint }]"
            />
          </td>

          <td class="text-body-small text-break">{{ endpoint.endpointProtocol || '-' }}</td>

          <td v-if="hasActions" class="text-body-small text-right text-no-wrap">
            <v-btn
              v-if="openable && endpoint.openHref"
              :aria-label="`Open Submodel via ${endpoint.openHref}`"
              data-testid="open-submodel"
              :disabled="isBlocked(endpoint)"
              :loading="isLoading(endpoint)"
              prepend-icon="mdi-arrow-right-circle-outline"
              size="small"
              variant="tonal"
              @click="emit('open', endpoint.openHref)"
            >
              Open Submodel
            </v-btn>

            <div v-if="editable && endpoint.dsp" class="d-flex flex-column align-end ga-2">
              <v-btn
                :aria-label="`Edit DSP Endpoint ${endpoint.href}`"
                data-testid="edit-dsp-endpoint"
                prepend-icon="mdi-pencil-outline"
                size="small"
                variant="tonal"
                @click="emit('edit', endpoint.index)"
              >
                Edit DSP Endpoint
              </v-btn>

              <v-tooltip :disabled="deletable" text="A Submodel descriptor needs at least one endpoint.">
                <template #activator="{ props: tooltipProps }">
                  <span v-bind="tooltipProps">
                    <v-btn
                      :aria-label="`Delete DSP Endpoint ${endpoint.href}`"
                      data-testid="delete-dsp-endpoint"
                      :disabled="!deletable"
                      prepend-icon="mdi-delete-outline"
                      size="small"
                      variant="tonal"
                      @click="emit('delete', endpoint.index)"
                    >
                      Delete DSP Endpoint
                    </v-btn>
                  </span>
                </template>
              </v-tooltip>
            </div>

            <v-tooltip
              v-if="loadable && endpoint.dsp"
              :disabled="endpoint.dsp.isComplete"
              text="This DSP endpoint has no asset ID or DSP endpoint."
            >
              <template #activator="{ props: tooltipProps }">
                <span v-bind="tooltipProps">
                  <v-btn
                    data-testid="load-submodel"
                    :disabled="!endpoint.dsp.isComplete || isBlocked(endpoint)"
                    :loading="isLoading(endpoint)"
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
  import LabeledList from '@/pages/modules/CatenaXplorer/components/LabeledList.vue'

  const props = withDefaults(defineProps<{
    endpoints?: EndpointRow[]
    loadable?: boolean
    openable?: boolean
    editable?: boolean
    // False for the last endpoint of a Submodel descriptor, which the AAS API requires
    deletable?: boolean
    loadingEndpointKey?: string
    busy?: boolean
  }>(), {
    endpoints: () => [],
    loadable: false,
    openable: false,
    editable: false,
    deletable: true,
    loadingEndpointKey: '',
    busy: false,
  })

  const emit = defineEmits<{
    load: [dsp: DspEndpointInfo]
    open: [href: string]
    edit: [index: number]
    delete: [index: number]
  }>()

  const hasActions = computed(() => props.endpoints.some(endpoint =>
    (props.openable && endpoint.openHref !== '') || ((props.loadable || props.editable) && endpoint.dsp !== null)))

  function getRowKey (endpoint: EndpointRow): string {
    return getEndpointKey(endpoint.href, endpoint.dsp?.subprotocolBody)
  }

  function isLoading (endpoint: EndpointRow): boolean {
    return props.loadingEndpointKey !== '' && props.loadingEndpointKey === getRowKey(endpoint)
  }

  // While one row loads, the others wait
  function isBlocked (endpoint: EndpointRow): boolean {
    return props.busy && !isLoading(endpoint)
  }
</script>
