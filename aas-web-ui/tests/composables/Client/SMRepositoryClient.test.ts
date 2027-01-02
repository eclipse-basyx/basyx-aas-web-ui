// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { InfrastructureConfig } from '@/types/Infrastructure'
import { types as aasTypes } from '@aas-core-works/aas-core3.1-typescript'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockDeps = vi.hoisted(() => ({
  getRequest: vi.fn(),
  postRequest: vi.fn(),
  selectedInfrastructure: { id: 'infra-1', template: 'full' } as any,
  selectedAas: {} as any,
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    getSubmodelRepoURL: 'https://selected.test/submodels',
    getAASRepoURL: 'https://selected.test/shells',
    getSelectedInfrastructure: mockDeps.selectedInfrastructure,
  }),
}))

vi.mock('@/store/AASDataStore', () => ({
  useAASStore: () => ({
    getSelectedAAS: mockDeps.selectedAas,
  }),
}))

vi.mock('@/composables/RequestHandling', () => ({
  useRequestHandling: () => ({
    getRequest: mockDeps.getRequest,
    postRequest: mockDeps.postRequest,
    putRequest: vi.fn(),
    deleteRequest: vi.fn(),
    consumeLastRequestFailureStatus: vi.fn(),
    consumeLastRequestFailureDetails: vi.fn(),
  }),
}))

vi.mock('@/composables/IDUtils', () => ({
  useIDUtils: () => ({
    generateUUIDFromString: (value: string) => value,
  }),
}))

function createInfrastructure (template: InfrastructureConfig['template'], url: string): InfrastructureConfig {
  return {
    id: 'infra-2',
    name: 'Other Infrastructure',
    template,
    components: {
      AASDiscovery: { url: '' },
      AASRegistry: { url: '' },
      SubmodelRegistry: { url: '' },
      AASRepo: { url },
      SubmodelRepo: { url },
      ConceptDescriptionRepo: { url },
      CompanyLookup: { url: '' },
      DppApi: { url: '' },
    },
  }
}

describe('SMRepositoryClient.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDeps.selectedAas = { id: 'urn:selected', path: 'https://selected.test/shells/c2VsZWN0ZWQ' }
  })

  it('reads the SM from the Submodel Repository of the given infrastructure with its credentials', async () => {
    mockDeps.getRequest.mockResolvedValueOnce({ success: true, data: { id: 'urn:sm', modelType: 'Submodel' } })
    const infrastructure = createInfrastructure('mono-repo', 'https://other.test/')

    const { useSMRepositoryClient } = await import('@/composables/Client/SMRepositoryClient')
    const sm = await useSMRepositoryClient().fetchSmById('urn:sm', 'urn:aas', infrastructure)

    expect(mockDeps.getRequest).toHaveBeenCalledWith(
      'https://other.test/submodels/dXJuOnNt',
      'retrieving SM',
      true,
      expect.any(Headers),
      undefined,
      'auto',
      { infrastructure },
    )
    expect(sm.id).toBe('urn:sm')
  })

  it('reads the SM through the shell superpath of the given AAS, not the selected one', async () => {
    const infrastructure = createInfrastructure('identifiable', 'https://other.test/shells/')

    const { useSMRepositoryClient } = await import('@/composables/Client/SMRepositoryClient')
    const smEndpoint = useSMRepositoryClient().getSmEndpointById('urn:sm', 'urn:aas', infrastructure)

    expect(smEndpoint).toBe('https://other.test/shells/dXJuOmFhcw/submodels/dXJuOnNt')
  })

  it('keeps using the selected infrastructure when no infrastructure is given', async () => {
    mockDeps.getRequest.mockResolvedValueOnce({ success: true, data: { id: 'urn:sm', modelType: 'Submodel' } })

    const { useSMRepositoryClient } = await import('@/composables/Client/SMRepositoryClient')
    await useSMRepositoryClient().fetchSmById('urn:sm')

    expect(mockDeps.getRequest).toHaveBeenCalledWith(
      'https://selected.test/submodels/dXJuOnNt',
      'retrieving SM',
      true,
      expect.any(Headers),
      undefined,
      'auto',
      undefined,
    )
  })

  it('posts the SM to the Submodel Repository of the given infrastructure with its credentials', async () => {
    mockDeps.postRequest.mockResolvedValueOnce({ success: true })
    const infrastructure = createInfrastructure('mono-all', 'https://other.test/')

    const { useSMRepositoryClient } = await import('@/composables/Client/SMRepositoryClient')
    const result = await useSMRepositoryClient().postSubmodelToInfrastructure(new aasTypes.Submodel('urn:sm'), infrastructure)

    expect(mockDeps.postRequest).toHaveBeenCalledWith(
      'https://other.test/submodels',
      expect.stringContaining('"id":"urn:sm"'),
      expect.any(Headers),
      'creating Submodel',
      true, // The caller shows the failure, the request handling doesn't for another infrastructure
      false,
      undefined,
      { infrastructure },
    )
    expect(result).toEqual({ success: true })
  })

  it('returns the failed result of posting the SM to the given infrastructure, e.g. a 409', async () => {
    const failure = { success: false, status: 409, details: 'Conflict' }
    mockDeps.postRequest.mockResolvedValueOnce(failure)
    const infrastructure = createInfrastructure('mono-all', 'https://other.test/')

    const { useSMRepositoryClient } = await import('@/composables/Client/SMRepositoryClient')
    const result = await useSMRepositoryClient().postSubmodelToInfrastructure(new aasTypes.Submodel('urn:sm'), infrastructure)

    expect(result).toEqual(failure)
  })

  it('returns a configuration failure without a request when the given infrastructure has no Submodel Repository', async () => {
    const infrastructure = createInfrastructure('mono-all', '')

    const { useSMRepositoryClient } = await import('@/composables/Client/SMRepositoryClient')
    const result = await useSMRepositoryClient().postSubmodelToInfrastructure(new aasTypes.Submodel('urn:sm'), infrastructure)

    expect(result).toEqual({ success: false, failureKind: 'configuration' })
    expect(mockDeps.postRequest).not.toHaveBeenCalled()
  })

  it('posts the SM to the selected infrastructure when no infrastructure is given', async () => {
    mockDeps.postRequest.mockResolvedValueOnce({ success: true })

    const { useSMRepositoryClient } = await import('@/composables/Client/SMRepositoryClient')
    await useSMRepositoryClient().postSubmodel(new aasTypes.Submodel('urn:sm'))

    expect(mockDeps.postRequest).toHaveBeenCalledWith(
      'https://selected.test/submodels',
      expect.any(String),
      expect.any(Headers),
      'creating Submodel',
      false,
    )
  })
})
