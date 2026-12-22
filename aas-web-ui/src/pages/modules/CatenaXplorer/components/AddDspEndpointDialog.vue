<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-dialog
    v-model="dialogModel"
    :fullscreen="smAndDown"
    :max-width="smAndDown ? undefined : '800px'"
    persistent
  >
    <v-sheet
      :border="!smAndDown"
      :rounded="smAndDown ? undefined : 'lg'"
      :style="smAndDown ? { height: '100vh' } : undefined"
    >
      <v-card-title class="bg-cardHeader">Add DSP Endpoint</v-card-title>

      <v-divider />

      <v-card-text class="d-flex flex-column ga-3">
        <v-alert
          v-if="error"
          density="comfortable"
          icon="mdi-alert-circle-outline"
          :text="error"
          type="error"
          variant="tonal"
        />

        <div>
          Submodel:
          <span class="font-weight-medium text-break">{{ submodelLabel }}</span>
        </div>

        <v-select
          v-model="infrastructureId"
          density="compact"
          hide-details="auto"
          :item-props="infrastructure => ({ subtitle: infrastructure.proxyId ? undefined : 'No EDC proxy ID configured', disabled: !infrastructure.proxyId })"
          item-title="name"
          item-value="id"
          :items="edcInfrastructures"
          label="EDC Infrastructure"
          no-data-text="No Catena-X infrastructure with EDC access configured"
          prepend-inner-icon="mdi-server-network"
          variant="outlined"
        />

        <template v-if="infrastructureId">
          <v-text-field
            v-model="dspEndpoint"
            density="compact"
            :error-messages="urlError(dspEndpoint)"
            hide-details="auto"
            label="DSP Endpoint"
            variant="outlined"
          />

          <v-text-field
            v-model="dataplaneUrl"
            density="compact"
            :error-messages="urlError(dataplaneUrl)"
            hide-details="auto"
            label="Data Plane URL"
            variant="outlined"
          />

          <v-select
            v-model="assetId"
            density="compact"
            :error-messages="assetError"
            hide-details="auto"
            :items="assetIds"
            label="Asset ID"
            :loading="assetsLoading"
            variant="outlined"
          />

          <v-alert
            v-if="endpointExists"
            density="comfortable"
            text="This DSP endpoint already exists."
            type="info"
            variant="tonal"
          />

          <JSONPreview
            v-if="extendedDescriptor"
            download-file-name="submodel-descriptor"
            height="auto"
            :json-content="extendedDescriptor"
            title="Submodel Descriptor"
          />
        </template>
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />
        <v-btn :disabled="saving" rounded="lg" text="Cancel" @click="dialogModel = false" />

        <v-btn
          class="text-buttonText"
          color="primary"
          :disabled="!extendedDescriptor"
          :loading="saving"
          rounded="lg"
          text="Add"
          variant="flat"
          @click="emit('add', extendedDescriptor)"
        />
      </v-card-actions>
    </v-sheet>
  </v-dialog>
</template>

<script lang="ts" setup>
  import type { CatenaXEdcAsset } from '@/composables/Client/CatenaXEdcClient'
  import { useDisplay } from 'vuetify'
  import { useCatenaXEdcClient } from '@/composables/Client/CatenaXEdcClient'
  import {
    buildDspEndpoint,
    getDescriptorTitle,
    getSubmodelInterface,
    hasDspEndpoint,
    isHttpUrl,
    pickSubmodelServiceAsset,
    withAddedEndpoint,
  } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { assetTypeQuerySpec } from '@/utils/Edc/EdcAssetTypeQuerySpec'
  import { EDC_ASSET_ID_OPERAND, queryAllEdcPages } from '@/utils/Edc/EdcPaging'
  import { edcResourceId } from '@/utils/Edc/EdcResourceId'
  import { getCatenaXAccessMode } from '@/utils/InfrastructureUtils'

  const props = withDefaults(
    defineProps<{
      modelValue: boolean
      submodelDescriptor: any
      submodelRepoUrl: string
      saving?: boolean
      error?: string
    }>(),
    {
      saving: false,
      error: '',
    },
  )

  const emit = defineEmits<{
    'update:model-value': [value: boolean]
    'add': [submodelDescriptor: any]
  }>()

  const { smAndDown } = useDisplay()
  const infrastructureStore = useInfrastructureStore()
  const { queryAssets } = useCatenaXEdcClient()

  const infrastructureId = ref<string | null>(null)
  const dspEndpoint = ref('')
  const dataplaneUrl = ref('')
  const assets = ref<CatenaXEdcAsset[]>([])
  const assetId = ref<string | null>(null)
  const assetsLoading = ref(false)
  const assetsError = ref('')

  // Counts the asset queries, so the response of a previous infrastructure doesn't overwrite the current one
  let assetQueryGeneration = 0

  const dialogModel = computed({
    get: () => props.modelValue,
    set: value => emit('update:model-value', value),
  })

  const submodelLabel = computed(() => {
    const title = getDescriptorTitle(props.submodelDescriptor)
    const id = props.submodelDescriptor?.id?.trim() ?? ''
    return id !== '' && id !== title ? `${title} (${id})` : title
  })

  // The template check is part of the access mode, which is `direct` for other templates
  const edcInfrastructures = computed(() => infrastructureStore.getInfrastructures
    .filter(infrastructure => getCatenaXAccessMode(infrastructure) === 'edc')
    .map(infrastructure => ({
      id: infrastructure.id,
      name: infrastructure.name,
      proxyId: infrastructure.catenaX?.edc?.proxyId?.trim() ?? '',
    })))

  const assetIds = computed(() => assets.value.map(asset => edcResourceId(asset)).filter(id => id !== ''))

  const assetError = computed(() => {
    if (assetsError.value) {
      return assetsError.value
    }
    return !assetsLoading.value && assetIds.value.length === 0 ? 'No submodel service asset found in this EDC.' : ''
  })

  const newEndpoint = computed(() => {
    const dsp = dspEndpoint.value.trim()
    const dataplane = dataplaneUrl.value.trim()
    if (!isHttpUrl(dsp) || !isHttpUrl(dataplane) || !assetId.value || assetsLoading.value) {
      return null
    }
    return buildDspEndpoint({
      dataplaneUrl: dataplane,
      submodelId: props.submodelDescriptor.id,
      assetId: assetId.value,
      dspEndpoint: dsp,
      interfaceName: getSubmodelInterface(props.submodelDescriptor),
    })
  })

  const endpointExists = computed(() => !!newEndpoint.value && hasDspEndpoint(props.submodelDescriptor, newEndpoint.value))

  const extendedDescriptor = computed(() => newEndpoint.value && !endpointExists.value
    ? withAddedEndpoint(props.submodelDescriptor, newEndpoint.value)
    : null)

  // Another infrastructure resets the fields to its values, the edits of the user are kept only in the descriptor
  watch(infrastructureId, async id => {
    const edc = infrastructureStore.getInfrastructures.find(infrastructure => infrastructure.id === id)?.catenaX?.edc
    const generation = ++assetQueryGeneration
    dspEndpoint.value = edc?.dspEndpoint ?? ''
    dataplaneUrl.value = edc?.dataplaneUrl ?? ''
    assets.value = []
    assetId.value = null
    assetsError.value = ''
    assetsLoading.value = false

    const proxyId = edc?.proxyId?.trim()
    if (!proxyId) {
      return
    }

    assetsLoading.value = true
    const result = await queryAllEdcPages(
      querySpec => queryAssets(proxyId, { querySpec }),
      { filter: assetTypeQuerySpec('SubmodelBundle'), idOperand: EDC_ASSET_ID_OPERAND },
    )
    if (generation !== assetQueryGeneration) {
      return
    }

    assetsLoading.value = false
    if (!result.success) {
      assetsError.value = result.details || 'Could not load the assets of the EDC.'
      return
    }
    assets.value = result.data
    assetId.value = edcResourceId(pickSubmodelServiceAsset(result.data, props.submodelRepoUrl)) || null
  })

  watch(() => props.modelValue, open => {
    if (!open) {
      infrastructureId.value = null
    }
  })

  function urlError (value: string): string {
    return isHttpUrl(value.trim()) ? '' : 'Enter an HTTP or HTTPS URL.'
  }
</script>
