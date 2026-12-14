// SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { InfrastructureConfig } from '@/types/Infrastructure'
import type { types as aasTypes } from '@aas-core-works/aas-core3.1-typescript'
import { jsonization } from '@aas-core-works/aas-core3.1-typescript'
import { useIDUtils } from '@/composables/IDUtils'
import { type RequestResult, useRequestHandling } from '@/composables/RequestHandling'
import { useAASStore } from '@/store/AASDataStore'
import { useInfrastructureStore } from '@/store/InfrastructureStore'
import { SUBMODEL_NOT_AUTHORIZED_ID_SHORT } from '@/utils/AAS/SubmodelUtils'
import { AAS_REPOSITORY_ENDPOINT_PATH, endpointUrl, resourceUrl, SUBMODEL_REPOSITORY_ENDPOINT_PATH } from '@/utils/EndpointUrls'
import { getActiveComponentUrlForTemplate, usesSubmodelSuperpath } from '@/utils/InfrastructureUtils'

export function useSMRepositoryClient () {
  // Stores
  const infrastructureStore = useInfrastructureStore()
  const aasStore = useAASStore()

  // Composables
  const {
    getRequest,
    postRequest,
    putRequest,
    deleteRequest,
    consumeLastRequestFailureStatus,
    consumeLastRequestFailureDetails,
  } = useRequestHandling()
  const { generateUUIDFromString } = useIDUtils()

  function ensureWriteSuccess (response: any): boolean {
    return response?.success === true
  }

  // Computed Properties
  const submodelRepoUrl = computed(() => infrastructureStore.getSubmodelRepoURL)
  const aasRepositoryUrl = computed(() => infrastructureStore.getAASRepoURL)
  const selectedInfrastructure = computed(() => infrastructureStore.getSelectedInfrastructure)

  // Endpoint of an AAS in the AAS Repository of the given or the selected infrastructure, for the Submodel superpath
  function getAasEndpointById (aasId: string, infrastructure?: InfrastructureConfig): string {
    const aasRepoUrl = infrastructure ? getActiveComponentUrlForTemplate(infrastructure, 'AASRepo') : aasRepositoryUrl.value
    return resourceUrl(aasRepoUrl, AAS_REPOSITORY_ENDPOINT_PATH, aasId)
  }

  function shouldUseAasSuperpath (infrastructure?: InfrastructureConfig): boolean {
    return usesSubmodelSuperpath(infrastructure ?? selectedInfrastructure.value)
  }

  /**
   * Returns the '/submodels' endpoint of the Submodel Repository of the given or the selected infrastructure.
   *
   * @param {InfrastructureConfig} [infrastructure] - Infrastructure to use instead of the selected one.
   * @returns {string} The '/submodels' endpoint, or an empty string if no Submodel Repository is configured.
   */
  function getSubmodelsUrl (infrastructure?: InfrastructureConfig): string {
    return endpointUrl(submodelRepositoryUrlOf(infrastructure), SUBMODEL_REPOSITORY_ENDPOINT_PATH)
  }

  // URL of the Submodel Repository of the given infrastructure, or the one of the selected infrastructure from the store
  function submodelRepositoryUrlOf (infrastructure?: InfrastructureConfig): string {
    return infrastructure ? getActiveComponentUrlForTemplate(infrastructure, 'SubmodelRepo') : submodelRepoUrl.value
  }

  function getAasEndpointForSubmodel (aasId?: string, infrastructure?: InfrastructureConfig): string {
    if (infrastructure) {
      // The selected AAS belongs to the selected infrastructure, not to the given one
      return getAasEndpointById(aasId ?? '', infrastructure)
    }

    const selectedAas = aasStore.getSelectedAAS
    const selectedAasId = typeof selectedAas?.id === 'string' ? selectedAas.id.trim() : ''
    const effectiveAasId = aasId?.trim() || selectedAasId

    if (effectiveAasId === '') {
      return ''
    }

    if (
      selectedAasId === effectiveAasId
      && typeof selectedAas?.path === 'string'
      && selectedAas.path.trim() !== ''
    ) {
      return selectedAas.path.trim()
    }

    return getAasEndpointById(effectiveAasId)
  }

  function getSuperpathSmEndpointById (smId: string, aasId?: string, infrastructure?: InfrastructureConfig): string {
    const failResponse = ''

    if (!smId) {
      return failResponse
    }

    smId = smId.trim()

    if (smId === '') {
      return failResponse
    }

    const aasEndpoint = getAasEndpointForSubmodel(aasId, infrastructure)
    if (aasEndpoint === '') {
      return failResponse
    }

    return resourceUrl(aasEndpoint, SUBMODEL_REPOSITORY_ENDPOINT_PATH, smId)
  }

  /**
   * Fetches a list of all available Submodels (SMs).
   *
   * @async
   * @returns {Promise<Array<any>>} A promise that resolves to an array of SMs.
   * An empty array is returned if the request fails or no SMs are found.
   */
  async function fetchSmList (): Promise<Array<any>> {
    const failResponse = [] as Array<any>

    const smRepoPath = getSubmodelsUrl()
    if (smRepoPath === '') {
      return failResponse
    }
    const smRepoContext = 'retrieving all SMs'
    const disableMessage = false
    try {
      const smRepoResponse = await getRequest(smRepoPath, smRepoContext, disableMessage)
      if (smRepoResponse.success && smRepoResponse.data.result && smRepoResponse.data.result.length > 0) {
        return smRepoResponse.data.result
      }
    } catch (error) {
      console.warn(error)
      return failResponse
    }

    return failResponse
  }

  /**
   * Fetches a Submodel (SM) by the provided SM ID.
   *
   * @async
   * @param {string} smId - The ID of the SM to fetch.
   * @param {string} [aasId] - The ID of the AAS containing the SM (needed for shell superpaths).
   * @param {InfrastructureConfig} [infrastructure] - Infrastructure to read from instead of the selected one.
   * @returns {Promise<any>} A promise that resolves to a SM.
   */
  async function fetchSmById (smId: string, aasId?: string, infrastructure?: InfrastructureConfig): Promise<any> {
    const failResponse = {} as any

    if (!smId) {
      return failResponse
    }

    smId = smId.trim()

    if (smId === '') {
      return failResponse
    }

    const smEndpoint = getSmEndpointById(smId, aasId, infrastructure)

    if (smEndpoint && smEndpoint.trim() !== '') {
      return fetchSm(smEndpoint.trim(), infrastructure)
    }

    return failResponse
  }

  /**
   * Fetches a Submodel (SM) by the provided SM endpoint.
   *
   * @async
   * @param {string} smEndpoint - The endpoint URL of the SM to fetch.
   * @param {InfrastructureConfig} [infrastructure] - Infrastructure whose credentials authorize the request.
   * @returns {Promise<any>} A promise that resolves to a SM.
   */
  async function fetchSm (smEndpoint: string, infrastructure?: InfrastructureConfig): Promise<any> {
    const failResponse = {} as any

    if (!smEndpoint) {
      return failResponse
    }

    smEndpoint = smEndpoint.trim()

    if (smEndpoint === '') {
      return failResponse
    }

    if (smEndpoint.includes('/submodel-elements/')) {
      // smEndoint seems to be an SME endpoint
      return fetchSme(smEndpoint)
    }

    const smRepoPath = smEndpoint
    const smRepoContext = 'retrieving SM'
    const disableMessage = true
    try {
      const smRepoResponse = await getRequest(
        smRepoPath,
        smRepoContext,
        disableMessage,
        new Headers(),
        undefined,
        'auto',
        infrastructure ? { infrastructure } : undefined,
      )
      if (smRepoResponse.blocked) {
        return failResponse
      }
      const smRepoBadRequestError = Array.isArray(smRepoResponse.data)
        ? smRepoResponse.data.some((message: any) => Number(message.code) === 400)
        : false
      const smRepoAuthorizationError = Array.isArray(smRepoResponse.data)
        ? smRepoResponse.data.some((message: any) => [401, 403].includes(Number(message.code)))
        : false
      const smRepoNotFoundError = Array.isArray(smRepoResponse.data)
        ? smRepoResponse.data.some((message: any) => Number(message.code) === 404)
        : false
      const responseStatus = Number(smRepoResponse.status)

      if (smRepoAuthorizationError || [401, 403].includes(responseStatus)) {
        return {
          id: generateUUIDFromString(smEndpoint),
          idShort: SUBMODEL_NOT_AUTHORIZED_ID_SHORT,
          modelType: 'Submodel',
          semanticId: null,
          description: [],
          displayName: [],
          submodelElements: [],
          path: smEndpoint,
          endpoints: [{ protocolInformation: { href: smEndpoint }, interface: 'SUBMODEL-3.0' }],
        }
      }

      if (smRepoBadRequestError || smRepoNotFoundError || [400, 404].includes(responseStatus)) {
        return {}
      }

      if (smRepoResponse?.success && smRepoResponse?.data && Object.keys(smRepoResponse?.data).length > 0) {
        const sm = smRepoResponse.data

        // Add endpoint to SM
        sm.endpoints = [{ protocolInformation: { href: smEndpoint }, interface: 'SUBMODEL-3.0' }]

        return sm
      } else {
        return {
          id: generateUUIDFromString(smEndpoint),
          idShort: 'Submodel not found',
          modelType: 'Submodel',
          semanticId: null,
          description: [],
          displayName: [],
          submodelElements: [],
          path: smEndpoint,
          endpoints: [{ protocolInformation: { href: smEndpoint }, interface: 'SUBMODEL-3.0' }],
        }
      }
    } catch (error) {
      console.warn(error)
      return failResponse
    }
  }

  /**
   * Fetches a Submodel Element (SME) by the provided SME path.
   *
   * @async
   * @param {string} smePath - The path URL of the SME to fetch.
   * @returns {Promise<any>} A promise that resolves to a SM.
   */
  async function fetchSme (smePath: string): Promise<any> {
    const failResponse = {} as any

    if (!smePath) {
      return failResponse
    }

    smePath = smePath.trim()

    if (smePath === '') {
      return failResponse
    }

    if (!smePath.includes('/submodel-elements/')) {
      // No valid SME path, maybe just SM endpoint
      return fetchSm(smePath)
    }

    const smRepoPath = smePath
    const smRepoContext = 'retrieving SME'
    const disableMessage = true
    try {
      const smRepoResponse = await getRequest(smRepoPath, smRepoContext, disableMessage)
      if (smRepoResponse.blocked) {
        return failResponse
      }
      const smRepoBadRequestError = Array.isArray(smRepoResponse.data)
        ? smRepoResponse.data.some((message: any) => Number(message.code) === 400)
        : false
      const smRepoAuthorizationError = Array.isArray(smRepoResponse.data)
        ? smRepoResponse.data.some((message: any) => [401, 403].includes(Number(message.code)))
        : false
      const smRepoNotFoundError = Array.isArray(smRepoResponse.data)
        ? smRepoResponse.data.some((message: any) => Number(message.code) === 404)
        : false

      if (smRepoAuthorizationError) {
        return {
          id: generateUUIDFromString(smePath),
          idShort: SUBMODEL_NOT_AUTHORIZED_ID_SHORT,
          modelType: 'Submodel',
          semanticId: null,
          description: [],
          displayName: [],
          submodelElements: [],
          path: smePath,
        }
      }

      if (smRepoBadRequestError || smRepoNotFoundError) {
        return {}
      }

      if (smRepoResponse?.success && smRepoResponse?.data && Object.keys(smRepoResponse?.data).length > 0) {
        const sme = smRepoResponse.data
        return sme
      } else {
        return {
          id: generateUUIDFromString(smePath),
          idShort: 'Submodel not found',
          modelType: 'Submodel',
          semanticId: null,
          description: [],
          displayName: [],
          submodelElements: [],
          path: smePath,
        }
      }
    } catch (error) {
      console.warn(error)
      return failResponse
    }

    return failResponse
  }

  /**
   * Checks if Submodel with provided ID is available (in repository)
   *
   * @async
   * @param {string} smId - The ID of the SM to check.
   * @returns {Promise<boolean>} A promise that resolves to `true` if SM with provided ID is available, otherwise `false`.
   */
  async function smIsAvailableById (smId: string): Promise<boolean> {
    const failResponse = false

    if (!smId) {
      return failResponse
    }

    smId = smId.trim()

    if (smId === '') {
      return failResponse
    }

    const smEndpoint = getSmEndpointById(smId)

    if (smEndpoint && smEndpoint.trim() !== '') {
      return await smIsAvailable(smEndpoint.trim())
    }

    return failResponse
  }

  /**
   * Checks if Submodel (SM) is available for provided SM endpoint
   *
   * @async
   * @param {string} smEndpopint - The endpoint URL of the SM to check.
   * @returns {Promise<boolean>} A promise that resolves to `true` if SM with provided endpoint is available, otherwise `false`.
   */
  async function smIsAvailable (smEndpopint: string): Promise<boolean> {
    const failResponse = false

    if (!smEndpopint) {
      return failResponse
    }

    smEndpopint = smEndpopint.trim()

    if (smEndpopint === '') {
      return failResponse
    }

    const smRepoPath = smEndpopint
    const smRepoContext = 'evaluating SM Status'
    const disableMessage = true

    try {
      const smRepoResponse = await getRequest(smRepoPath, smRepoContext, disableMessage)
      if (
        smRepoResponse?.success
        && smRepoResponse?.data
        && Object.keys(smRepoResponse?.data).length > 0
        && smRepoResponse.status < 400
      ) {
        return true
      }
    } catch (error) {
      console.warn(error)
      return failResponse
    }

    return failResponse
  }

  /**
   * Checks if Submodel Element (SME) is available for provided SME path
   *
   * @async
   * @param {string} smePath - The path of the SME to check.
   * @returns {Promise<boolean>} A promise that resolves to `true` if SME with provided path is available, otherwise `false`.
   */
  async function smeIsAvailable (smePath: string): Promise<boolean> {
    return smIsAvailable(smePath)
  }

  /**
   * Retrieves the Submodel (SM) endpoint URL by its ID.
   *
   * Just concats SM repository URL (from the store) with the Base64UrlEncoded provided SM ID.
   *
   * @param {string} smId - The ID of the SM to retrieve the endpoint for.
   * @param {string} [aasId] - The ID of the AAS containing the SM (needed for shell superpaths).
   * @param {InfrastructureConfig} [infrastructure] - Infrastructure to use instead of the selected one.
   * @returns {string} The SM endpoint.
   */
  function getSmEndpointById (smId: string, aasId?: string, infrastructure?: InfrastructureConfig): string {
    const failResponse = ''

    if (!smId) {
      return failResponse
    }

    smId = smId.trim()

    if (smId === '') {
      return failResponse
    }

    if (shouldUseAasSuperpath(infrastructure)) {
      return getSuperpathSmEndpointById(smId, aasId, infrastructure)
    }

    return resourceUrl(submodelRepositoryUrlOf(infrastructure), SUBMODEL_REPOSITORY_ENDPOINT_PATH, smId)
  }

  async function postSubmodel (
    submodel: aasTypes.Submodel,
    suppressRequestErrorMessage = false,
    aasId?: string,
  ): Promise<boolean> {
    const failResponse = false

    if (shouldUseAasSuperpath()) {
      const path = getSuperpathSmEndpointById(submodel.id, aasId)
      if (path === '') {
        return failResponse
      }

      const jsonSubmodel = jsonization.toJsonable(submodel)
      const context = 'creating Submodel via AAS superpath'
      const disableMessage = suppressRequestErrorMessage
      const headers = new Headers()
      headers.append('Content-Type', 'application/json')
      const body = JSON.stringify(jsonSubmodel)

      const response = await putRequest(path, body, headers, context, disableMessage)
      return response.success
    }

    const path = getSubmodelsUrl()
    if (path === '') {
      return failResponse
    }

    // Convert Submodel to JSON
    const jsonSubmodel = jsonization.toJsonable(submodel)
    // console.log('postSubmodel()', jsonSubmodel);

    const context = 'creating Submodel'
    const disableMessage = suppressRequestErrorMessage
    const headers = new Headers()
    headers.append('Content-Type', 'application/json')
    const body = JSON.stringify(jsonSubmodel)

    const response = await postRequest(path, body, headers, context, disableMessage)
    return response.success
  }

  /**
   * Creates the Submodel in the Submodel Repository of the given infrastructure with its credentials
   * (AAS superpaths aren't supported). The request handling shows no error message for an infrastructure
   * other than the selected one, so the caller shows the failure from the returned result.
   *
   * @param {aasTypes.Submodel} submodel - The Submodel to create.
   * @param {InfrastructureConfig} infrastructure - The infrastructure to create the Submodel in.
   * @returns {Promise<RequestResult>} The result of the request, `failureKind: 'configuration'` without a Submodel Repository.
   */
  async function postSubmodelToInfrastructure (
    submodel: aasTypes.Submodel,
    infrastructure: InfrastructureConfig,
  ): Promise<RequestResult> {
    const path = getSubmodelsUrl(infrastructure)
    if (path === '') {
      return { success: false, failureKind: 'configuration' }
    }

    const headers = new Headers()
    headers.append('Content-Type', 'application/json')
    const body = JSON.stringify(jsonization.toJsonable(submodel))

    return postRequest(path, body, headers, 'creating Submodel', true, false, undefined, { infrastructure })
  }

  async function putSubmodel (
    submodel: aasTypes.Submodel,
    suppressRequestErrorMessage = false,
    aasId?: string,
  ): Promise<boolean> {
    if (shouldUseAasSuperpath()) {
      const path = getSuperpathSmEndpointById(submodel.id, aasId)
      return putSubmodelAtResolvedPath(
        submodel,
        path,
        suppressRequestErrorMessage,
        'updating Submodel via AAS superpath',
      )
    }

    const path = resourceUrl(submodelRepoUrl.value, SUBMODEL_REPOSITORY_ENDPOINT_PATH, submodel.id)
    if (path === '') {
      return false
    }

    return putSubmodelAtPath(submodel, path, suppressRequestErrorMessage)
  }

  async function putSubmodelAtPath (
    submodel: aasTypes.Submodel,
    smEndpoint: string,
    suppressRequestErrorMessage = false,
  ): Promise<boolean> {
    return putSubmodelAtResolvedPath(
      submodel,
      smEndpoint,
      suppressRequestErrorMessage,
      'updating Submodel',
    )
  }

  async function putSubmodelAtResolvedPath (
    submodel: aasTypes.Submodel,
    smEndpoint: string,
    suppressRequestErrorMessage: boolean,
    context: string,
  ): Promise<boolean> {
    const path = smEndpoint?.trim()
    if (!path) {
      return false
    }

    const jsonSubmodel = jsonization.toJsonable(submodel)
    const headers = new Headers()
    headers.append('Content-Type', 'application/json')
    const body = JSON.stringify(jsonSubmodel)

    const response = await putRequest(path, body, headers, context, suppressRequestErrorMessage)
    return ensureWriteSuccess(response)
  }

  /**
   * Deletes a Submodel by the provided Submodel ID.
   *
   * @async
   * @param {string} submodelId - The ID of the Submodel to delete.
   * @returns {Promise<boolean>} A promise that resolves to a boolean indicating success.
   */
  async function deleteSubmodelById (submodelId: string, aasId?: string): Promise<boolean> {
    const failResponse = false

    if (!submodelId) {
      return failResponse
    }

    submodelId = submodelId.trim()

    if (submodelId === '') {
      return failResponse
    }

    const smEndpoint = getSmEndpointById(submodelId, aasId)

    if (smEndpoint && smEndpoint.trim() !== '') {
      const path = smEndpoint
      const context = 'deleting Submodel'
      const disableMessage = false
      const response = await deleteRequest(path, new Headers(), context, disableMessage)
      return response.success
    }

    return failResponse
  }

  /**
   * Deletes a Submodel by the provided Submodel endpoint.
   *
   * @async
   * @param {string} submodelEndpoint - The endpoint URL of the Submodel to delete.
   * @returns {Promise<boolean>} A promise that resolves to a boolean indicating success.
   */
  async function deleteSubmodel (submodelEndpoint: string): Promise<boolean> {
    const failResponse = false

    if (!submodelEndpoint) {
      return failResponse
    }

    submodelEndpoint = submodelEndpoint.trim()

    if (submodelEndpoint === '') {
      return failResponse
    }

    const path = submodelEndpoint
    const context = 'deleting Submodel'
    const disableMessage = false
    const response = await deleteRequest(path, new Headers(), context, disableMessage)
    return response.success
  }

  async function postSubmodelElement (
    submodelElement: aasTypes.ISubmodelElement,
    submodelId: string,
    idShortPath?: string,
    suppressRequestErrorMessage = false,
    aasId?: string,
  ): Promise<boolean> {
    const failResponse = false

    if (shouldUseAasSuperpath()) {
      const smEndpoint = getSuperpathSmEndpointById(submodelId, aasId)
      if (smEndpoint === '') {
        return failResponse
      }

      const jsonSubmodelElement = jsonization.toJsonable(submodelElement)
      const context = 'creating Submodel Element via AAS superpath'
      const disableMessage = suppressRequestErrorMessage
      const path = smEndpoint + '/submodel-elements' + (idShortPath ? '/' + idShortPath : '')
      const headers = new Headers()
      headers.append('Content-Type', 'application/json')
      const body = JSON.stringify(jsonSubmodelElement)

      const response = await postRequest(path, body, headers, context, disableMessage)
      return ensureWriteSuccess(response)
    }

    const smEndpoint = resourceUrl(submodelRepoUrl.value, SUBMODEL_REPOSITORY_ENDPOINT_PATH, submodelId)
    if (smEndpoint === '') {
      return failResponse
    }

    // Convert SME to JSON
    const jsonSubmodelElement = jsonization.toJsonable(submodelElement)
    // console.log('postSubmodel()', jsonSubmodel);

    const context = 'creating Submodel Element'
    const disableMessage = suppressRequestErrorMessage
    const path = smEndpoint + '/submodel-elements' + (idShortPath ? '/' + idShortPath : '')
    const headers = new Headers()
    headers.append('Content-Type', 'application/json')
    const body = JSON.stringify(jsonSubmodelElement)

    const response = await postRequest(path, body, headers, context, disableMessage)
    return ensureWriteSuccess(response)
  }

  async function putSubmodelElement (
    submodelElement: aasTypes.ISubmodelElement,
    path: string,
    suppressRequestErrorMessage = false,
  ): Promise<boolean> {
    // Convert SME to JSON
    const jsonSubmodelElement = jsonization.toJsonable(submodelElement)

    const context = 'updating Submodel Element'
    const disableMessage = suppressRequestErrorMessage
    const headers = new Headers()
    headers.append('Content-Type', 'application/json')
    const body = JSON.stringify(jsonSubmodelElement)

    const response = await putRequest(path, body, headers, context, disableMessage)
    return ensureWriteSuccess(response)
  }

  async function putAttachmentFile (file: File, path: string, suppressRequestErrorMessage = false): Promise<boolean> {
    // Create formData
    const formData = new FormData()
    formData.append('file', file)
    formData.append('fileName', file.name)

    const context = 'uploading file attachment'
    const disableMessage = suppressRequestErrorMessage
    const requestPath = path + '/attachment'
    const headers = new Headers()
    const body = formData

    // Send Request to upload the file
    const response = await putRequest(requestPath, body, headers, context, disableMessage)
    return ensureWriteSuccess(response)
  }

  async function fetchAttachmentFile (path: string, responseType: 'auto' | 'blob' = 'auto'): Promise<Blob | undefined> {
    const failResponse = undefined

    const context = 'fetching file attachment'
    const disableMessage = true
    const requestPath = path + '/attachment'

    try {
      const response = await getRequest(requestPath, context, disableMessage, new Headers(), {}, responseType)
      if (response.success && response.data) {
        return response.data
      }
    } catch (error) {
      console.warn(error)
      return failResponse
    }

    return failResponse
  }

  return {
    fetchSmList,
    fetchSmById,
    fetchSm,
    fetchSme,
    smIsAvailableById,
    smIsAvailable,
    smeIsAvailable,
    getSmEndpointById,
    postSubmodel,
    postSubmodelToInfrastructure,
    putSubmodel,
    putSubmodelAtPath,
    deleteSubmodelById,
    deleteSubmodel,
    postSubmodelElement,
    putSubmodelElement,
    putAttachmentFile,
    fetchAttachmentFile,
    consumeLastRequestFailureStatus,
    consumeLastRequestFailureDetails,
  }
}
