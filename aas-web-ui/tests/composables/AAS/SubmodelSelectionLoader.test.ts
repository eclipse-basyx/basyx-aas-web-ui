// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSubmodelSelectionLoader } from '@/composables/AAS/SubmodelSelectionLoader'

const { getSubmodelRefsById, fetchSmById } = vi.hoisted(() => ({
  getSubmodelRefsById: vi.fn(),
  fetchSmById: vi.fn(),
}))

vi.mock('@/composables/AAS/AASHandling', () => ({
  useAASHandling: () => ({ getSubmodelRefsById }),
}))

vi.mock('@/composables/AAS/SMHandling', () => ({
  useSMHandling: () => ({ fetchSmById }),
}))

function submodelRef (id: string) {
  return { type: 'ModelReference', keys: [{ type: 'Submodel', value: id }] }
}

function deferred () {
  let resolve: (value: unknown) => void = () => {}
  const promise = new Promise(res => {
    resolve = res
  })
  return { promise, resolve }
}

describe('useSubmodelSelectionLoader', () => {
  beforeEach(() => {
    getSubmodelRefsById.mockReset()
    fetchSmById.mockReset()
  })

  it('reports loading until every submodel is fetched and selects all of them', async () => {
    const last = deferred()
    getSubmodelRefsById.mockResolvedValue([submodelRef('sm-1'), submodelRef('sm-2')])
    fetchSmById
      .mockResolvedValueOnce({ idShort: 'First' })
      .mockReturnValueOnce(last.promise)

    const { submodelIds, selected, submodelsLoading, loadSubmodels } = useSubmodelSelectionLoader()
    const load = loadSubmodels('aas-1', { aasId: 'aas-1' })
    await flushPromises()

    expect(submodelsLoading.value).toBe(true)
    expect(selected.value).toEqual(['sm-1'])

    last.resolve({})
    await load

    expect(submodelsLoading.value).toBe(false)
    expect(selected.value).toEqual(['sm-1', 'sm-2'])
    expect(submodelIds.value.map(item => item.smIdShort)).toEqual(['First', 'sm-2'])
    expect(fetchSmById).toHaveBeenCalledWith('sm-1', { aasId: 'aas-1' })
  })

  it('drops the results of a load that was superseded by a reset', async () => {
    const pending = deferred()
    getSubmodelRefsById.mockResolvedValue([submodelRef('sm-old')])
    fetchSmById.mockReturnValueOnce(pending.promise)

    const { submodelIds, selected, submodelsLoading, loadSubmodels, resetSubmodels } = useSubmodelSelectionLoader()
    const load = loadSubmodels('aas-1')
    await flushPromises()
    resetSubmodels()

    pending.resolve({ idShort: 'Old' })
    await load

    expect(submodelIds.value).toEqual([])
    expect(selected.value).toEqual([])
    expect(submodelsLoading.value).toBe(false)
  })
})
