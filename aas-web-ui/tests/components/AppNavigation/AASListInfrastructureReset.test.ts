// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { InfrastructureConfig } from '@/types/Infrastructure'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import AASList from '@/components/AppNavigation/AASList.vue'
import { useInfrastructureStore } from '@/store/InfrastructureStore'

const mocks = vi.hoisted(() => ({
  fetchAasShellListPage: vi.fn(),
  getRequest: vi.fn(),
  loadInfrastructuresFromStorage: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'AASViewer', query: {} }),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('vuetify', async importOriginal => ({
  ...await importOriginal() as object,
  useTheme: () => ({
    global: { current: ref({ dark: false }) },
    current: ref({ colors: { primary: '#000000' } }),
  }),
}))

vi.mock('@/composables/AAS/AASHandling', () => ({
  useAASHandling: () => ({
    fetchAasShellListPage: mocks.fetchAasShellListPage,
    aasIsAvailableById: vi.fn().mockResolvedValue(true),
    enrichAasShellListItems: (items: any[]) => items,
  }),
}))

vi.mock('@/composables/AAS/AASListStatusChecks', () => ({
  useAASListStatusChecks: () => ({ updateStatus: vi.fn() }),
}))

vi.mock('@/composables/Client/QueryLanguageClient', () => ({
  useQueryLanguageClient: () => ({ queryPage: vi.fn() }),
}))

vi.mock('@/composables/RequestHandling', () => ({
  useRequestHandling: () => ({ getRequest: mocks.getRequest }),
}))

vi.mock('@/composables/Infrastructure/useInfrastructureStorage', () => ({
  useInfrastructureStorage: () => ({
    createEmptyInfrastructure: vi.fn(),
    loadInfrastructuresFromStorage: mocks.loadInfrastructuresFromStorage,
    saveInfrastructuresToStorage: vi.fn(),
  }),
}))

vi.mock('@/composables/Infrastructure/useInfrastructureAuth', () => ({
  useInfrastructureAuth: () => ({
    refreshInfrastructureTokens: vi.fn().mockResolvedValue([]),
    setAuthenticationStatusForInfrastructure: vi.fn(),
  }),
}))

vi.mock('@/store/EnvironmentStore', () => ({
  useEnvStore: () => ({
    getEnvAASDiscoveryPath: '',
    getEnvAASRegistryPath: '',
    getEnvSubmodelRegistryPath: '',
    getEnvAASRepoPath: '',
    getEnvSubmodelRepoPath: '',
    getEnvConceptDescriptionRepoPath: '',
    getEnvCompanyLookupPath: '',
    getEnvDppApiPath: '',
    getKeycloakActive: false,
    getOidcActive: false,
    getPreconfiguredAuth: false,
    getDeploymentEndpointConfigAvailable: true,
    getEndpointConfigAvailable: true,
    getFeatureControlClaimMappings: '[]',
    setFeatureControlOverrides: vi.fn(),
    getAllowUploading: false,
    getSingleAas: false,
  }),
}))

function infrastructure (id: string, registryUrl: string): InfrastructureConfig {
  return {
    id,
    name: id,
    isDefault: true,
    template: 'full',
    components: {
      AASDiscovery: { url: '' },
      AASRegistry: { url: registryUrl },
      SubmodelRegistry: { url: '' },
      AASRepo: { url: 'https://infra.example/shells' },
      SubmodelRepo: { url: '' },
      ConceptDescriptionRepo: { url: '' },
      CompanyLookup: { url: '' },
      DppApi: { url: '' },
    },
  }
}

function storedInfrastructures (registryUrl: string, id = 'infra') {
  return { selectedInfrastructureId: id, infrastructures: [infrastructure(id, registryUrl)] }
}

async function mountListAndReset (resetInfrastructures: ReturnType<typeof storedInfrastructures>) {
  mocks.loadInfrastructuresFromStorage.mockResolvedValueOnce(storedInfrastructures('https://infra.example/shell-descriptors'))
  const store = useInfrastructureStore()
  await store.waitForInitialization()
  const wrapper = mount(AASList, { shallow: true })
  await flushPromises()
  expect(store.getAASRegistryURL).toBe('https://infra.example/shell-descriptors')
  mocks.fetchAasShellListPage.mockClear()

  mocks.loadInfrastructuresFromStorage.mockResolvedValueOnce(resetInfrastructures)
  await store.dispatchResetToDefaultInfrastructures()
  await flushPromises()

  return { store, listedAas: (wrapper.vm as unknown as { aasList: unknown[] }).aasList }
}

describe('AAS list after an infrastructure reset', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    mocks.getRequest.mockResolvedValue({ success: true, data: {} })
    mocks.fetchAasShellListPage.mockResolvedValue({ items: [{ id: 'aas-1', idShort: 'aas-1' }], hasMore: false, source: 'registry' })
  })

  afterEach(() => {
    disposePinia(getActivePinia()!)
  })

  it.each([
    ['the same URLs', 'https://infra.example/shell-descriptors'],
    ['another registry URL', 'https://reset.example/shell-descriptors'],
  ])('requests the first page once after a reset to %s', async (_, resetRegistryUrl) => {
    const { store, listedAas } = await mountListAndReset(storedInfrastructures(resetRegistryUrl))

    expect(store.getAASRegistryURL).toBe(resetRegistryUrl)
    expect(mocks.fetchAasShellListPage).toHaveBeenCalledOnce()
    expect(listedAas).toHaveLength(1)
  })

  // The load selects the new infrastructure before the reset compares, and the list starts loading from the old URLs
  it.each([
    ['the same URLs', 'https://infra.example/shell-descriptors'],
    ['another registry URL', 'https://reset.example/shell-descriptors'],
  ])('lists the AAS after a reset removes the selected infrastructure, to %s', async (_, resetRegistryUrl) => {
    const { store, listedAas } = await mountListAndReset(storedInfrastructures(resetRegistryUrl, 'infra-new'))

    expect(store.getSelectedInfrastructureId).toBe('infra-new')
    expect(listedAas).toHaveLength(1)
  })
})
