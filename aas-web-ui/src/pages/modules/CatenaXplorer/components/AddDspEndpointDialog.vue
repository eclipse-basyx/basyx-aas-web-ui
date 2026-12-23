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
      <v-card-title class="bg-cardHeader">{{ isEdit ? 'Edit DSP Endpoint' : 'Add DSP Endpoint' }}</v-card-title>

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

        <v-alert
          v-if="assetsError"
          density="comfortable"
          icon="mdi-alert-circle-outline"
          type="error"
          variant="tonal"
        >
          <div v-for="line in assetsError.split('\n')" :key="line">{{ line }}</div>
        </v-alert>

        <template v-if="infrastructureId || isEdit">
          <v-alert
            v-if="hrefHint"
            density="comfortable"
            :text="hrefHint"
            type="info"
            variant="tonal"
          />

          <v-text-field
            v-model="dspEndpoint"
            density="compact"
            :error-messages="urlError(dspEndpoint) || delimiterError(dspEndpoint)"
            hide-details="auto"
            label="DSP Endpoint"
            variant="outlined"
          />

          <v-text-field
            v-model="dataplaneUrl"
            density="compact"
            :error-messages="dataplaneUrlError(dataplaneUrl)"
            hide-details="auto"
            label="Data Plane URL"
            variant="outlined"
          />

          <v-combobox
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
            v-if="changedDescriptor"
            download-file-name="submodel-descriptor"
            height="auto"
            :json-content="changedDescriptor"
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
          :disabled="!changedDescriptor"
          :loading="saving"
          rounded="lg"
          :text="isEdit ? 'Save' : 'Add'"
          variant="flat"
          @click="emit('save', changedDescriptor)"
        />
      </v-card-actions>
    </v-sheet>
  </v-dialog>
</template>

<script lang="ts" setup>
  import type { CatenaXEdcAsset, CatenaXEdcFailure } from '@/composables/Client/CatenaXEdcClient'
  import { useDisplay } from 'vuetify'
  import { useCatenaXEdcClient } from '@/composables/Client/CatenaXEdcClient'
  import {
    buildDspEndpoint,
    getDataplaneUrl,
    getDescriptorTitle,
    getDspEndpointInfo,
    getSubmodelInterface,
    hasDspEndpoint,
    isDataplaneUrl,
    isHttpUrl,
    pickSubmodelServiceAsset,
    withAddedEndpoint,
    withDspValues,
    withReplacedEndpoint,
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
      // The endpoint to edit, as index in `endpoints`; without it the dialog adds one
      endpointIndex?: number | null
      saving?: boolean
      error?: string
    }>(),
    {
      endpointIndex: null,
      saving: false,
      error: '',
    },
  )

  const emit = defineEmits<{
    'update:model-value': [value: boolean]
    'save': [submodelDescriptor: any]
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

  const isEdit = computed(() => props.endpointIndex !== null)

  const originalEndpoint = computed(() => isEdit.value ? props.submodelDescriptor?.endpoints?.[props.endpointIndex!] : undefined)

  const hrefHint = computed(() => {
    const href = getDspEndpointInfo(originalEndpoint.value)?.href ?? ''
    return isEdit.value && getDataplaneUrl(href, props.submodelDescriptor.id) === ''
      ? `Could not derive the data plane URL from the current href: ${href}`
      : ''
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
    const delimiter = delimiterError(assetId.value ?? '')
    if (delimiter || assetsError.value) {
      return delimiter
    }
    // Without an infrastructure no assets were queried, the asset ID of the edited endpoint is typed in
    return infrastructureId.value && !assetsLoading.value && assetIds.value.length === 0 ? 'No submodel service asset found in this EDC.' : ''
  })

  const newEndpoint = computed(() => {
    const dsp = dspEndpoint.value.trim()
    const dataplane = dataplaneUrl.value.trim()
    const asset = assetId.value?.trim() ?? ''
    // Adding shows the fields only once an infrastructure is chosen, so hidden values never count
    const invalid = (!isEdit.value && !infrastructureId.value)
      || !isHttpUrl(dsp) || delimiterError(dsp) !== ''
      || !isDataplaneUrl(dataplane)
      || asset === '' || delimiterError(asset) !== ''
      || assetsLoading.value
    if (invalid) {
      return null
    }
    const values = { dataplaneUrl: dataplane, submodelId: props.submodelDescriptor.id, assetId: asset, dspEndpoint: dsp }
    return isEdit.value
      ? withDspValues(originalEndpoint.value, values)
      : buildDspEndpoint({ ...values, interfaceName: getSubmodelInterface(props.submodelDescriptor) })
  })

  const endpointExists = computed(() => !!newEndpoint.value
    && hasDspEndpoint(props.submodelDescriptor, newEndpoint.value, props.endpointIndex ?? undefined))

  const unchanged = computed(() => isEdit.value && !!newEndpoint.value
    && hasDspEndpoint({ endpoints: [originalEndpoint.value] }, newEndpoint.value))

  const changedDescriptor = computed(() => {
    if (!newEndpoint.value || endpointExists.value || unchanged.value) {
      return null
    }
    return isEdit.value
      ? withReplacedEndpoint(props.submodelDescriptor, props.endpointIndex!, newEndpoint.value)
      : withAddedEndpoint(props.submodelDescriptor, newEndpoint.value)
  })

  // Another infrastructure resets the fields to its values, the edits of the user are kept only in the descriptor
  watch(infrastructureId, async id => {
    const edc = infrastructureStore.getInfrastructures.find(infrastructure => infrastructure.id === id)?.catenaX?.edc
    const generation = ++assetQueryGeneration
    dspEndpoint.value = edc?.dspEndpoint ?? ''
    dataplaneUrl.value = edc?.dataplaneUrl ?? ''
    assets.value = []
    // An edited endpoint keeps its asset ID, the assets of the infrastructure are offered as alternatives
    if (!isEdit.value) {
      assetId.value = null
    }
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
      assetsError.value = describeAssetQueryFailure(proxyId, result)
      return
    }
    assets.value = result.data
    // The field stays editable during the query, an asset ID typed meanwhile wins over the suggestion
    if (!isEdit.value && !assetId.value?.trim()) {
      assetId.value = edcResourceId(pickSubmodelServiceAsset(result.data, props.submodelRepoUrl)) || null
    }
  })

  // The dialog is reused for adding and editing, so each opening starts from an empty form. Resetting on close
  // would show empty fields while the dialog fades out. The infrastructure is still reset on close, so its watcher
  // doesn't run after the prefill.
  watch(() => props.modelValue, open => {
    if (!open) {
      infrastructureId.value = null
      return
    }
    resetForm()
    if (isEdit.value) {
      prefillFromEndpoint()
    }
  }, { immediate: true })

  function resetForm (): void {
    ++assetQueryGeneration
    dspEndpoint.value = ''
    dataplaneUrl.value = ''
    assets.value = []
    assetId.value = null
    assetsError.value = ''
    assetsLoading.value = false
  }

  function prefillFromEndpoint (): void {
    const info = getDspEndpointInfo(originalEndpoint.value)
    dataplaneUrl.value = getDataplaneUrl(info?.href ?? '', props.submodelDescriptor.id)
    dspEndpoint.value = info?.dspEndpoint ?? ''
    assetId.value = info?.assetId || null
  }

  function describeAssetQueryFailure (proxyId: string, failure: CatenaXEdcFailure): string {
    const lines = [`Could not load the submodel service assets of EDC proxy "${proxyId}"${failure.status ? ` (HTTP ${failure.status})` : ''}.`]
    // Without an error body the request handling reports only the status, which the first line already names
    const details = failure.details?.trim() ?? ''
    if (details !== '' && details !== `Status: ${failure.status}`) {
      lines.push(details)
    } else if (failure.status === 404) {
      lines.push('The EDC BFF knows no EDC proxy with this ID, or the EDC behind it has no Management API at the configured URL.')
    }
    return lines.join('\n')
  }

  function urlError (value: string): string {
    return isHttpUrl(value.trim()) ? '' : 'Enter an HTTP or HTTPS URL.'
  }

  function dataplaneUrlError (value: string): string {
    return urlError(value) || (isDataplaneUrl(value.trim()) ? '' : 'Enter a data plane URL without query or fragment.')
  }

  // The subprotocol body separates its values with `;` and has no escaping, so the UI and the EDC BFF would cut the value there
  function delimiterError (value: string): string {
    return value.includes(';') ? 'Enter a value without ";", which separates the values of the subprotocol body.' : ''
  }
</script>
