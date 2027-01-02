// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDppApiClient } from '@/composables/Client/DppApiClient'

const mocks = vi.hoisted(() => ({
  getRequest: vi.fn(),
  dppApiUrl: 'https://dpp.example/',
}))

vi.mock('@/composables/RequestHandling', () => ({
  useRequestHandling: () => ({ getRequest: mocks.getRequest }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    get getDppApiURL () {
      return mocks.dppApiUrl
    },
  }),
}))

const dpp = { digitalProductPassportId: 'urn:dpp/1' }

function response (status: number, contentType: string, data: unknown = dpp) {
  return { success: status === 200, status, data, raw: { headers: new Headers({ 'Content-Type': contentType }) } }
}

describe('DppApiClient', () => {
  beforeEach(() => {
    mocks.getRequest.mockReset()
    mocks.dppApiUrl = 'https://dpp.example/'
  })

  it('finds a DPP by the URL-encoded AAS ID', async () => {
    mocks.getRequest.mockResolvedValueOnce(response(200, 'application/json'))

    expect(await useDppApiClient().hasDpp('urn:aas/1', 'urn:asset/1')).toBe(true)
    expect(mocks.getRequest).toHaveBeenCalledTimes(1)
    expect(mocks.getRequest).toHaveBeenCalledWith('https://dpp.example/v1/dpps/urn%3Aaas%2F1', expect.any(String), true)
  })

  it('falls back to the global asset ID as product ID', async () => {
    mocks.getRequest
      .mockResolvedValueOnce({ success: false, status: 404 })
      .mockResolvedValueOnce(response(200, 'application/json'))

    expect(await useDppApiClient().hasDpp('urn:aas/1', 'urn:asset/1')).toBe(true)
    expect(mocks.getRequest).toHaveBeenLastCalledWith(
      'https://dpp.example/v1/dppsByProductId/urn%3Aasset%2F1', expect.any(String), true,
    )
  })

  it('needs a 200 with JSON content', async () => {
    mocks.getRequest
      .mockResolvedValueOnce(response(200, 'text/html'))
      .mockResolvedValueOnce(response(204, 'application/json'))

    expect(await useDppApiClient().hasDpp('urn:aas/1', 'urn:asset/1')).toBe(false)
  })

  it('requests nothing without a DPP API URL or global asset ID fallback', async () => {
    mocks.getRequest.mockResolvedValue({ success: false, status: 404 })

    expect(await useDppApiClient().hasDpp('urn:aas/1')).toBe(false)
    expect(mocks.getRequest).toHaveBeenCalledTimes(1)

    mocks.dppApiUrl = ''
    expect(await useDppApiClient().hasDpp('urn:aas/1', 'urn:asset/1')).toBe(false)
    expect(mocks.getRequest).toHaveBeenCalledTimes(1)
  })

  it('returns the DPP itself, but no JSON that is not an object', async () => {
    mocks.getRequest.mockResolvedValueOnce(response(200, 'application/json'))
    expect(await useDppApiClient().fetchDpp('urn:aas/1')).toEqual(dpp)

    mocks.getRequest.mockResolvedValueOnce(response(200, 'application/json', ['not', 'a', 'dpp']))
    expect(await useDppApiClient().fetchDpp('urn:aas/1')).toBeUndefined()
  })
})
