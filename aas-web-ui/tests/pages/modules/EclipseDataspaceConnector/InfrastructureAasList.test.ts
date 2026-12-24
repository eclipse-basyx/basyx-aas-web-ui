// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import AASListItem from '@/components/AppNavigation/AASListItem.vue'
import InfrastructureAasList from '@/pages/modules/EclipseDataspaceConnector/components/Shared/InfrastructureAasList.vue'

const mocks = vi.hoisted(() => ({
  fetchAasListPage: vi.fn(),
  fetchAasRepositoryDescription: vi.fn(),
  queryPage: vi.fn(),
}))

vi.mock('@/composables/Client/AASRepositoryClient', () => ({
  useAASRepositoryClient: () => ({
    fetchAasListPage: mocks.fetchAasListPage,
    fetchAasRepositoryDescription: mocks.fetchAasRepositoryDescription,
    getAasEndpointById: (id: string) => `https://repo.test/shells/${id}`,
  }),
}))

vi.mock('@/composables/Client/QueryLanguageClient', () => ({
  useQueryLanguageClient: () => ({ queryPage: mocks.queryPage }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    getSelectedInfrastructureId: 'app',
    setAuthenticationStatusForInfrastructure: vi.fn(),
  }),
}))

vi.mock('vuetify', async importOriginal => ({
  ...await importOriginal() as object,
  useTheme: () => ({ current: ref({ colors: { primary: '#000000', listItem: '#ffffff' } }) }),
}))

const aasRepositoryQueryProfile = 'https://basyx.org/aas/API/3/2/AssetAdministrationShellRepositoryServiceSpecification/SSP-001'

const infrastructure = {
  id: 'repo',
  name: 'Repository',
  template: 'full',
  components: {
    AASDiscovery: { url: '' },
    AASRegistry: { url: '' },
    SubmodelRegistry: { url: '' },
    AASRepo: { url: 'https://repo.test/shells' },
    SubmodelRepo: { url: '' },
    ConceptDescriptionRepo: { url: '' },
  },
}

function aas (id: string): any {
  return { id, idShort: id.split(':').at(-1) }
}

async function mountList () {
  const wrapper = shallowMount(InfrastructureAasList, {
    props: { infrastructure: infrastructure as any },
    global: { renderStubDefaultSlot: true },
  })
  await flushPromises()
  return { wrapper, vm: wrapper.vm as any }
}

function ids (items: any[]): string[] {
  return items.map(item => item.id)
}

describe('InfrastructureAasList', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mocks.fetchAasListPage.mockResolvedValue({ items: [aas('urn:aas:beta'), aas('urn:aas:alpha')], hasMore: false })
    mocks.fetchAasRepositoryDescription.mockResolvedValue(null)
    mocks.queryPage.mockResolvedValue({ items: [aas('urn:aas:gamma')], hasMore: false, success: true })
  })

  it('lists the AAS of the infrastructure with their endpoints and toggles the selection', async () => {
    const { wrapper, vm } = await mountList()

    expect(ids(vm.aasList)).toEqual(['urn:aas:alpha', 'urn:aas:beta'])
    expect(vm.aasList[0].endpoints[0].protocolInformation.href).toBe('https://repo.test/shells/urn:aas:alpha')
    expect(vm.aasList[0].aas).toEqual(aas('urn:aas:alpha'))

    vm.selectAas(vm.aasList[1])
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([vm.aasList[1]])
  })

  it('filters the loaded AAS without query support and keeps the selected AAS above the list', async () => {
    const { wrapper, vm } = await mountList()
    await wrapper.setProps({ modelValue: vm.aasList[1] } as any)

    vm.searchValue = 'alpha'
    await vm.submitSearch()

    expect(ids(vm.aasList)).toEqual(['urn:aas:alpha'])
    expect(vm.pinnedAas.id).toBe('urn:aas:beta')
    expect(mocks.queryPage).not.toHaveBeenCalled()

    await vm.clearQuerySearch()
    expect(vm.searchValue).toBe('')
    expect(ids(vm.aasList)).toEqual(['urn:aas:alpha'])
    expect(vm.pinnedAas.id).toBe('urn:aas:beta')

    // The fixed row shows the selected AAS and deselects it on click
    const fixedRow = wrapper.findComponent(AASListItem)
    expect(fixedRow.props()).toMatchObject({ item: vm.pinnedAas, selected: true })
    fixedRow.vm.$emit('select')
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([null])
    expect(ids(vm.aasList)).toEqual(['urn:aas:alpha', 'urn:aas:beta'])
    expect(wrapper.findComponent(AASListItem).exists()).toBe(false)
  })

  it('keeps the selected AAS above the list when a reload renames it under the same ID', async () => {
    const { wrapper, vm } = await mountList()
    const selected = vm.aasList[0]
    await wrapper.setProps({ modelValue: selected } as any)
    mocks.fetchAasListPage.mockResolvedValue({ items: [{ id: 'urn:aas:alpha', idShort: 'renamed' }, aas('urn:aas:beta')], hasMore: false })

    await vm.clearQuerySearch()

    expect(ids(vm.aasList)).toEqual(['urn:aas:beta'])
    expect(vm.pinnedAas).toStrictEqual(selected)
    expect(vm.pinnedAas.aas.idShort).toBe('alpha')
  })

  it('runs an advanced query on the AAS Repository and closes its dialog', async () => {
    mocks.fetchAasRepositoryDescription.mockResolvedValue({ profiles: [aasRepositoryQueryProfile] })
    const { vm } = await mountList()
    expect(vm.queryAvailable).toBe(true)

    vm.openSearchDialog()
    expect(vm.advancedQueryDialog).toBe(true)
    await vm.executeAdvancedQuery({ $condition: { $boolean: true } })

    expect(mocks.queryPage).toHaveBeenCalledWith('https://repo.test/shells', 'aas-repository', expect.anything(), expect.objectContaining({ infrastructure }))
    expect(ids(vm.aasList)).toEqual(['urn:aas:gamma'])
    expect(vm.advancedQueryDialog).toBe(false)
  })

  it('shows no empty state when the query matches only the selected AAS', async () => {
    mocks.fetchAasRepositoryDescription.mockResolvedValue({ profiles: [aasRepositoryQueryProfile] })
    mocks.queryPage.mockResolvedValue({ items: [aas('urn:aas:alpha')], hasMore: false, success: true })
    const { wrapper, vm } = await mountList()
    await wrapper.setProps({ modelValue: vm.aasList[0] } as any)

    await vm.executeAdvancedQuery({ $condition: { $boolean: true } })

    expect(vm.aasList).toEqual([])
    expect(vm.pinnedAas.id).toBe('urn:aas:alpha')
    expect(wrapper.html()).not.toContain('No matching AAS')

    mocks.queryPage.mockResolvedValue({ items: [], hasMore: false, success: true })
    await vm.executeAdvancedQuery({ $condition: { $boolean: false } })
    expect(wrapper.html()).toContain('No matching AAS')
  })

  it('reports an AAS Repository without AAS', async () => {
    mocks.fetchAasListPage.mockResolvedValue({ items: [], hasMore: false })
    const { wrapper } = await mountList()

    expect(wrapper.emitted('update:unavailable')?.at(-1)).toEqual(['empty'])
  })
})
