// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useEdcAssetTypeQuery } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetTypeQuery'

const mocks = vi.hoisted(() => ({
  queryAssets: vi.fn(),
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({ queryAssets: mocks.queryAssets }),
}))

const assetsOf = (ids: string[]) => ids.map(id => ({ '@id': id }))
const idOperand = 'https://w3id.org/edc/v0.0.1/ns/id'

describe('EdcAssetTypeQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requests a page for a filter evaluated in the browser and filters its assets', async () => {
    const page = Array.from({ length: 500 }, (_, index) => `${index === 7 ? 'push' : 'data'}-asset-${index}`)
    mocks.queryAssets
      .mockResolvedValueOnce({ success: true, data: assetsOf(page) })
      .mockResolvedValueOnce({ success: true, data: assetsOf(['push-asset-500']) })
    const { queryAssetsOfTypePage } = useEdcAssetTypeQuery()

    const result = await queryAssetsOfTypePage('proxy-a', 'pushAsset', { offset: 0, limit: 50, search: 'asset' })

    expect(result).toEqual({ success: true, data: assetsOf(['push-asset-7', 'push-asset-500']), hasMore: false, nextOffset: 501 })
    expect(mocks.queryAssets).toHaveBeenCalledTimes(2)
    expect(mocks.queryAssets).toHaveBeenNthCalledWith(2, 'proxy-a', {
      querySpec: expect.objectContaining({
        offset: 500,
        limit: 500,
        filterExpression: [expect.objectContaining({ operandLeft: idOperand, operator: 'ilike', operandRight: '%asset%' })],
      }),
    })
  })

  it('requests a page of a filter evaluated by the EDC', async () => {
    mocks.queryAssets.mockResolvedValueOnce({ success: true, data: assetsOf(['dtr-1', 'dtr-2']) })
    const { queryAssetsOfTypePage } = useEdcAssetTypeQuery()

    const result = await queryAssetsOfTypePage('proxy-a', 'digitalTwinRegistry', { offset: 50, limit: 2 })

    expect(result).toEqual({ success: true, data: assetsOf(['dtr-1', 'dtr-2']), hasMore: true })
    expect(mocks.queryAssets).toHaveBeenCalledWith('proxy-a', {
      querySpec: expect.objectContaining({
        offset: 50,
        limit: 2,
        filterExpression: [expect.objectContaining({ operandRight: 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry' })],
      }),
    })
  })

  it('queries all assets of a filter evaluated in the browser', async () => {
    mocks.queryAssets
      .mockResolvedValueOnce({ success: true, data: assetsOf(Array.from({ length: 500 }, (_, index) => `data-asset-${index}`)) })
      .mockResolvedValueOnce({ success: true, data: assetsOf(['push-asset-500', 'data-asset-501']) })
    const { queryAssetsOfType } = useEdcAssetTypeQuery()

    const result = await queryAssetsOfType('proxy-a', 'pushAsset')

    expect(result).toEqual({ success: true, data: assetsOf(['push-asset-500']), hasMore: false })
    expect(mocks.queryAssets).toHaveBeenCalledTimes(2)
  })
})
