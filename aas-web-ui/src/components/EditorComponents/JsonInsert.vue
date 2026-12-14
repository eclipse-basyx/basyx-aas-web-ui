<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-dialog
    v-model="jsonInsertDialog"
    :fullscreen="isMobile"
    :max-width="isMobile ? undefined : '860px'"
    persistent
  >
    <v-sheet
      border
      class="d-flex flex-column"
      :rounded="isMobile ? undefined : 'lg'"
      :style="isMobile ? { height: '100vh' } : undefined"
    >
      <v-card-title class="bg-cardHeader">Insert {{ type }} from JSON</v-card-title>
      <v-divider />

      <v-card-text
        class="overflow-y-auto"
        :style="isMobile ? { flex: '1 1 auto', minHeight: '0' } : { maxHeight: 'calc(100vh - 200px)' }"
      >
        <AasJsonEditor
          v-if="jsonInsertDialog"
          v-model="jsonInput"
          :errors="jsonInputErrors"
          :label="`${type} JSON`"
          :root="type"
          @update:model-value="clearErrorMessages"
        />
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />
        <v-btn :disabled="checkingAccess" rounded="lg" @click="closeDialog">Cancel</v-btn>

        <v-btn
          class="text-buttonText"
          color="primary"
          :loading="checkingAccess"
          rounded="lg"
          variant="flat"
          @click="insertJson"
        >Save</v-btn>
      </v-card-actions>
    </v-sheet>
  </v-dialog>
</template>

<script lang="ts" setup>
  import type { JsonValue } from '@aas-core-works/aas-core3.1-typescript/jsonization'
  import { types as aasTypes, jsonization } from '@aas-core-works/aas-core3.1-typescript'
  import { useRoute, useRouter } from 'vue-router'
  import { useSubmodelCreationGuard } from '@/composables/AAS/SubmodelCreationGuard'
  import { useAASRepositoryClient } from '@/composables/Client/AASRepositoryClient'
  import { useSMRegistryClient } from '@/composables/Client/SMRegistryClient'
  import { useSMRepositoryClient } from '@/composables/Client/SMRepositoryClient'
  import { upsertDescriptor } from '@/composables/DescriptorSync'
  import { appendHttpStatusFailureReason } from '@/composables/HttpStatusMessages'
  import { useAASStore } from '@/store/AASDataStore'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { Endpoint, ProtocolInformation } from '@/types/Descriptors'
  import { getCreatedSubmodelElementPath } from '@/utils/AAS/SubmodelElementPathUtils'
  import { isChildTypeAllowed } from '@/utils/AAS/SubmodelElementRegistry'
  import { base64Decode } from '@/utils/EncodeDecodeUtils'
  import { isComponentActiveForTemplate } from '@/utils/InfrastructureUtils'

  const props = defineProps<{
    modelValue: boolean
    type: 'Submodel' | 'SubmodelElement'
    parentElement?: any
  }>()

  const emit = defineEmits<{
    (event: 'update:model-value', value: boolean): void
  }>()

  // Vue Router
  const route = useRoute()
  const { canCreateSubmodel, checkingAccess } = useSubmodelCreationGuard()
  const router = useRouter()

  // Stores
  const aasStore = useAASStore()
  const navigationStore = useNavigationStore()
  const infrastructureStore = useInfrastructureStore()

  // Composables
  const {
    postSubmodel,
    postSubmodelElement,
    getSmEndpointById,
    consumeLastRequestFailureStatus: consumeSmRequestFailureStatus,
    consumeLastRequestFailureDetails: consumeSmRequestFailureDetails,
  } = useSMRepositoryClient()
  const { postSubmodelDescriptor, putSubmodelDescriptor, createDescriptorFromSubmodel } = useSMRegistryClient()
  const {
    putAas,
    consumeLastRequestFailureStatus: consumeAasRequestFailureStatus,
    consumeLastRequestFailureDetails: consumeAasRequestFailureDetails,
  } = useAASRepositoryClient()

  // Data
  const jsonInsertDialog = ref(false)
  const jsonInput = ref('')
  const jsonInputErrors = ref<string[]>([])

  // Computed Properties
  const isMobile = computed(() => navigationStore.getIsMobile)
  const selectedAAS = computed(() => aasStore.getSelectedAAS) // Get the selected AAS from Store
  const selectedInfrastructure = computed(() => infrastructureStore.getSelectedInfrastructure)
  const submodelRegistryActive = computed(() =>
    isComponentActiveForTemplate(selectedInfrastructure.value, 'SubmodelRegistry'),
  )
  const submodelRepoHasRegistryIntegration = computed(
    () =>
      !submodelRegistryActive.value
      || (selectedInfrastructure.value?.components?.SubmodelRepo?.hasRegistryIntegration ?? true),
  )

  watch(
    () => props.modelValue,
    value => {
      jsonInsertDialog.value = value
    },
  )

  watch(
    () => jsonInsertDialog.value,
    value => {
      emit('update:model-value', value)
    },
  )

  function insertJson (): void {
    if (!jsonInput.value || !isValidJson(jsonInput.value)) {
      jsonInputErrors.value = ['Invalid JSON input']
      return
    }

    // Parse JSON to Submodel/SubmodelElement
    if (props.type === 'Submodel') {
      insertSubmodel(JSON.parse(jsonInput.value))
    } else {
      insertSubmodelElement(JSON.parse(jsonInput.value))
    }
  }

  async function insertSubmodel (json: JsonValue): Promise<void> {
    // Parse JSON to Submodel
    const instanceOrError = jsonization.submodelFromJsonable(json)
    if (instanceOrError.error !== null) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 20_000,
        color: 'error',
        btnColor: 'buttonText',
        baseError: instanceOrError.error?.message || String(instanceOrError.error),
        extendedError: instanceOrError.error.path ? JSON.stringify(instanceOrError.error.path, null, 2) : '',
      })
      return
    }
    const submodel = instanceOrError.mustValue()

    if (!await canCreateSubmodel()) return

    // Create Submodel
    const created = await postSubmodel(submodel, true)
    if (!created) {
      const failureStatus = consumeSmRequestFailureStatus()
      const failureDetails = consumeSmRequestFailureDetails()
      const baseFailure = appendHttpStatusFailureReason(
        `Submodel '${submodel.id}' was not created in the repository.`,
        failureStatus,
      )
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 8000,
        color: 'error',
        btnColor: 'buttonText',
        baseError: 'Failed to create Submodel.',
        extendedError: failureDetails ? `${baseFailure}\n${failureDetails}` : baseFailure,
      })
      return
    }
    const descriptorSynced = await syncSubmodelDescriptor(submodel, true)
    if (!descriptorSynced) {
      return
    }
    // Add Submodel Reference to AAS
    const referenceAdded = await addSubmodelReferenceToAas(submodel)
    if (!referenceAdded) {
      return
    }
    // Fetch and dispatch Submodel
    const query = structuredClone(route.query)
    const path = getSmEndpointById(submodel.id)
    if (path.trim() === '') {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 8000,
        color: 'warning',
        btnColor: 'buttonText',
        baseError: 'Submodel inserted with navigation warning.',
        extendedError: `Could not resolve endpoint for '${submodel.id}'.`,
      })
    } else {
      query.path = path
      router.push({ query: query })
    }

    closeDialog()
    navigationStore.dispatchTriggerTreeviewReload()
  }

  async function insertSubmodelElement (json: JsonValue): Promise<void> {
    const instanceOrError = jsonization.submodelElementFromJsonable(json)
    if (instanceOrError.error !== null) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 20_000,
        color: 'error',
        btnColor: 'buttonText',
        baseError: instanceOrError.error?.message || String(instanceOrError.error),
        extendedError: instanceOrError.error.path ? JSON.stringify(instanceOrError.error.path, null, 2) : '',
      })
      return
    }
    const submodelElement = instanceOrError.mustValue()

    const childModelType = (json as { modelType?: string }).modelType || ''
    if (!isChildTypeAllowed(props.parentElement, childModelType)) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 4000,
        color: 'error',
        btnColor: 'buttonText',
        text: props.parentElement.modelType === 'AnnotatedRelationshipElement'
          ? 'Only DataElement types are allowed as AnnotatedRelationshipElement annotations.'
          : `${childModelType} is not compatible with this parent element.`,
      })
      return
    }

    if (props.parentElement.modelType === 'Submodel') {
      // Create the property on the parent Submodel
      const created = await postSubmodelElement(submodelElement, props.parentElement.id, undefined, true)
      if (!created) {
        const failureStatus = consumeSmRequestFailureStatus()
        const failureDetails = consumeSmRequestFailureDetails()
        const baseFailure = appendHttpStatusFailureReason(
          `Submodel element '${submodelElement.idShort}' was not created.`,
          failureStatus,
        )
        navigationStore.dispatchSnackbar({
          status: true,
          timeout: 8000,
          color: 'error',
          btnColor: 'buttonText',
          baseError: 'Failed to create Submodel Element.',
          extendedError: failureDetails ? `${baseFailure}\n${failureDetails}` : baseFailure,
        })
        return
      }

      // Navigate to the new property
      const query = structuredClone(route.query)
      query.path = props.parentElement.path + '/submodel-elements/' + submodelElement.idShort

      router.push({
        query: query,
      })
    } else {
      // Extract the submodel ID and the idShortPath from the parentElement path
      const splitted = props.parentElement.path.split('/submodel-elements/')
      const submodelId = base64Decode(splitted[0].split('/submodels/', 2)[1])
      const idShortPath = splitted[1]

      // Create the property on the parent element
      const created = await postSubmodelElement(submodelElement, submodelId, idShortPath, true)
      if (!created) {
        const failureStatus = consumeSmRequestFailureStatus()
        const failureDetails = consumeSmRequestFailureDetails()
        const baseFailure = appendHttpStatusFailureReason(
          `Submodel element '${submodelElement.idShort}' was not created.`,
          failureStatus,
        )
        navigationStore.dispatchSnackbar({
          status: true,
          timeout: 8000,
          color: 'error',
          btnColor: 'buttonText',
          baseError: 'Failed to create Submodel Element.',
          extendedError: failureDetails ? `${baseFailure}\n${failureDetails}` : baseFailure,
        })
        return
      }

      const createdPath = getCreatedSubmodelElementPath(props.parentElement, submodelElement.idShort)
      if (createdPath) {
        const query = structuredClone(route.query)
        query.path = createdPath

        router.push({
          query: query,
        })
      }
    }

    closeDialog()
    navigationStore.dispatchTriggerTreeviewReload()
  }

  async function addSubmodelReferenceToAas (submodel: aasTypes.Submodel): Promise<boolean> {
    if (selectedAAS.value === null) return false
    const localAAS = { ...selectedAAS.value }
    const instanceOrError = jsonization.assetAdministrationShellFromJsonable(localAAS)
    if (instanceOrError.error !== null) {
      console.error('Error parsing AAS:', instanceOrError.error)
      return false
    }
    const aas = instanceOrError.mustValue()
    // Create new SubmodelReference
    const submodelReference = new aasTypes.Reference(aasTypes.ReferenceTypes.ModelReference, [
      new aasTypes.Key(aasTypes.KeyTypes.Submodel, submodel.id),
    ])
    // Check if Submodels are null
    if (aas.submodels === null || aas.submodels === undefined) {
      aas.submodels = [submodelReference]
      localAAS.submodels = [jsonization.toJsonable(submodelReference)]
    } else {
      aas.submodels.push(submodelReference)
      localAAS.submodels.push(jsonization.toJsonable(submodelReference))
    }
    const updated = await putAas(aas, true)
    if (!updated) {
      const failureStatus = consumeAasRequestFailureStatus()
      const failureDetails = consumeAasRequestFailureDetails()
      const baseFailure = appendHttpStatusFailureReason(
        `Failed to update AAS Submodel references for '${submodel.id}'.`,
        failureStatus,
      )
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 8000,
        color: 'error',
        btnColor: 'buttonText',
        baseError: 'Submodel inserted with update error.',
        extendedError: failureDetails ? `${baseFailure}\n${failureDetails}` : baseFailure,
      })
      return false
    }

    // Update AAS in Store
    aasStore.dispatchSelectedAAS(localAAS)
    return true
  }

  async function syncSubmodelDescriptor (submodel: aasTypes.Submodel, isCreate: boolean): Promise<boolean> {
    if (submodelRepoHasRegistryIntegration.value) {
      return true
    }

    const submodelHref = getSmEndpointById(submodel.id)
    const descriptor = createDescriptorFromSubmodel(
      jsonization.toJsonable(submodel),
      createEndpoints(submodelHref, 'SUBMODEL-3.0'),
    )

    const success = await upsertDescriptor(
      isCreate,
      () => postSubmodelDescriptor(descriptor),
      () => putSubmodelDescriptor(descriptor),
    )
    if (!success) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 8000,
        color: 'warning',
        btnColor: 'buttonText',
        baseError: 'Submodel inserted with synchronization warning.',
        extendedError: `Failed to synchronize Submodel descriptor for '${submodel.id}'.`,
      })
    }

    return success
  }

  function createEndpoints (href: string, type: string): Array<Endpoint> {
    let protocol: string | null = null
    try {
      const url = new URL(href)
      protocol = url.protocol.replace(/:$/, '')
    } catch {
      // If href is not a valid absolute URL, keep protocol null.
    }

    const protocolInformation = new ProtocolInformation(href, null, protocol)
    return [new Endpoint(type, protocolInformation)]
  }

  function isValidJson (jsonString: string): boolean {
    try {
      JSON.parse(jsonString)
      return true
    } catch {
      return false
    }
  }

  function closeDialog (): void {
    clearForm()
    jsonInsertDialog.value = false
  }

  function clearForm (): void {
    jsonInput.value = ''
  }

  function clearErrorMessages (): void {
    jsonInputErrors.value = []
  }
</script>
