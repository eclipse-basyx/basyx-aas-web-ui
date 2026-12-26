// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref, watch } from 'vue'
import AASList from '@/components/AppNavigation/AASList.vue'
import { useQueryFavoritesStore } from '@/store/QueryFavoritesStore'

const state = vi.hoisted(() => ({
  routeName: null as any,
  routeQuery: null as any,
  selectedAAS: null as any,
  infrastructureId: null as any,
  infrastructureTemplate: null as any,
  repositoryDescription: null as any,
  repositoryLoading: null as any,
  registryDescription: null as any,
  registryLoading: null as any,
  clearAASList: null as any,
  triggerAASListReload: null as any,
}))

const mocks = vi.hoisted(() => ({
  aasIsAvailableById: vi.fn(),
  dispatchSnackbar: vi.fn(),
  fetchAasShellListPage: vi.fn(),
  queryPage: vi.fn(),
  routerPush: vi.fn(),
  updateStatus: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({
    get name () {
      return state.routeName.value
    },
    get query () {
      return state.routeQuery.value
    },
  }),
  useRouter: () => ({ push: mocks.routerPush }),
}))

vi.mock('vuetify', async importOriginal => {
  const vuetify = await importOriginal()
  return {
    ...vuetify as object,
    useTheme: () => ({
      global: { current: ref({ dark: false }) },
      current: ref({ colors: { primary: '#000000' } }),
    }),
  }
})

vi.mock('@/composables/AAS/AASHandling', () => ({
  useAASHandling: () => ({
    fetchAasShellListPage: mocks.fetchAasShellListPage,
    aasIsAvailableById: mocks.aasIsAvailableById,
    enrichAasShellListItems: (items: any[], source: 'registry' | 'repository') => items.map(item => ({
      ...item,
      path: `${source}/${item.id}`,
    })),
  }),
}))

vi.mock('@/composables/AAS/AASListStatusChecks', () => ({
  useAASListStatusChecks: () => ({ updateStatus: mocks.updateStatus }),
}))

vi.mock('@/composables/AAS/ReferableUtils', () => ({
  useReferableUtils: () => ({
    nameToDisplay: (referable: any) => referable?.idShort || '',
    descriptionToDisplay: () => '',
  }),
}))

vi.mock('@/composables/Client/QueryLanguageClient', () => ({
  useQueryLanguageClient: () => ({ queryPage: mocks.queryPage }),
}))

vi.mock('@/composables/ClipboardUtil', () => ({
  useClipboardUtil: () => ({ copyToClipboard: vi.fn() }),
}))

vi.mock('@/store/AASDataStore', () => ({
  useAASStore: () => ({
    get getSelectedAAS () {
      return state.selectedAAS.value
    },
    dispatchSelectedAAS: vi.fn(),
  }),
}))

vi.mock('@/store/EnvironmentStore', () => ({
  useEnvStore: () => ({
    getAllowUploading: false,
    getSingleAas: false,
  }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    getAASRegistryURL: 'https://infra.example/shell-descriptors',
    getAASRepoURL: 'https://infra.example/shells',
    getIsAuthenticating: false,
    getIsTestingConnections: false,
    get getSelectedInfrastructureId () {
      return state.infrastructureId.value
    },
    get getSelectedInfrastructure () {
      return { template: state.infrastructureTemplate.value }
    },
    get getBasyxComponents () {
      return {
        AASRepo: { description: state.repositoryDescription.value, loading: state.repositoryLoading.value },
        AASRegistry: { description: state.registryDescription.value, loading: state.registryLoading.value },
      }
    },
  }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    getIsMobile: false,
    getStatusCheck: { state: false, interval: 1000 },
    get getClearAASList () {
      return state.clearAASList.value
    },
    get getTriggerAASListReload () {
      return state.triggerAASListReload.value
    },
    dispatchDrawerState: vi.fn(),
    dispatchSnackbar: mocks.dispatchSnackbar,
  }),
}))

const aasRepositoryQueryProfile
  = 'https://basyx.org/aas/API/3/2/AssetAdministrationShellRepositoryServiceSpecification/SSP-001'
const aasRegistryQueryProfile
  = 'https://basyx.org/aas/API/3/2/AssetAdministrationShellRegistryServiceSpecification/SSP-001'

function createAas (id: string): any {
  return { id, idShort: id }
}

describe('AAS list query transitions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    setActivePinia(createPinia())
    state.routeName = ref('AASViewer')
    state.routeQuery = ref({})
    state.selectedAAS = ref({})
    state.infrastructureId = ref('infra-1')
    state.infrastructureTemplate = ref('full')
    state.repositoryDescription = ref(null)
    state.repositoryLoading = ref(false)
    state.registryDescription = ref(null)
    state.registryLoading = ref(false)
    state.clearAASList = ref(0)
    state.triggerAASListReload = ref(0)
    mocks.aasIsAvailableById.mockResolvedValue(true)
    mocks.fetchAasShellListPage.mockResolvedValue({
      items: [createAas('registry-aas')],
      hasMore: false,
      source: 'registry',
    })
    mocks.queryPage.mockResolvedValue({ items: [], hasMore: false, success: true })
    mocks.routerPush.mockImplementation(async ({ query }: { query: Record<string, unknown> }) => {
      state.routeQuery.value = query
    })
  })

  afterEach(() => {
    disposePinia(getActivePinia()!)
  })

  it('uses the registry by default when both mono-all query endpoints advertise support', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    mocks.queryPage.mockResolvedValue({
      items: [createAas('query-aas')],
      hasMore: false,
      success: true,
    })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    expect((wrapper.vm as any).activeSource).toBe('registry')
    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-registry')
    expect((wrapper.vm as any).queryAvailable).toBe(true)

    ;(wrapper.vm as any).handleSearchInput('query-aas')
    await (wrapper.vm as any).submitSearch()

    expect(mocks.queryPage).toHaveBeenCalledWith(
      'https://infra.example/shell-descriptors',
      'aas-registry',
      expect.any(Object),
      { limit: 100 },
    )
    expect(state.routeQuery.value).toEqual({
      aasSearch: 'query-aas',
      aasSearchScope: 'registry',
    })
  })

  it('uses the AAS Environment when that scope is selected in mono-all', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    state.routeQuery.value = { aasSearchScope: 'repository' }

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-repository')

    ;(wrapper.vm as any).handleSearchInput('query-aas')
    await (wrapper.vm as any).submitSearch()

    expect(mocks.queryPage).toHaveBeenCalledWith(
      'https://infra.example/shells',
      'aas-repository',
      expect.any(Object),
      { limit: 100 },
    )
  })

  it('runs a repository favorite immediately against its saved mono-all target', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const query = { $condition: { $boolean: true } }
    const store = useQueryFavoritesStore()
    const savedId = await store.save('Repository', 'aas-repository', query)
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    await (wrapper.vm as any).loadQueryFavorite(store.favorites[0])

    expect((wrapper.vm as any).advancedQueryDialog).toBe(false)
    expect((wrapper.vm as any).advancedFavoriteId).toBe(savedId)
    expect(mocks.queryPage).toHaveBeenCalledExactlyOnceWith(
      'https://infra.example/shells', 'aas-repository', query, { limit: 100 },
    )
    expect(state.routeQuery.value).toEqual({ aasQuery: JSON.stringify(query), aasSearchScope: 'repository' })
  })

  it('opens a repository favorite for editing and runs it against its saved mono-all target', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const query = { $condition: { $contains: [{ $field: '$sm#idShort' }, { $strVal: 'Nameplate' }] } }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    await (wrapper.vm as any).loadQueryFavorite({ id: 'saved', name: 'Nameplates', target: 'aas-repository', query }, 'edit')

    expect((wrapper.vm as any).advancedQueryDialog).toBe(true)
    expect((wrapper.vm as any).advancedFavoriteId).toBe('saved')
    expect((wrapper.vm as any).advancedFavoriteName).toBe('Nameplates')
    expect((wrapper.vm as any).advancedQueryTarget).toBe('aas-repository')
    expect(JSON.parse((wrapper.vm as any).advancedQueryDraft)).toEqual(query)
    expect(mocks.queryPage).not.toHaveBeenCalled()

    await (wrapper.vm as any).executeAdvancedQuery(query)
    expect(mocks.queryPage).toHaveBeenCalledExactlyOnceWith(
      'https://infra.example/shells', 'aas-repository', query, { limit: 100 },
    )
    expect(state.routeQuery.value).toEqual({ aasQuery: JSON.stringify(query), aasSearchScope: 'repository' })
    expect((wrapper.vm as any).advancedQueryDialog).toBe(false)
  })

  it('restores the committed favorite and target after cancelling another favorite', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const query = { $condition: { $boolean: true } }
    const store = useQueryFavoritesStore()
    const idA = await store.save('Registry A', 'aas-registry', query)
    await store.save('Repository B', 'aas-repository', { $condition: { $boolean: false } })
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    await (wrapper.vm as any).loadQueryFavorite(store.favorites[0])
    const route = { ...state.routeQuery.value }
    await (wrapper.vm as any).loadQueryFavorite(store.favorites[1], 'edit')
    ;(wrapper.vm as any).advancedQueryDialog = false
    wrapper.findComponent({ name: 'AdvancedQueryDialog' }).vm.$emit('update:modelValue', false)
    await flushPromises()
    ;(wrapper.vm as any).openSearchDialog()
    expect((wrapper.vm as any).advancedFavoriteId).toBe(idA)
    expect((wrapper.vm as any).advancedFavoriteName).toBe('Registry A')
    expect((wrapper.vm as any).advancedQueryTarget).toBe('aas-registry')
    expect(JSON.parse((wrapper.vm as any).advancedQueryDraft)).toEqual(query)
    expect(state.routeQuery.value).toEqual(route)
  })

  it('prevents overlapping favorite runs and paginates the committed registry after failure', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    const query = { $condition: { $boolean: true } }
    mocks.queryPage.mockResolvedValueOnce({ items: [], hasMore: true, nextCursor: 'registry-page-2', success: true })
    await (wrapper.vm as any).loadQueryFavorite({ id: 'a', name: 'Registry A', target: 'aas-registry', query })
    let resolveQuery!: (page: any) => void
    mocks.queryPage.mockReturnValueOnce(new Promise(resolve => {
      resolveQuery = resolve
    }))
    const favorite = { id: 'b', name: 'Repository B', target: 'aas-repository', query }
    const pending = (wrapper.vm as any).loadQueryFavorite(favorite)
    await flushPromises()
    await (wrapper.vm as any).loadQueryFavorite({ ...favorite, id: 'c' })
    expect(mocks.queryPage).toHaveBeenCalledTimes(2)
    resolveQuery({ items: [], hasMore: false, success: false })
    await pending
    await (wrapper.vm as any).querySearch.loadMore()
    expect(mocks.queryPage).toHaveBeenLastCalledWith('https://infra.example/shell-descriptors', 'aas-registry', query, { limit: 100, cursor: 'registry-page-2' })
  })

  it('restores the active search target when running a favorite fails', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const query = { $condition: { $boolean: true } }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    ;(wrapper.vm as any).handleSearchInput('original')
    await (wrapper.vm as any).submitSearch()
    mocks.queryPage.mockResolvedValue({ items: [], hasMore: false, success: false })

    await (wrapper.vm as any).loadQueryFavorite({ id: 'saved', name: 'Repository', target: 'aas-repository', query }, 'edit')
    await (wrapper.vm as any).executeAdvancedQuery(query)

    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-registry')
    expect((wrapper.vm as any).advancedQueryDialog).toBe(true)
    expect(state.routeQuery.value).toEqual({ aasSearch: 'original', aasSearchScope: 'registry' })
  })

  it('resets a favorite to an example for the active search target', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const query = { $condition: { $boolean: true } }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    await (wrapper.vm as any).loadQueryFavorite({ id: 'saved', name: 'Repository', target: 'aas-repository', query }, 'edit')

    ;(wrapper.vm as any).resetAdvancedQuery()

    expect((wrapper.vm as any).advancedFavoriteId).toBeUndefined()
    expect((wrapper.vm as any).advancedFavoriteName).toBe('')
    expect((wrapper.vm as any).favoriteQueryTarget).toBeUndefined()
    expect((wrapper.vm as any).advancedQueryTarget).toBe('aas-registry')
    const example = JSON.parse((wrapper.vm as any).advancedQueryDraft)
    expect(example.$condition.$contains[0].$field).toBe('$aasdesc#idShort')
    await (wrapper.vm as any).executeAdvancedQuery(example)
    expect(mocks.queryPage).toHaveBeenCalledExactlyOnceWith(
      'https://infra.example/shell-descriptors', 'aas-registry', example, { limit: 100 },
    )
  })

  it.each(['request', 'target'])('keeps the active editor context when a favorite %s fails', async failure => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    ;(wrapper.vm as any).handleSearchInput('idShort:Original')
    await (wrapper.vm as any).submitSearch()
    ;(wrapper.vm as any).openSearchDialog()
    const originalDraft = (wrapper.vm as any).advancedQueryDraft
    ;(wrapper.vm as any).advancedQueryDialog = false
    mocks.queryPage.mockResolvedValue({ items: [], hasMore: false, success: false })
    const stop = watch(() => (wrapper.vm as any).requestedAasSearchScope, scope => {
      if (failure === 'target' && scope === 'repository') {
        state.repositoryDescription.value = null
      }
    }, { flush: 'sync' })

    await (wrapper.vm as any).loadQueryFavorite({
      id: 'failed', name: 'Failed repository', target: 'aas-repository', query: { $condition: { $boolean: true } },
    })
    stop()

    expect((wrapper.vm as any).advancedFavoriteId).toBeUndefined()
    expect((wrapper.vm as any).advancedFavoriteName).toBe('')
    expect((wrapper.vm as any).favoriteQueryTarget).toBeUndefined()
    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-registry')
    expect((wrapper.vm as any).advancedQueryDraft).toBe(originalDraft)
    expect(state.routeQuery.value).toEqual({ aasSearch: 'idShort:Original', aasSearchScope: 'registry' })
    ;(wrapper.vm as any).openSearchDialog()
    expect((wrapper.vm as any).advancedQueryTarget).toBe('aas-registry')
    expect((wrapper.vm as any).advancedQueryDraft).toBe(originalDraft)
    expect(mocks.queryPage).toHaveBeenCalledTimes(failure === 'target' ? 1 : 2)
  })

  it('clears favorite context when a search route becomes invalid', async () => {
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    await (wrapper.vm as any).loadQueryFavorite({
      id: 'saved', name: 'Saved', target: 'aas-registry', query: { $condition: { $boolean: true } },
    }, 'edit')
    state.routeQuery.value = { aasQuery: '{invalid' }
    await flushPromises()
    expect((wrapper.vm as any).advancedFavoriteId).toBeUndefined()
    expect((wrapper.vm as any).advancedFavoriteName).toBe('')
    expect((wrapper.vm as any).favoriteQueryTarget).toBeUndefined()
    expect((wrapper.vm as any).advancedQueryDraft).toBe('')
  })

  it('keeps an editor opened during an immediate favorite request open when that request finishes', async () => {
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const query = { $condition: { $boolean: true } }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    let resolveQuery!: (page: any) => void
    mocks.queryPage.mockReturnValue(new Promise(resolve => {
      resolveQuery = resolve
    }))

    const run = (wrapper.vm as any).loadQueryFavorite({ id: 'run', name: 'Run', target: 'aas-registry', query })
    await flushPromises()
    await (wrapper.vm as any).loadQueryFavorite({ id: 'edit', name: 'Edit', target: 'aas-registry', query }, 'edit')
    resolveQuery({ items: [], hasMore: false, success: true })
    await run

    expect((wrapper.vm as any).advancedQueryDialog).toBe(true)
    expect((wrapper.vm as any).advancedFavoriteId).toBe('edit')
    expect((wrapper.vm as any).advancedFavoriteName).toBe('Edit')
  })

  it('opens an unavailable favorite for editing without executing it', async () => {
    const query = { $condition: { $contains: [{ $field: '$sm#idShort' }, { $strVal: 'Nameplate' }] } }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    await (wrapper.vm as any).loadQueryFavorite({ id: 'saved', name: 'Nameplates', target: 'aas-repository', query }, 'edit')

    expect((wrapper.vm as any).advancedQueryDialog).toBe(true)
    expect((wrapper.vm as any).advancedFavoriteName).toBe('Nameplates')
    expect((wrapper.vm as any).advancedQueryTarget).toBe('aas-repository')
    expect(mocks.queryPage).not.toHaveBeenCalled()
  })

  it('keeps a newer editor session open when an older editor request finishes', async () => {
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const query = { $condition: { $boolean: true } }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    await (wrapper.vm as any).loadQueryFavorite({ id: 'first', name: 'First', target: 'aas-registry', query }, 'edit')
    let resolveQuery!: (page: any) => void
    mocks.queryPage.mockReturnValue(new Promise(resolve => {
      resolveQuery = resolve
    }))
    const run = (wrapper.vm as any).executeAdvancedQuery(query)
    ;(wrapper.vm as any).advancedQueryDialog = false
    await (wrapper.vm as any).loadQueryFavorite({ id: 'second', name: 'Second', target: 'aas-registry', query }, 'edit')
    resolveQuery({ items: [], hasMore: false, success: true })
    await run
    expect((wrapper.vm as any).advancedQueryDialog).toBe(true)
    expect((wrapper.vm as any).advancedFavoriteId).toBe('second')
    expect((wrapper.vm as any).advancedFavoriteName).toBe('Second')
  })

  it.each([
    { $condition: { $contains: [{ $field: '$sm#idShort' }, { $strVal: 'Nameplate' }] } },
    { $condition: { $unsupported: [] } },
  ])('rejects a favorite incompatible with the current schema or infrastructure', async query => {
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    mocks.fetchAasShellListPage.mockResolvedValue({ items: [], hasMore: false, source: 'repository' })
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    await (wrapper.vm as any).loadQueryFavorite({ id: 'saved', name: 'Invalid', target: 'aas-repository', query })

    expect((wrapper.vm as any).advancedQueryDialog).toBe(false)
    expect(mocks.queryPage).not.toHaveBeenCalled()
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({ color: 'error' }))
  })

  it('automatically uses the only available mono-all query endpoint', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-repository')
    expect((wrapper.vm as any).aasSearchScope).toBe('repository')
  })

  it('uses Submodel hierarchy qualifiers for mono-all AAS searches', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    state.routeQuery.value = { aasSearchScope: 'repository' }
    mocks.queryPage.mockResolvedValue({ items: [], hasMore: false, success: true })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    ;(wrapper.vm as any).handleSearchInput('smIdShort:Nameplate')
    await (wrapper.vm as any).submitSearch()

    expect(mocks.queryPage).toHaveBeenCalledWith(
      'https://infra.example/shells',
      'aas-repository',
      {
        $condition: {
          $match: [{
            $contains: [
              { $field: '$sm#idShort' },
              { $strVal: 'Nameplate' },
            ],
          }],
        },
      },
      { limit: 100 },
    )
  })

  it('removes incompatible filters and reruns the search when its mono-all scope changes', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    state.routeQuery.value = { aasSearchScope: 'repository' }

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    ;(wrapper.vm as any).handleSearchInput('smIdShort:Nameplate Motor')
    await (wrapper.vm as any).submitSearch()
    await (wrapper.vm as any).changeAasSearchScope('registry')

    expect((wrapper.vm as any).searchValue).toBe('Motor')
    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-registry')
    expect(mocks.queryPage).toHaveBeenLastCalledWith(
      'https://infra.example/shell-descriptors',
      'aas-registry',
      expect.any(Object),
      { limit: 100 },
    )
    expect(state.routeQuery.value).toEqual({
      aasSearch: 'Motor',
      aasSearchScope: 'registry',
    })
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({ color: 'info' }))
  })

  it('keeps the registry default when repository support becomes available later in mono-all', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-registry')
    expect((wrapper.vm as any).queryAvailable).toBe(true)

    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    await nextTick()

    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-registry')
    expect((wrapper.vm as any).queryAvailable).toBe(true)
  })

  it('waits for registry capability detection before falling back to the mono-all environment', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryLoading.value = true

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-registry')
    expect((wrapper.vm as any).queryCapabilityLoading).toBe(true)

    state.registryLoading.value = false
    await nextTick()

    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-repository')
    expect((wrapper.vm as any).queryAvailable).toBe(true)
  })

  it.each([false, true])('executes a QR-selected AAS search with server search %s', async serverSearch => {
    state.registryDescription.value = serverSearch ? { profiles: [aasRegistryQueryProfile] } : null
    mocks.fetchAasShellListPage.mockResolvedValue({
      items: [createAas('aas-one'), createAas('aas-two')],
      hasMore: false,
      source: 'registry',
    })
    mocks.queryPage.mockResolvedValue({
      items: [createAas('aas-two')],
      hasMore: false,
      success: true,
    })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    await (wrapper.vm as any).handleAasSelected('aas-two')
    await flushPromises()

    expect((wrapper.vm as any).searchValue).toBe('aas-two')
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['aas-two'])
    expect(mocks.queryPage).toHaveBeenCalledTimes(serverSearch ? 1 : 0)
  })

  it('keeps local search when only the inactive AAS source supports queries', async () => {
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    mocks.fetchAasShellListPage.mockResolvedValue({
      items: [createAas('registry-aas')],
      hasMore: true,
      source: 'registry',
    })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    expect((wrapper.vm as any).aasQueryTarget).toBe('aas-registry')
    expect((wrapper.vm as any).queryAvailable).toBe(false)

    ;(wrapper.vm as any).handleSearchInput('registry')
    await (wrapper.vm as any).submitSearch()

    expect(mocks.queryPage).not.toHaveBeenCalled()
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['registry-aas'])
  })

  it('ignores an unfiltered page that resolves after a successful query', async () => {
    let resolvePage!: (page: any) => void
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    mocks.fetchAasShellListPage.mockReturnValue(new Promise(resolve => {
      resolvePage = resolve
    }))
    mocks.queryPage.mockResolvedValue({
      items: [createAas('query-aas')],
      hasMore: false,
      success: true,
    })

    const wrapper = mount(AASList, { shallow: true })
    await nextTick()

    ;(wrapper.vm as any).handleSearchInput('query-aas')
    await (wrapper.vm as any).submitSearch()
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['query-aas'])

    resolvePage({ items: [createAas('stale-aas')], hasMore: false, source: 'registry' })
    await flushPromises()

    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['query-aas'])
  })

  it('keeps the selected AAS visible when it does not match a server query', async () => {
    state.selectedAAS.value = {
      ...createAas('selected-aas'),
      path: 'repository/selected-aas',
    }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    mocks.queryPage.mockResolvedValue({
      items: [createAas('query-aas')],
      hasMore: false,
      success: true,
    })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    ;(wrapper.vm as any).handleSearchInput('query-aas')
    await (wrapper.vm as any).submitSearch()

    expect((wrapper.vm as any).pinnedAas.id).toBe('selected-aas')
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['query-aas'])
  })

  it('keeps the normal page transition active when a query fails', async () => {
    let resolvePage!: (page: any) => void
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    mocks.fetchAasShellListPage.mockReturnValue(new Promise(resolve => {
      resolvePage = resolve
    }))
    mocks.queryPage.mockResolvedValue({ items: [], hasMore: false, success: false })

    const wrapper = mount(AASList, { shallow: true })
    await nextTick()

    ;(wrapper.vm as any).handleSearchInput('missing')
    await (wrapper.vm as any).submitSearch()

    resolvePage({ items: [createAas('missing-normal-aas')], hasMore: false, source: 'registry' })
    await flushPromises()

    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['missing-normal-aas'])
    expect((wrapper.vm as any).visiblePageLoading).toBe(false)
  })

  it('restores the last committed search when a replacement query fails', async () => {
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    mocks.queryPage
      .mockResolvedValueOnce({ items: [createAas('first-result')], hasMore: false, success: true })
      .mockResolvedValueOnce({ items: [], hasMore: false, success: false })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    ;(wrapper.vm as any).handleSearchInput('first')
    await (wrapper.vm as any).submitSearch()
    ;(wrapper.vm as any).handleSearchInput('replacement')
    await (wrapper.vm as any).submitSearch()

    expect((wrapper.vm as any).searchValue).toBe('first')
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['first-result'])
    expect(state.routeQuery.value).toEqual({ aasSearch: 'first' })
  })

  it('commits the expression that produced a pending query result', async () => {
    let resolveQuery!: (page: any) => void
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    mocks.queryPage.mockReturnValue(new Promise(resolve => {
      resolveQuery = resolve
    }))

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    ;(wrapper.vm as any).handleSearchInput('submitted')
    const submit = (wrapper.vm as any).submitSearch()
    await nextTick()
    ;(wrapper.vm as any).handleSearchInput('new draft')

    resolveQuery({ items: [createAas('submitted-result')], hasMore: false, success: true })
    await submit

    expect((wrapper.vm as any).searchValue).toBe('new draft')
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['submitted-result'])
    expect(state.routeQuery.value).toEqual({ aasSearch: 'submitted' })
  })

  it.each([
    ['malformed advanced query', '{invalid'],
    ['schema-invalid advanced query', JSON.stringify({ $condition: { $unsupported: [] } })],
  ])('clears an invalid AAS route and keeps the normal list for a %s', async (_name, aasQuery) => {
    state.routeQuery.value = { aasQuery }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['registry-aas'])
    expect(state.routeQuery.value).toEqual({})
    expect(mocks.dispatchSnackbar).toHaveBeenCalled()
    expect(mocks.queryPage).not.toHaveBeenCalled()
  })

  it('clears a shared AAS search when its query request fails', async () => {
    state.routeQuery.value = { aasSearch: 'missing' }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    mocks.queryPage.mockResolvedValue({ items: [], hasMore: false, success: false })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['registry-aas'])
    expect(state.routeQuery.value).toEqual({})
    expect(mocks.dispatchSnackbar).toHaveBeenCalled()
  })

  it('clears the active filter and reloads the AAS list from the reload button', async () => {
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }

    const wrapper = mount(AASList, {
      shallow: true,
      global: {
        renderStubDefaultSlot: true,
        stubs: {
          VTooltip: { template: '<div><slot name="activator" :props="{}" /><slot /></div>' },
        },
      },
    })
    await flushPromises()

    ;(wrapper.vm as any).handleSearchInput('id:example')
    await (wrapper.vm as any).submitSearch()
    expect((wrapper.vm as any).searchValue).toBe('id:example')
    expect((wrapper.vm as any).aasList).toEqual([])

    await wrapper.get('[icon="mdi-reload"]').trigger('click')
    await flushPromises()

    expect((wrapper.vm as any).searchValue).toBe('')
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['registry-aas'])
    expect(state.routeQuery.value).not.toHaveProperty('search')
  })

  it('detaches the active query from a favorite whose saved query changed before cancel', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const store = useQueryFavoritesStore()
    const exampleQuery = { $condition: { $contains: [{ $field: '$aasdesc#idShort' }, { $strVal: 'Example' }] } }
    const motorQuery = { $condition: { $contains: [{ $field: '$aasdesc#idShort' }, { $strVal: 'Motor' }] } }
    const id = await store.save('Example assets', 'aas-registry', exampleQuery)
    mocks.queryPage.mockResolvedValue({ items: [createAas('ExampleA')], hasMore: false, success: true })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    await (wrapper.vm as any).loadQueryFavorite(store.favorites[0])
    ;(wrapper.vm as any).openSearchDialog()
    await store.save('Motor assets', 'aas-registry', motorQuery, id)
    ;(wrapper.vm as any).advancedFavoriteName = 'Motor assets'
    ;(wrapper.vm as any).advancedQueryDraft = JSON.stringify(motorQuery, null, 2)
    ;(wrapper.vm as any).advancedQueryDialog = false
    wrapper.findComponent({ name: 'AdvancedQueryDialog' }).vm.$emit('update:modelValue', false)
    await flushPromises()

    ;(wrapper.vm as any).openSearchDialog()
    expect(JSON.parse((wrapper.vm as any).advancedQueryDraft)).toEqual(exampleQuery)
    expect((wrapper.vm as any).advancedFavoriteId).toBeUndefined()
    expect((wrapper.vm as any).advancedFavoriteName).toBe('')
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['ExampleA'])
    expect(store.favorites).toEqual([{ id, name: 'Motor assets', target: 'aas-registry', query: motorQuery }])
  })

  it('detaches a favorite edited while its earlier query is still running', async () => {
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const store = useQueryFavoritesStore()
    const original = { $condition: { $boolean: true } }
    const updated = { $condition: { $boolean: false } }
    const id = await store.save('All', 'aas-registry', original)
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    const vm = wrapper.vm as any
    await vm.loadQueryFavorite(store.favorites[0], 'edit')
    let finish!: () => void
    mocks.queryPage.mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve({ items: [createAas('Example')], hasMore: false, success: true })
    }))
    const pending = vm.executeAdvancedQuery(original)
    await flushPromises()
    await store.save('None', 'aas-registry', updated, id)
    wrapper.findComponent({ name: 'AdvancedQueryDialog' }).vm.$emit('update:modelValue', false)
    finish()
    await pending

    vm.openSearchDialog()
    expect(JSON.parse(vm.advancedQueryDraft)).toEqual(original)
    expect(vm.advancedFavoriteId).toBeUndefined()
    expect(vm.advancedFavoriteName).toBe('')
    expect(store.favorites[0]).toMatchObject({ id, name: 'None', query: updated })
  })

  it('keeps the history destination scope when a cross-target favorite is pending', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    const vm = wrapper.vm as any
    const motor = { $condition: { $contains: [{ $field: '$aas#idShort' }, { $strVal: 'Motor' }] } }
    await vm.loadQueryFavorite({ id: 'a', name: 'Registry', target: 'aas-registry', query: { $condition: { $boolean: true } } })
    let finish!: () => void
    mocks.queryPage.mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve({ items: [createAas('Stale')], hasMore: false, success: true })
    })).mockResolvedValueOnce({ items: [createAas('Motor')], hasMore: false, success: true })
    const pending = vm.loadQueryFavorite({ id: 'b', name: 'Slow', target: 'aas-repository', query: { $condition: { $boolean: false } } })
    await flushPromises()

    const destination = { aasQuery: JSON.stringify(motor), aasSearchScope: 'repository' }
    state.routeQuery.value = destination
    await flushPromises()
    finish()
    await pending
    expect(state.routeQuery.value).toEqual(destination)
    expect(mocks.queryPage).toHaveBeenLastCalledWith('https://infra.example/shells', 'aas-repository', motor, { limit: 100 })
    expect(vm.aasList.map((item: any) => item.id)).toEqual(['Motor'])
  })

  it('uses the updated favorite name after a rename-only update, cancel and reopen', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const store = useQueryFavoritesStore()
    const exampleQuery = { $condition: { $contains: [{ $field: '$aasdesc#idShort' }, { $strVal: 'Example' }] } }
    const id = await store.save('Example assets', 'aas-registry', exampleQuery)
    mocks.queryPage.mockResolvedValue({ items: [createAas('ExampleA')], hasMore: false, success: true })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    await (wrapper.vm as any).loadQueryFavorite(store.favorites[0])
    ;(wrapper.vm as any).openSearchDialog()
    await store.save('Renamed assets', 'aas-registry', exampleQuery, id)
    ;(wrapper.vm as any).advancedFavoriteName = 'Renamed assets'
    ;(wrapper.vm as any).advancedQueryDialog = false
    wrapper.findComponent({ name: 'AdvancedQueryDialog' }).vm.$emit('update:modelValue', false)
    await flushPromises()

    ;(wrapper.vm as any).openSearchDialog()
    expect((wrapper.vm as any).advancedFavoriteId).toBe(id)
    expect((wrapper.vm as any).advancedFavoriteName).toBe('Renamed assets')
    expect(JSON.parse((wrapper.vm as any).advancedQueryDraft)).toEqual(exampleQuery)
  })

  it('reopens the completed delayed query across targets after cancelling the editor', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const store = useQueryFavoritesStore()
    const exampleQuery = { $condition: { $contains: [{ $field: '$aasdesc#idShort' }, { $strVal: 'Example' }] } }
    const sensorsQuery = { $condition: { $contains: [{ $field: '$aas#idShort' }, { $strVal: 'Sensor' }] } }
    await store.save('Example assets', 'aas-registry', exampleQuery)
    const sensorsId = await store.save('Sensors', 'aas-repository', sensorsQuery)
    mocks.queryPage.mockResolvedValueOnce({ items: [createAas('ExampleA')], hasMore: false, success: true })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    await (wrapper.vm as any).loadQueryFavorite(store.favorites[0])
    await (wrapper.vm as any).loadQueryFavorite(store.favorites[1], 'edit')

    let resolveRepo!: (page: any) => void
    mocks.queryPage.mockReturnValueOnce(new Promise(resolve => {
      resolveRepo = resolve
    }))
    const pending = (wrapper.vm as any).executeAdvancedQuery(sensorsQuery)
    await flushPromises()

    ;(wrapper.vm as any).advancedQueryDialog = false
    wrapper.findComponent({ name: 'AdvancedQueryDialog' }).vm.$emit('update:modelValue', false)
    await flushPromises()

    resolveRepo({ items: [createAas('SensorA'), createAas('SensorB')], hasMore: false, success: true })
    await pending
    await flushPromises()

    ;(wrapper.vm as any).openSearchDialog()
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['SensorA', 'SensorB'])
    expect(state.routeQuery.value).toEqual({ aasQuery: JSON.stringify(sensorsQuery), aasSearchScope: 'repository' })
    expect((wrapper.vm as any).advancedQueryTarget).toBe('aas-repository')
    expect((wrapper.vm as any).advancedFavoriteId).toBe(sensorsId)
    expect((wrapper.vm as any).advancedFavoriteName).toBe('Sensors')
    expect(JSON.parse((wrapper.vm as any).advancedQueryDraft)).toEqual(sensorsQuery)
  })

  it('invalidates a pending favorite guard on reload and ignores the stale response', async () => {
    state.infrastructureTemplate.value = 'mono-all'
    state.repositoryDescription.value = { profiles: [aasRepositoryQueryProfile] }
    state.registryDescription.value = { profiles: [aasRegistryQueryProfile] }
    const store = useQueryFavoritesStore()
    const registryQuery = { $condition: { $contains: [{ $field: '$aasdesc#idShort' }, { $strVal: 'Example' }] } }
    const repoQuery = { $condition: { $contains: [{ $field: '$aas#idShort' }, { $strVal: 'Sensor' }] } }
    await store.save('Example assets', 'aas-registry', registryQuery)
    const repoId = await store.save('Sensors', 'aas-repository', repoQuery)

    let resolveRegistry!: (page: any) => void
    mocks.queryPage
      .mockReturnValueOnce(new Promise(resolve => {
        resolveRegistry = resolve
      }))
      .mockResolvedValueOnce({ items: [createAas('SensorA')], hasMore: false, success: true })

    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()

    const delayedRegistry = (wrapper.vm as any).loadQueryFavorite(store.favorites[0])
    await flushPromises()

    await (wrapper.vm as any).clearQuerySearch()
    await (wrapper.vm as any).loadQueryFavorite(store.favorites[1])

    expect(mocks.queryPage).toHaveBeenCalledTimes(2)
    expect(mocks.queryPage).toHaveBeenLastCalledWith('https://infra.example/shells', 'aas-repository', repoQuery, { limit: 100 })
    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['SensorA'])
    expect(state.routeQuery.value).toEqual({ aasQuery: JSON.stringify(repoQuery), aasSearchScope: 'repository' })

    resolveRegistry({ items: [createAas('StaleRegistryA')], hasMore: false, success: true })
    await delayedRegistry
    await flushPromises()

    expect((wrapper.vm as any).aasList.map((item: any) => item.id)).toEqual(['SensorA'])
    expect(state.routeQuery.value).toEqual({ aasQuery: JSON.stringify(repoQuery), aasSearchScope: 'repository' })
    expect((wrapper.vm as any).advancedFavoriteId).toBe(repoId)
  })

  it('does not resume scrolling after unmount with local URL search and selection', async () => {
    state.routeQuery.value = { aasSearch: 'alpha', aas: 'https://infra.example/shells/cHVtcA' }
    state.selectedAAS.value = createAas('pump')
    let resolvePage!: (page: any) => void
    mocks.fetchAasShellListPage.mockReturnValueOnce(new Promise(resolve => {
      resolvePage = resolve
    }))
    const wrapper = mount(AASList, { shallow: true })
    await flushPromises()
    expect(mocks.fetchAasShellListPage).toHaveBeenCalledOnce()
    wrapper.unmount()
    vi.useFakeTimers()
    try {
      resolvePage({ items: [createAas('pump'), createAas('alpha')], hasMore: false, source: 'registry' })
      await flushPromises()
      await vi.advanceTimersByTimeAsync(30_000)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
