// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXEdcQuerySpec } from '@/composables/Client/CatenaXEdcClient'
import { describe, expect, it, vi } from 'vitest'
import {
  EDC_ASSET_ID_OPERAND,
  edcQuerySpec,
  queryAllEdcPages,
  queryEdcPage,
  queryFilteredEdcPage,
} from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPaging'

const typeFilter: CatenaXEdcQuerySpec = {
  filterExpression: [{ operandLeft: 'type', operator: '=', operandRight: 'DigitalTwinRegistry' }],
}

function idsOf (count: number, offset = 0): Array<{ '@id': string }> {
  return Array.from({ length: count }, (_, index) => ({ '@id': `resource-${offset + index}` }))
}

// Resources whose ID is in `matchingIndexes` are push assets, the filter below matches them
function pushAssetsAmong (count: number, offset: number, matchingIndexes: number[]): Array<{ '@id': string }> {
  return idsOf(count, offset).map((resource, index) => matchingIndexes.includes(index) ? { '@id': `push-${offset + index}` } : resource)
}
const isPush = (resource: { '@id': string }) => resource['@id'].startsWith('push-')

describe('EdcPaging', () => {
  it('builds a query spec sorted by ID, with the filter and the search', () => {
    expect(edcQuerySpec({ filter: typeFilter, search: ' dtr ', idOperand: EDC_ASSET_ID_OPERAND }, 100, 50)).toEqual({
      '@context': { '@vocab': 'https://w3id.org/edc/v0.0.1/ns/' },
      '@type': 'QuerySpec',
      'offset': 100,
      'limit': 50,
      'sortField': 'id',
      'sortOrder': 'ASC',
      'filterExpression': [
        { operandLeft: 'type', operator: '=', operandRight: 'DigitalTwinRegistry' },
        { '@type': 'Criterion', 'operandLeft': 'https://w3id.org/edc/v0.0.1/ns/id', 'operator': 'ilike', 'operandRight': '%dtr%' },
      ],
    })
    expect(edcQuerySpec({ search: '  ' }, 0, 50)).not.toHaveProperty('filterExpression')
  })

  it('queries one page and reports whether there may be more', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ success: true, data: idsOf(50) })
      .mockResolvedValueOnce({ success: true, data: idsOf(3) })

    await expect(queryEdcPage(query, { offset: 0, limit: 50, search: 'x' })).resolves.toMatchObject({ hasMore: true })
    await expect(queryEdcPage(query, { offset: 50, limit: 50 })).resolves.toMatchObject({ hasMore: false })
    expect(query).toHaveBeenNthCalledWith(1, expect.objectContaining({
      offset: 0,
      limit: 50,
      filterExpression: [expect.objectContaining({ operandLeft: 'id', operandRight: '%x%' })],
    }))
  })

  it('queries all pages until a page is not full', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ success: true, data: idsOf(500) })
      .mockResolvedValueOnce({ success: true, data: idsOf(2, 500) })

    const result = await queryAllEdcPages(query, { filter: typeFilter })

    expect(result).toMatchObject({ success: true, hasMore: false })
    expect(result.success && result.data).toHaveLength(502)
    expect(query).toHaveBeenCalledTimes(2)
    expect(query).toHaveBeenNthCalledWith(2, expect.objectContaining({ offset: 500, limit: 500, filterExpression: typeFilter.filterExpression }))
  })

  it('filters a page in the browser and continues after all requested resources', async () => {
    const query = vi.fn().mockResolvedValueOnce({ success: true, data: pushAssetsAmong(500, 100, [3, 7, 9]) })

    const result = await queryFilteredEdcPage(query, { offset: 100, limit: 2, search: 'x' }, isPush, { filter: typeFilter })

    // A page of the EDC is large, even for a small page of the list, so a rare match needs few requests
    expect(result).toEqual({ success: true, data: [{ '@id': 'push-103' }, { '@id': 'push-107' }, { '@id': 'push-109' }], hasMore: true, nextOffset: 600 })
    expect(query).toHaveBeenCalledTimes(1)
    expect(query).toHaveBeenCalledWith(expect.objectContaining({
      offset: 100,
      limit: 500,
      filterExpression: [...[typeFilter.filterExpression!].flat(), expect.objectContaining({ operandRight: '%x%' })],
    }))
  })

  it('requests further pages until enough resources match or the list ends', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ success: true, data: pushAssetsAmong(500, 0, [10]) })
      .mockResolvedValueOnce({ success: true, data: pushAssetsAmong(120, 500, [0]) })

    const result = await queryFilteredEdcPage(query, { offset: 0, limit: 50 }, isPush)

    expect(result).toEqual({ success: true, data: [{ '@id': 'push-10' }, { '@id': 'push-500' }], hasMore: false, nextOffset: 620 })
    expect(query).toHaveBeenNthCalledWith(2, expect.objectContaining({ offset: 500, limit: 500 }))
  })

  it('stops a filtered page after a few requests without enough matches, or at a failure', async () => {
    const endless = vi.fn().mockResolvedValue({ success: true, data: idsOf(500) })
    const failing = vi.fn()
      .mockResolvedValueOnce({ success: true, data: pushAssetsAmong(500, 0, [0]) })
      .mockResolvedValueOnce({ success: false, status: 502 })

    await expect(queryFilteredEdcPage(endless, { offset: 0, limit: 50 }, isPush))
      .resolves
      .toEqual({ success: true, data: [], hasMore: true, nextOffset: 5000 })
    expect(endless).toHaveBeenCalledTimes(10)
    await expect(queryFilteredEdcPage(failing, { offset: 0, limit: 50 }, isPush)).resolves.toEqual({ success: false, status: 502 })
  })

  it('sends no further request of a filtered page once its signal is aborted, e.g. by a reload', async () => {
    const abort = new AbortController()
    const query = vi.fn(async () => {
      abort.abort()
      return { success: true as const, data: idsOf(500) }
    })

    const result = await queryFilteredEdcPage(query, { offset: 0, limit: 50, signal: abort.signal }, isPush)

    expect(query).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ success: true, data: [], hasMore: true, nextOffset: 500 })
  })

  it('stops querying all pages at a failure or an endless list', async () => {
    const failing = vi.fn()
      .mockResolvedValueOnce({ success: true, data: idsOf(500) })
      .mockResolvedValueOnce({ success: false, status: 502 })
    const endless = vi.fn().mockResolvedValue({ success: true, data: idsOf(500) })

    await expect(queryAllEdcPages(failing)).resolves.toEqual({ success: false, status: 502 })
    await expect(queryAllEdcPages(endless)).resolves.toMatchObject({ success: false, details: expect.stringContaining('more than') })
    expect(endless).toHaveBeenCalledTimes(100)
  })
})
