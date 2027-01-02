// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useRequestHandling } from '@/composables/RequestHandling'
import { useInfrastructureStore } from '@/store/InfrastructureStore'
import { normalizeEndpointUrl } from '@/utils/url'

export function useDppApiClient () {
  const { getRequest } = useRequestHandling()
  const infrastructureStore = useInfrastructureStore()

  /**
   * Fetches the DPP for the AAS ID or, failing that, for the global asset ID as product ID.
   * The DPP API takes identifiers URL-encoded, not base64-encoded.
   * @returns the DPP in compressed representation, or undefined if the DPP API holds none
   */
  async function fetchDpp (aasId: string, globalAssetId?: string): Promise<Record<string, unknown> | undefined> {
    const baseUrl = normalizeEndpointUrl(infrastructureStore.getDppApiURL)
    if (baseUrl === '') {
      return undefined
    }

    const urls = [`${baseUrl}/v1/dpps/${encodeURIComponent(aasId)}`]
    if (globalAssetId?.trim()) {
      urls.push(`${baseUrl}/v1/dppsByProductId/${encodeURIComponent(globalAssetId)}`)
    }

    for (const url of urls) {
      const response = await getRequest(url, 'fetching a DPP', true)
      const data = response?.data
      if (
        response?.status === 200
        && /json/i.test(response.raw?.headers?.get('Content-Type') ?? '')
        && typeof data === 'object' && data !== null && !Array.isArray(data)
      ) {
        return data
      }
    }
    return undefined
  }

  /** Whether the DPP API holds a DPP for the AAS ID or, failing that, for the global asset ID as product ID */
  async function hasDpp (aasId: string, globalAssetId?: string): Promise<boolean> {
    return (await fetchDpp(aasId, globalAssetId)) !== undefined
  }

  return { fetchDpp, hasDpp }
}
