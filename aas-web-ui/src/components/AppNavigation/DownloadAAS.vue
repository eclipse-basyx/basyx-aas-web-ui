<template>
  <v-dialog v-model="downloadDialog" :width="800">
    <v-sheet border rounded="lg">
      <v-card-title class="bg-cardHeader">Download AAS File</v-card-title>
      <v-divider />

      <v-card-text class="pb-0">
        <v-alert border="start" variant="tonal">
          <span>You selected the AAS with the ID </span>
          <span class="text-primary font-weight-bold">{{ aas?.id }}</span>
          <span> for download.</span>
        </v-alert>
        <!-- Submodel Selection -->
        <v-label class="mt-5">Submodel Selection</v-label>

        <SubmodelSelection
          :loading="submodelsLoading"
          :selected="selected"
          :submodel-ids="submodelIds"
          @update:selected="updateSelectedSubmodels"
        />
        <!-- Download Options -->
        <v-label class="mt-5">Options</v-label>

        <v-radio-group v-model="downloadMode" class="mt-4" density="compact" hide-details>
          <v-radio
            v-for="mode in downloadModes"
            :key="mode.value"
            class="ml-2"
            :label="mode.title"
            :value="mode.value"
          />
        </v-radio-group>

        <v-radio-group v-model="downloadFormat" class="mt-4" density="compact" hide-details>
          <v-radio
            v-for="format in downloadFormats"
            :key="format.value"
            class="ml-2"
            :label="format.title"
            :value="format.value"
          />
        </v-radio-group>

        <v-alert
          v-if="isPlainFormatSelected"
          border="start"
          class="mt-2"
          color="warning"
          variant="tonal"
        >
          Plain downloads do not include attached files.
        </v-alert>

        <v-alert
          v-if="backendCompatibilityHint"
          border="start"
          class="mt-2"
          color="info"
          variant="tonal"
        >
          {{ backendCompatibilityHint }}
        </v-alert>

        <v-checkbox v-model="downloadCDs" class="ml-0" hide-details label="Include Concept Descriptions" />
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />
        <v-btn rounded="lg" text="Cancel" @click="downloadDialog = false" />

        <v-btn
          class="text-buttonText"
          color="primary"
          :disabled="submodelsLoading"
          :loading="downloadLoading"
          rounded="lg"
          text="Download"
          variant="flat"
          @click="download"
        />
      </v-card-actions>
    </v-sheet>
  </v-dialog>
</template>

<script lang="ts" setup>
  import { useAASHandling } from '@/composables/AAS/AASHandling'
  import { useAASXPackaging } from '@/composables/AAS/AASXPackaging'
  import {
    defaultSerializationFormat,
    getSerializationFileExtension,
    getSerializationFormatConfig,
    isPlainSerializationFormat,
    type SerializationFormat,
    serializationFormatOptions,
  } from '@/composables/AAS/SerializationFormats'
  import { useSMHandling } from '@/composables/AAS/SMHandling'
  import { useIDUtils } from '@/composables/IDUtils'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { extractId as extractIdFromReference } from '@/utils/AAS/ReferenceUtil'
  import { downloadFile } from '@/utils/generalUtils'

  type DownloadAASDescriptor = {
    id?: string
    idShort?: string
  }

  type SubmodelSelectionItem = {
    smId: string
    smIdShort: string
    submodel: Record<string, unknown>
  }

  const navigationStore = useNavigationStore()

  const { fetchSmById } = useSMHandling()
  const { createClientSerialization, downloadViaBackendSerialization } = useAASXPackaging()
  const { generateUUIDFromString } = useIDUtils()
  const { getSubmodelRefsById } = useAASHandling()

  const props = defineProps<{
    modelValue: boolean
    aas: DownloadAASDescriptor | null
  }>()

  const emit = defineEmits<{
    (event: 'update:model-value', value: boolean): void
  }>()

  const downloadDialog = ref(false)
  const downloadLoading = ref(false)
  const submodelsLoading = ref(false)

  const selected = ref<string[]>([])
  const submodelIds = ref<SubmodelSelectionItem[]>([])
  const downloadMode = ref<'client' | 'backend'>('client')
  const downloadModes = [
    { title: 'Client Packaging', value: 'client' },
    { title: 'Backend Serialization', value: 'backend' },
  ]
  const downloadFormats = serializationFormatOptions
  const downloadFormat = ref<SerializationFormat>(defaultSerializationFormat)
  const isPlainFormatSelected = computed(() => isPlainSerializationFormat(downloadFormat.value))
  const backendCompatibilityHint = computed(() => downloadMode.value === 'backend'
    ? getSerializationFormatConfig(downloadFormat.value).backendCompatibilityHint
    : undefined)
  const downloadCDs = ref<boolean>(true)
  // Incremented per dialog open/close so a stale submodel load cannot write into a newer one
  let submodelLoadId = 0

  watch(
    () => props.modelValue,
    async value => {
      const loadId = ++submodelLoadId
      downloadDialog.value = value
      selected.value = []
      submodelIds.value = []
      downloadMode.value = 'client'
      downloadFormat.value = defaultSerializationFormat
      downloadCDs.value = true
      downloadLoading.value = false
      submodelsLoading.value = false

      if (!value || !props.aas?.id) return

      submodelsLoading.value = true
      try {
        const submodelRefs = await getSubmodelRefsById(props.aas.id)

        for (const submodelRef of submodelRefs) {
          const submodelId = extractIdFromReference(submodelRef, 'Submodel')
          if (!submodelId) continue

          // TODO: Optimize by only using the metadata endpoint once it is implemented in BaSyx Go
          const submodel = await fetchSmById(submodelId)
          if (loadId !== submodelLoadId) return
          const smIdShort = typeof submodel?.idShort === 'string' ? submodel.idShort : submodelId
          submodelIds.value.push({ smId: submodelId, smIdShort, submodel })
          selected.value.push(submodelId)
        }
      } finally {
        if (loadId === submodelLoadId) submodelsLoading.value = false
      }
    },
  )

  watch(
    () => downloadDialog.value,
    value => {
      emit('update:model-value', value)
    },
  )

  function updateSelectedSubmodels (value: string[]): void {
    selected.value = value
  }

  function stringifyUnknown (value: unknown): string {
    if (value instanceof Error) return value.message
    if (typeof value === 'string') return value
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }

  async function download (): Promise<void> {
    if (!props.aas?.id) return

    downloadLoading.value = true
    try {
      let serializedPayload: Blob
      let warnings: string[] = []

      if (downloadMode.value === 'client') {
        const clientSerializationResult = await createClientSerialization({
          aasId: props.aas.id,
          selectedSubmodelIds: selected.value,
          includeConceptDescriptions: downloadCDs.value,
          format: downloadFormat.value,
        })
        serializedPayload = clientSerializationResult.blob
        warnings = clientSerializationResult.warnings
      } else {
        serializedPayload = await downloadViaBackendSerialization(
          props.aas.id,
          selected.value,
          downloadCDs.value,
          downloadFormat.value,
        )
      }

      if (isPlainSerializationFormat(downloadFormat.value)) {
        warnings.push('Plain downloads do not include attached files.')
      }

      const aasIdShort = props.aas.idShort
      const filename
        = (aasIdShort && aasIdShort.trim() !== '' ? aasIdShort.trim() : generateUUIDFromString(props.aas.id))
          + `.${getSerializationFileExtension(downloadFormat.value)}`

      downloadFile(filename, serializedPayload)

      if (warnings.length > 0) {
        const warningPreview = warnings.slice(0, 3).join(' | ')
        navigationStore.dispatchSnackbar({
          status: true,
          timeout: 8000,
          color: 'warning',
          btnColor: 'buttonText',
          text: `Download completed with ${warnings.length} warning(s): ${warningPreview}`,
        })
      }

      downloadDialog.value = false
    } catch (error) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 12_000,
        color: 'error',
        btnColor: 'buttonText',
        baseError: 'AAS download failed.',
        extendedError: stringifyUnknown(error),
      })
    } finally {
      downloadLoading.value = false
    }
  }
</script>
