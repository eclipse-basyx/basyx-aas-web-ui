<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <section>
    <div class="d-flex align-center justify-space-between ga-2 mb-2">
      <div class="text-h6">Submodel Descriptors</div>
      <v-chip size="x-small" variant="tonal">{{ descriptors.length }}</v-chip>
    </div>

    <v-alert
      v-if="descriptors.length === 0"
      density="comfortable"
      icon="mdi-view-module-outline"
      text="No embedded submodel descriptors are visible for this descriptor."
      type="info"
      variant="tonal"
    />

    <v-expansion-panels
      v-else
      gap="8"
      multiple
      rounded="lg"
      static
      variant="accordion"
    >
      <v-expansion-panel
        v-for="submodelDescriptor in descriptors"
        :key="getDescriptorKey(submodelDescriptor)"
      >
        <v-expansion-panel-title>
          <div class="d-flex flex-column flex-md-row align-start align-md-center ga-2 w-100">
            <div class="flex-grow-1">
              <div class="text-body-medium text-break">
                {{ getDescriptorTitle(submodelDescriptor) }}
              </div>

              <div class="text-caption text-medium-emphasis text-break">
                {{ submodelDescriptor.id }}
              </div>
            </div>

            <div class="d-none d-lg-flex ga-1 flex-wrap">
              <v-chip
                v-for="marker in getSubmodelMarkerValues(submodelDescriptor)"
                :key="marker"
                size="x-small"
                variant="tonal"
              >
                {{ marker }}
              </v-chip>
            </div>
          </div>
        </v-expansion-panel-title>

        <v-expansion-panel-text>
          <v-row density="comfortable">
            <v-col cols="12" md="6">
              <div class="border rounded pa-3 h-100">
                <div class="text-caption text-medium-emphasis">Semantic ID</div>
                <ReferenceChips :values="getReferenceKeyValues(submodelDescriptor.semanticId)" />
              </div>
            </v-col>

            <v-col cols="12" md="6">
              <div class="border rounded pa-3 h-100">
                <div class="text-caption text-medium-emphasis">Supplemental Semantic IDs</div>

                <div
                  v-for="(reference, index) in normalizeSupplementalSemanticIds(submodelDescriptor)"
                  :key="index"
                  class="mb-1"
                >
                  <ReferenceChips :values="getReferenceKeyValues(reference)" />
                </div>

                <span
                  v-if="normalizeSupplementalSemanticIds(submodelDescriptor).length === 0"
                  class="text-body-small text-medium-emphasis"
                >
                  -
                </span>
              </div>
            </v-col>
          </v-row>

          <div class="text-subtitle-2 mt-4 mb-2">Endpoints</div>

          <v-alert
            v-if="getEndpointRows(submodelDescriptor.endpoints).length === 0"
            density="comfortable"
            icon="mdi-information-outline"
            text="No submodel endpoints are visible for this descriptor."
            type="info"
            variant="tonal"
          />

          <EndpointTable
            v-else
            :busy="getLoadingEndpointKey(submodelDescriptor) !== '' || (!edcAccessEnabled && openingSubmodel !== null)"
            :deletable="asArray(submodelDescriptor.endpoints).length > 1"
            :editable="editable && hasId(submodelDescriptor)"
            :endpoints="getEndpointRows(submodelDescriptor.endpoints)"
            :loadable="edcAccessEnabled"
            :loading-endpoint-key="getLoadingEndpointKey(submodelDescriptor)"
            :openable="!edcAccessEnabled"
            @delete="emit('delete-dsp-endpoint', submodelDescriptor, $event)"
            @edit="emit('edit-dsp-endpoint', submodelDescriptor, $event)"
            @load="emit('load-edc-submodel', submodelDescriptor, $event)"
            @open="emit('open-submodel', submodelDescriptor, $event)"
          />

          <SubmodelDescriptorActions
            v-if="editable"
            :descriptor="submodelDescriptor"
            @add-dsp-endpoint="emit('add-dsp-endpoint', $event)"
          />

          <template v-if="edcAccessEnabled">
            <v-alert
              v-if="!hasAnyDspEndpoint(submodelDescriptor)"
              class="mt-3"
              density="comfortable"
              icon="mdi-alert-circle-outline"
              text="This submodel descriptor has no complete DSP endpoint information."
              type="warning"
              variant="tonal"
            />

            <v-alert
              v-if="getSubmodelState(submodelDescriptor).error"
              class="mt-3"
              density="comfortable"
              icon="mdi-alert-circle-outline"
              type="error"
              variant="tonal"
            >
              <div
                v-for="line in getSubmodelErrorLines(submodelDescriptor)"
                :key="line"
              >
                {{ line }}
              </div>
            </v-alert>

            <template v-if="hasSubmodelData(submodelDescriptor)">
              <div class="d-flex flex-column flex-md-row align-start align-md-center justify-space-between ga-2 mt-4 mb-2">
                <div class="text-subtitle-2 text-break">
                  {{ getLoadedSubmodelTitle(submodelDescriptor) }}{{ getLoadedViaText(submodelDescriptor) }}
                </div>

                <v-btn-toggle
                  class="flex-shrink-0"
                  color="primary"
                  density="compact"
                  divided
                  mandatory
                  :model-value="getSubmodelViewMode(submodelDescriptor)"
                  variant="outlined"
                  @update:model-value="setSubmodelViewMode(submodelDescriptor, $event)"
                >
                  <v-btn value="table">
                    <v-icon start>mdi-table</v-icon>
                    Table
                  </v-btn>

                  <v-btn value="json">
                    <v-icon start>mdi-code-json</v-icon>
                    JSON
                  </v-btn>
                </v-btn-toggle>
              </div>

              <template v-if="getSubmodelViewMode(submodelDescriptor) === 'table'">
                <v-sheet
                  v-if="isFullSubmodelResponse(submodelDescriptor)"
                  border
                  rounded
                >
                  <v-table density="comfortable" hover>
                    <thead class="bg-tableHeader">
                      <tr>
                        <th class="text-titleText">SubmodelElement</th>
                        <th class="text-titleText">Description</th>
                        <th class="text-titleText">Definition</th>
                        <th class="text-titleText">Value</th>
                      </tr>
                    </thead>

                    <tbody>
                      <GenericDataTableView
                        :level="0"
                        :submodel-element-data="getSubmodelElements(submodelDescriptor)"
                      />
                    </tbody>
                  </v-table>
                </v-sheet>

                <SubmodelValueOnlyView
                  v-else
                  :value="getSubmodelData(submodelDescriptor)"
                />
              </template>

              <JSONPreview
                v-else
                :download-file-name="getSubmodelDownloadFileName(submodelDescriptor)"
                :json-content="getSubmodelData(submodelDescriptor)"
                :title="`${getLoadedSubmodelTitle(submodelDescriptor)} JSON`"
              />
            </template>
          </template>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </section>
</template>

<script lang="ts" setup>
  import type { DspEndpointInfo, EdcSubmodelViewState, OpeningSubmodel } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'
  import {
    asArray,
    getDescriptorKey,
    getDescriptorTitle,
    getEndpointKey,
    getEndpointRows,
    getReferenceKeyValues,
    getSubmodelMarkerValues,
    isDspEndpoint,
    normalizeSupplementalSemanticIds,
  } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'
  import EndpointTable from '@/pages/modules/CatenaXplorer/components/EndpointTable.vue'
  import ReferenceChips from '@/pages/modules/CatenaXplorer/components/ReferenceChips.vue'
  import SubmodelDescriptorActions from '@/pages/modules/CatenaXplorer/components/SubmodelDescriptorActions.vue'

  const props = withDefaults(defineProps<{
    descriptors: any[]
    edcAccessEnabled?: boolean
    editable?: boolean
    edcSubmodels?: Record<string, EdcSubmodelViewState>
    openingSubmodel?: OpeningSubmodel | null
  }>(), {
    edcAccessEnabled: false,
    editable: false,
    edcSubmodels: () => ({}),
    openingSubmodel: null,
  })

  const emit = defineEmits<{
    'add-dsp-endpoint': [descriptor: any]
    'edit-dsp-endpoint': [descriptor: any, index: number]
    'delete-dsp-endpoint': [descriptor: any, index: number]
    'load-edc-submodel': [descriptor: any, endpoint: DspEndpointInfo]
    'open-submodel': [descriptor: any, href: string]
  }>()

  const submodelViewModes = ref<Record<string, 'table' | 'json'>>({})

  // The Digital Twin Registry addresses a Submodel descriptor by its ID
  function hasId (submodelDescriptor: any): boolean {
    return typeof submodelDescriptor?.id === 'string' && submodelDescriptor.id.trim() !== ''
  }

  function getSubmodelState (submodelDescriptor: any): EdcSubmodelViewState {
    return props.edcSubmodels[getDescriptorKey(submodelDescriptor)] ?? {}
  }

  function hasAnyDspEndpoint (submodelDescriptor: any): boolean {
    return asArray(submodelDescriptor?.endpoints).some(endpoint => isDspEndpoint(endpoint))
  }

  // EDC mode loads through DSP rows, direct mode opens through the other rows
  function getLoadingEndpointKey (submodelDescriptor: any): string {
    if (props.edcAccessEnabled) {
      return getSubmodelState(submodelDescriptor).loadingEndpointKey ?? ''
    }
    return props.openingSubmodel?.descriptorKey === getDescriptorKey(submodelDescriptor)
      ? getEndpointKey(props.openingSubmodel.href)
      : ''
  }

  function getLoadedViaText (submodelDescriptor: any): string {
    const href = getSubmodelState(submodelDescriptor).endpointHref
    return href ? ` (loaded via ${href})` : ''
  }

  function getSubmodelData (submodelDescriptor: any): unknown {
    return getSubmodelState(submodelDescriptor).data
  }

  function getSubmodelElements (submodelDescriptor: any): any[] {
    const data = getSubmodelData(submodelDescriptor) as { submodelElements?: unknown } | undefined
    return Array.isArray(data?.submodelElements) ? data.submodelElements : []
  }

  function hasSubmodelData (submodelDescriptor: any): boolean {
    return Object.prototype.hasOwnProperty.call(getSubmodelState(submodelDescriptor), 'data')
  }

  function isFullSubmodelResponse (submodelDescriptor: any): boolean {
    const data = getSubmodelData(submodelDescriptor) as { submodelElements?: unknown } | undefined
    return Array.isArray(data?.submodelElements)
  }

  function getLoadedSubmodelTitle (submodelDescriptor: any): string {
    return isFullSubmodelResponse(submodelDescriptor) ? 'Submodel' : 'Submodel Value'
  }

  function getSubmodelViewMode (submodelDescriptor: any): 'table' | 'json' {
    return submodelViewModes.value[getDescriptorKey(submodelDescriptor)] ?? 'table'
  }

  function setSubmodelViewMode (submodelDescriptor: any, value: unknown): void {
    if (value !== 'table' && value !== 'json') {
      return
    }

    submodelViewModes.value = {
      ...submodelViewModes.value,
      [getDescriptorKey(submodelDescriptor)]: value,
    }
  }

  function getSubmodelDownloadFileName (submodelDescriptor: any): string {
    return `submodel-${getDescriptorTitle(submodelDescriptor)}`
      .replace(/[^\w.-]+/g, '-')
      .replace(/^-|-$/g, '')
  }

  function getSubmodelErrorLines (submodelDescriptor: any): string[] {
    const state = getSubmodelState(submodelDescriptor)
    return [state.endpointHref, state.error ?? '']
      .join('\n')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
  }
</script>
