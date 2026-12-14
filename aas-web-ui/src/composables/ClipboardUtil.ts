// SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { JsonValue } from '@aas-core-works/aas-core3.1-typescript/jsonization'
import { types as aasTypes, jsonization } from '@aas-core-works/aas-core3.1-typescript'
import { useRoute, useRouter } from 'vue-router'
import { useSubmodelCreationGuard } from '@/composables/AAS/SubmodelCreationGuard'
import { useAASRepositoryClient } from '@/composables/Client/AASRepositoryClient'
import { useSMRepositoryClient } from '@/composables/Client/SMRepositoryClient'
import { useIDUtils } from '@/composables/IDUtils'
import { useAASStore } from '@/store/AASDataStore'
import { useClipboardStore } from '@/store/ClipboardStore'
import { useNavigationStore } from '@/store/NavigationStore'
import { cleanObjectRecursively } from '@/utils/AAS/cleanTreeObject'
import { getCreatedSubmodelElementPath } from '@/utils/AAS/SubmodelElementPathUtils'
import { isChildTypeAllowed } from '@/utils/AAS/SubmodelElementRegistry'
import { base64Decode } from '@/utils/EncodeDecodeUtils'

export function useClipboardUtil () {
  // Vue Router
  const route = useRoute()
  const { canCreateSubmodel } = useSubmodelCreationGuard()
  const router = useRouter()

  // Store
  const aasStore = useAASStore()
  const clipboardStore = useClipboardStore()
  const navigationStore = useNavigationStore()

  // composables
  const { postSubmodel, postSubmodelElement, getSmEndpointById } = useSMRepositoryClient()
  const { putAas } = useAASRepositoryClient()
  const { generateIri } = useIDUtils()

  // Computed properties
  const selectedAAS = computed(() => aasStore.getSelectedAAS)

  async function copyToClipboard (value: string, valueName: string, iconReference: { value: string }): Promise<void> {
    if (!value) {
      return
    }

    // Keep the ORIGINAL icon value
    const originalIcon = iconReference.value

    iconReference.value = 'mdi-check'

    // copy value to clipboard
    try {
      await navigator.clipboard.writeText(value)

      // open Snackbar to inform the user that the path was copied to the clipboard
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 2000,
        color: 'success',
        btnColor: 'buttonText',
        text: (valueName.trim() === '' ? '\'' + value + '\'' : valueName) + ' copied to Clipboard.',
      })
    } catch {
      // Revert immediately on failure
      iconReference.value = originalIcon

      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 4000,
        color: 'false',
        btnColor: 'buttonText',
        text: 'Failed to copy JSON to Clipboard.',
      })
    }

    // set the clipboard tooltip to false after 1.5 seconds
    setTimeout(() => {
      iconReference.value = originalIcon
    }, 1500)
  }

  async function copyJsonToClipboard (value: unknown, valueName: string, iconReference: { value: string }, shouldClean = true): Promise<void> {
    if (!value) {
      return
    }

    // Keep the ORIGINAL icon value
    const originalIcon = iconReference.value

    // Todo: seems like when copying a company (as object) the endpoints are omitted, since cleanObjectRecursively is removing endpoints
    // Clean the JSON object recursively
    const cleanedValue = shouldClean ? cleanObjectRecursively(value) : value

    iconReference.value = 'mdi-check'

    // copy value to clipboard
    try {
      await navigator.clipboard.writeText(JSON.stringify(cleanedValue, null, 2))

      // open Snackbar to inform the user that the path was copied to the clipboard
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 2000,
        color: 'success',
        btnColor: 'buttonText',
        text:
                (valueName.trim() === ''
                  ? (typeof cleanedValue === 'object' && cleanedValue !== null && 'modelType' in cleanedValue
                      ? (cleanedValue as { modelType?: string }).modelType || 'JSON'
                      : 'JSON')
                  : valueName) + ' copied to Clipboard.',
      })
    } catch {
      // Revert immediately on failure
      iconReference.value = originalIcon

      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 4000,
        color: 'false',
        btnColor: 'buttonText',
        text: 'Failed to copy JSON to Clipboard.',
      })
    }

    setTimeout(() => {
      iconReference.value = originalIcon
    }, 1500)
  }

  function pasteElement (item?: unknown): void {
    const clipboardElement = clipboardStore.getClipboardContent() as any

    if (!clipboardElement) {
      return
    }

    if (clipboardElement.modelType === 'Submodel') {
      insertSubmodel(clipboardElement)
    } else {
      insertSubmodelElement(clipboardElement, item)
    }
  }

  async function insertSubmodel (json: JsonValue): Promise<void> {
    // Parse JSON to Submodel
    const instanceOrError = jsonization.submodelFromJsonable(json)
    if (instanceOrError.error !== null) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 4000,
        color: 'error',
        btnColor: 'buttonText',
        text: 'Error parsing Submodel: ' + instanceOrError.error,
      })
      return
    }
    const submodel = instanceOrError.mustValue()

    // Create new unique ID for the Submodel
    submodel.id = generateIri('Submodel')

    if (!await canCreateSubmodel()) {
      return
    }

    // Create Submodel
    await postSubmodel(submodel)
    // Add Submodel Reference to AAS
    await addSubmodelReferenceToAas(submodel)
    // Fetch and dispatch Submodel
    const query = structuredClone(route.query)
    query.path = getSmEndpointById(submodel.id)
    router.push({ query })

    navigationStore.dispatchTriggerTreeviewReload()
  }

  async function insertSubmodelElement (json: JsonValue, parentElement: any): Promise<void> {
    if (!parentElement) {
      return
    }

    const instanceOrError = jsonization.submodelElementFromJsonable(json)
    if (instanceOrError.error !== null) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 4000,
        color: 'error',
        btnColor: 'buttonText',
        text: 'Error parsing SubmodelElement: ' + instanceOrError.error,
      })
      return
    }
    const submodelElement = instanceOrError.mustValue()

    const childModelType = (json as { modelType?: string }).modelType || ''
    if (!isChildTypeAllowed(parentElement, childModelType)) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 4000,
        color: 'error',
        btnColor: 'buttonText',
        text: parentElement.modelType === 'AnnotatedRelationshipElement'
          ? 'Only DataElement types are allowed as AnnotatedRelationshipElement annotations.'
          : `${childModelType} is not compatible with this parent element.`,
      })
      return
    }

    // In case the SubmodelElement has an idShort, add "_copy" to the end
    if (submodelElement.idShort) {
      submodelElement.idShort += '_copy'
    }

    if (parentElement.modelType === 'Submodel') {
      // Create the property on the parent Submodel
      await postSubmodelElement(submodelElement, parentElement.id)

      // Navigate to the new property
      const query = structuredClone(route.query)
      query.path = parentElement.path + '/submodel-elements/' + submodelElement.idShort
      router.push({
        query,
      })
    } else {
      // Extract the submodel ID and the idShortPath from the parentElement path
      const splitted = parentElement.path.split('/submodel-elements/')
      const submodelId = base64Decode(splitted[0].split('/submodels/', 2)[1])
      const idShortPath = splitted[1]

      // Create the property on the parent element
      await postSubmodelElement(submodelElement, submodelId, idShortPath)

      const createdPath = getCreatedSubmodelElementPath(parentElement, submodelElement.idShort)
      if (createdPath) {
        const query = structuredClone(route.query)
        query.path = createdPath
        router.push({
          query,
        })
      }
    }

    navigationStore.dispatchTriggerTreeviewReload()
  }

  async function addSubmodelReferenceToAas (submodel: aasTypes.Submodel): Promise<void> {
    if (selectedAAS.value === null) {
      return
    }
    const localAAS = { ...selectedAAS.value }
    const instanceOrError = jsonization.assetAdministrationShellFromJsonable(localAAS)
    if (instanceOrError.error !== null) {
      console.error('Error parsing AAS:', instanceOrError.error)
      return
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
    await putAas(aas)

    // Update AAS in Store
    aasStore.dispatchSelectedAAS(localAAS)
  }

  return {
    copyToClipboard,
    copyJsonToClipboard,
    cleanObjectRecursively,
    pasteElement,
  }
}
