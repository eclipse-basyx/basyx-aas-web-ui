// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  fetchCdById: vi.fn(),
}))

vi.mock('@/composables/Client/CDRepositoryClient', () => ({
  useCDRepositoryClient: () => ({
    fetchCd: vi.fn(),
    fetchCdById: mocks.fetchCdById,
    getCdEndpointById: (cdId: string) => `/concept-descriptions/${cdId}`,
  }),
}))

vi.mock('@/composables/Client/SMRegistryClient', () => ({ useSMRegistryClient: () => ({}) }))
vi.mock('@/composables/Client/SMRepositoryClient', () => ({ useSMRepositoryClient: () => ({}) }))
vi.mock('@/composables/IDUtils', () => ({ useIDUtils: () => ({ generateUUID: () => 'uuid' }) }))
vi.mock('@/store/AASDataStore', () => ({ useAASStore: () => ({}) }))

function property (idShort: string, semanticId: string): any {
  return { modelType: 'Property', idShort, semanticId: { keys: [{ value: semanticId }] } }
}

// 3 x 100 properties sharing 2 known CDs and 1 CD the repository does not know; Entity IDs are padded with whitespace
function largeSubmodel (): any {
  const shared = ['cd-a', 'cd-b', 'cd-missing']
  return {
    modelType: 'Submodel',
    idShort: 'Large',
    semanticId: { keys: [{ value: 'cd-a' }] },
    submodelElements: [
      {
        modelType: 'SubmodelElementCollection',
        idShort: 'Collection',
        value: Array.from({ length: 100 }, (_, i) => property(`p${i}`, shared[i % 3])),
      },
      {
        modelType: 'SubmodelElementList',
        idShort: 'List',
        value: Array.from({ length: 100 }, (_, i) => property(`l${i}`, shared[i % 3])),
      },
      {
        modelType: 'Entity',
        idShort: 'Entity',
        statements: Array.from({ length: 100 }, (_, i) => property(`s${i}`, ` ${shared[i % 3]} `)),
      },
    ],
  }
}

describe('SMHandling concept description requests', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  beforeEach(() => {
    mocks.fetchCdById.mockImplementation(async (cdId: string) => (cdId === 'cd-missing' ? {} : { id: cdId }))
  })

  it('setData requests each distinct CD once per walk and still assigns CDs and paths', async () => {
    const { useSMHandling } = await import('@/composables/AAS/SMHandling')

    const result = await useSMHandling().setData(largeSubmodel(), '/submodels/large', true)

    expect(mocks.fetchCdById).toHaveBeenCalledTimes(3)
    expect(result.conceptDescriptions).toMatchObject([{ id: 'cd-a' }])
    const [collection, list, entity] = result.submodelElements
    expect(collection.value[1]).toMatchObject({
      path: '/submodels/large/submodel-elements/Collection.p1',
      conceptDescriptions: [{ id: 'cd-b' }],
    })
    expect(list.value[2]).toMatchObject({ path: '/submodels/large/submodel-elements/List%5B2%5D', conceptDescriptions: [] })
    expect(entity.statements[0].conceptDescriptions).toMatchObject([{ id: 'cd-a' }])
  })

  it('setData leaves the passed object and its children unchanged', async () => {
    const { useSMHandling } = await import('@/composables/AAS/SMHandling')
    const submodel = largeSubmodel()
    const unchanged = largeSubmodel()

    const result = await useSMHandling().setData(submodel, '/submodels/large', true)

    expect(submodel).toStrictEqual(unchanged)
    expect(result.submodelElements[0].value[0].conceptDescriptions).toMatchObject([{ id: 'cd-a' }])
  })

  it('does not share the CD cache between separate walks', async () => {
    const { useSMHandling } = await import('@/composables/AAS/SMHandling')
    const { setData } = useSMHandling()

    await setData(largeSubmodel(), '/submodels/large', true)
    await setData(largeSubmodel(), '/submodels/large', true)

    expect(mocks.fetchCdById).toHaveBeenCalledTimes(6)
  })

  it('fetchAllConceptDescriptions requests and returns each distinct CD once', async () => {
    const { useSMHandling } = await import('@/composables/AAS/SMHandling')

    const cds = await useSMHandling().fetchAllConceptDescriptions(largeSubmodel(), '/submodels/large', '/cd-repo')

    expect(mocks.fetchCdById).toHaveBeenCalledTimes(3)
    expect(mocks.fetchCdById).toHaveBeenCalledWith('cd-a', '/cd-repo')
    expect(cds.map((cd: any) => cd.id).toSorted()).toEqual(['cd-a', 'cd-b'])
  })
})
