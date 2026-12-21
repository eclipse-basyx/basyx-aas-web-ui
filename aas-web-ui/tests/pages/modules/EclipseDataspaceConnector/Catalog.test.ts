// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXPartner } from '@/types/Infrastructure'
import type * as Vuetify from 'vuetify'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, type Ref, ref } from 'vue'
import Catalog from '@/pages/modules/EclipseDataspaceConnector/components/Catalog/Catalog.vue'

const mocks = vi.hoisted(() => ({
  queryCatalogPage: vi.fn(),
  fetchData: vi.fn(),
  fetchStatus: vi.fn(),
  dispatchSnackbar: vi.fn(),
  findCatalogDataset: vi.fn(),
  infrastructureStore: null as unknown as { getSelectedInfrastructure: { catenaX: { edc: Record<string, unknown> } } },
  // State of the Send Data dialog in the URL
  dialog: null as unknown as { open: Ref<boolean>, state: Record<string, Ref<string | null>> },
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({ fetchData: mocks.fetchData, fetchStatus: mocks.fetchStatus }),
}))

vi.mock('@/pages/modules/EclipseDataspaceConnector/composables/EdcCatalogQuery', () => ({
  useEdcCatalogQuery: () => ({ queryCatalogPage: mocks.queryCatalogPage, findCatalogDataset: mocks.findCatalogDataset }),
}))

vi.mock('@/pages/modules/EclipseDataspaceConnector/composables/EdcDialogRoute', () => ({
  useEdcDialogRoute: () => ({
    dialogOpen: () => mocks.dialog.open,
    dialogState: (key: string) => mocks.dialog.state[key],
  }),
}))

vi.mock('@/composables/ModuleHandling', () => ({
  useModuleHandling: () => ({ getModuleRouteLocation: () => undefined }),
}))

vi.mock('@/composables/ClipboardUtil', () => ({
  useClipboardUtil: () => ({ copyToClipboard: vi.fn() }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => mocks.infrastructureStore,
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({ getSnackbar: { status: false }, dispatchSnackbar: mocks.dispatchSnackbar }),
}))

vi.mock('vuetify', async importOriginal => {
  const current = { value: { colors: { primary: '#1976d2' }, dark: false } }
  return { ...(await importOriginal<typeof Vuetify>()), useTheme: () => ({ current, global: { current } }) }
})

const partnerA: CatenaXPartner = { id: 'partner-a', name: 'Partner A', counterPartyId: 'BPNL-A', counterPartyAddress: 'https://a.test/api/v1/dsp' }
const partnerB: CatenaXPartner = { id: 'partner-b', name: 'Partner B', counterPartyId: 'BPNL-B', counterPartyAddress: 'https://b.test/api/v1/dsp' }

const slotStub = { template: '<div><slot /></div>' }
const selectStub = { props: ['label', 'items', 'modelValue'], emits: ['update:modelValue'], template: '<div />' }
const buttonStub = { props: ['text', 'disabled'], emits: ['click'], template: '<button :data-text="text" :disabled="disabled" @click="$emit(\'click\')">{{ text }}</button>' }
// Renders the activator, and the tooltip text only while the tooltip is enabled
const tooltipStub = {
  props: ['text', 'disabled'],
  template: '<div><slot name="activator" :props="{}" /><span v-if="text && !disabled" class="tooltip">{{ text }}</span></div>',
}

function mountCatalog () {
  const wrapper = mount(Catalog, {
    global: {
      stubs: {
        'v-container': slotStub,
        'v-layout': slotStub,
        'v-navigation-drawer': slotStub,
        'v-card': slotStub,
        'v-card-title': slotStub,
        'v-card-text': slotStub,
        'v-main': slotStub,
        'v-list': slotStub,
        'v-sheet': slotStub,
        'v-select': selectStub,
        'v-virtual-scroll': { props: ['items'], template: '<div><div v-for="item in items" :key="item[\'@id\'] ?? item.id"><slot :item="item" /></div></div>' },
        'v-list-item': { emits: ['click'], template: '<div class="dataset" @click="$emit(\'click\')"><slot /></div>' },
        'v-list-item-title': { template: '<div class="title"><slot /></div>' },
        'v-list-item-subtitle': { template: '<div class="subtitle"><slot /></div>' },
        'v-btn': buttonStub,
        'v-empty-state': { props: ['title'], template: '<div class="empty">{{ title }}</div>' },
        'JSONPreview': { props: ['title', 'jsonContent'], template: '<div class="preview" :data-title="title">{{ JSON.stringify(jsonContent) }}</div>' },
        'SendDataDialog': true,
        'ImportSubmodelDialog': true,
        'v-tooltip': tooltipStub,
        'v-menu': true,
        'v-divider': true,
        'v-spacer': true,
        'v-icon': true,
        'v-skeleton-loader': true,
        'v-progress-linear': true,
      },
    },
  })
  const partnerSelect = wrapper.findAllComponents(selectStub)
    .find(select => select.props('label') === 'Select Business Partner') as VueWrapper<any>
  return { wrapper, partnerSelect }
}

// The datasets of the fixtures have no name, so their title is their ID
function datasetIds (wrapper: VueWrapper<any>): string[] {
  return wrapper.findAll('.dataset').map(dataset => dataset.text())
}

function previewTitles (wrapper: VueWrapper<any>): string[] {
  return wrapper.findAll('.preview').map(preview => preview.attributes('data-title')!)
}

// A compacted catalog may name the ID of a dataset `id` instead of `@id`
function catalogOf (partner: CatenaXPartner, ids: string[], idKey: '@id' | 'id' = '@id') {
  return { success: true, data: ids.map(id => ({ [idKey]: id, partner: partner.id })), hasMore: false }
}

describe('Catalog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.infrastructureStore = reactive({
      getSelectedInfrastructure: { catenaX: { edc: { proxyId: 'proxy-a', partners: [partnerA, partnerB], defaultPartnerId: 'partner-a' } } },
    })
    mocks.queryCatalogPage.mockImplementation(async (_proxyId: string, partner: CatenaXPartner) =>
      catalogOf(partner, partner.id === 'partner-a' ? ['asset-a1', 'asset-a2'] : ['asset-b1']))
    mocks.fetchStatus.mockResolvedValue({ dataPushAllowed: false })
    mocks.findCatalogDataset.mockResolvedValue(null)
    mocks.dialog = { open: ref(false), state: { proxy: ref(null), partner: ref(null), dataset: ref(null) } }
  })

  function switchInfrastructure (edc: Record<string, unknown>): void {
    mocks.infrastructureStore.getSelectedInfrastructure = { catenaX: { edc } }
  }

  function openSendDataDialog (state: { proxy: string, partner: string, dataset: string }): void {
    mocks.dialog.open.value = true
    mocks.dialog.state.proxy!.value = state.proxy
    mocks.dialog.state.partner!.value = state.partner
    mocks.dialog.state.dataset!.value = state.dataset
  }

  it('loads the catalog of the default partner and of a newly selected one, without the previous selection', async () => {
    const { wrapper, partnerSelect } = mountCatalog()
    await flushPromises()
    expect(mocks.queryCatalogPage).toHaveBeenLastCalledWith('proxy-a', expect.objectContaining({ id: 'partner-a' }), 'all', expect.anything())
    expect(datasetIds(wrapper)).toEqual(['asset-a1', 'asset-a2'])

    await wrapper.find('.dataset').trigger('click')
    expect(previewTitles(wrapper)).toEqual(['Catalog Dataset'])

    partnerSelect.vm.$emit('update:modelValue', partnerB)
    await flushPromises()

    expect(mocks.queryCatalogPage).toHaveBeenLastCalledWith('proxy-a', expect.objectContaining({ id: 'partner-b' }), 'all', expect.anything())
    expect(datasetIds(wrapper)).toEqual(['asset-b1'])
    expect(previewTitles(wrapper)).toEqual([])
    expect(wrapper.text()).toContain('Select Catalog Dataset')
  })

  it('titles a dataset by its name and shows its ID below, or by its ID alone without a name', async () => {
    mocks.queryCatalogPage.mockResolvedValue({
      success: true,
      data: [{ '@id': 'asset-a1', 'edc:name': 'Nameplate Submodel' }, { '@id': 'asset-a2' }],
      hasMore: false,
    })
    const { wrapper } = mountCatalog()
    await flushPromises()

    const titles = wrapper.findAll('.dataset').map(dataset => [dataset.find('.title').text(), dataset.find('.subtitle').text()])
    expect(titles).toEqual([['Nameplate SM', 'asset-a1'], ['asset-a2', '']])
  })

  it('stops loading a filter without matches after a few pages, and loads on with Load more', async () => {
    mocks.queryCatalogPage.mockImplementation(async (_proxyId: string, _partner: CatenaXPartner, _filter: string, page: { offset: number }) =>
      ({ success: true, data: [], hasMore: true, nextOffset: page.offset + 5000 }))
    const { wrapper } = mountCatalog()
    await flushPromises()

    expect(mocks.queryCatalogPage).toHaveBeenCalledTimes(3)
    expect(wrapper.text()).toContain('No matches in the first 15,000 Catalog Datasets')

    await wrapper.find('button[data-text="Load more"]').trigger('click')
    await flushPromises()

    expect(mocks.queryCatalogPage).toHaveBeenCalledTimes(6)
    expect(wrapper.text()).toContain('No matches in the first 30,000 Catalog Datasets')
  })

  it('keeps no catalog of the previous partner when the new one has no address', async () => {
    const { wrapper, partnerSelect } = mountCatalog()
    await flushPromises()

    partnerSelect.vm.$emit('update:modelValue', { ...partnerB, counterPartyAddress: '' })
    await flushPromises()

    expect(mocks.queryCatalogPage).toHaveBeenCalledTimes(1)
    expect(datasetIds(wrapper)).toEqual([])
  })

  it('loads the catalog from the new EDC after switching to an infrastructure with the same partner, without the selection and dialog of the previous one', async () => {
    mocks.queryCatalogPage.mockImplementation(async (proxyId: string, partner: CatenaXPartner) =>
      catalogOf(partner, [proxyId === 'proxy-a' ? 'push-asset-a' : 'push-asset-b']))
    const { wrapper } = mountCatalog()
    await flushPromises()
    await wrapper.find('.dataset').trigger('click')
    mocks.dialog.open.value = true

    switchInfrastructure({ proxyId: 'proxy-b', partners: [partnerA, partnerB], defaultPartnerId: 'partner-a' })
    await flushPromises()

    expect(mocks.queryCatalogPage).toHaveBeenCalledTimes(2)
    expect(mocks.queryCatalogPage).toHaveBeenLastCalledWith('proxy-b', expect.objectContaining({ id: 'partner-a' }), 'all', expect.anything())
    expect(datasetIds(wrapper)).toEqual(['push-asset-b'])
    expect(previewTitles(wrapper)).toEqual([])
    expect(mocks.dialog.open.value).toBe(false)
  })

  it('asks the new EDC only for its own partners after switching to an infrastructure with other partners', async () => {
    const partnerC: CatenaXPartner = { id: 'partner-c', name: 'Partner C', counterPartyId: 'BPNL-C', counterPartyAddress: 'https://c.test/api/v1/dsp' }
    const movedPartnerA = { ...partnerA, counterPartyAddress: 'https://a-elsewhere.test/api/v1/dsp' }
    mountCatalog()
    await flushPromises()

    switchInfrastructure({ proxyId: 'proxy-c', partners: [partnerC], defaultPartnerId: 'partner-c' })
    await flushPromises()
    switchInfrastructure({ proxyId: 'proxy-d', partners: [movedPartnerA], defaultPartnerId: 'partner-a' })
    await flushPromises()
    // The same partner A under another ID isn't the selected one
    switchInfrastructure({ proxyId: 'proxy-e', partners: [{ ...movedPartnerA, id: 'partner-a-renamed' }, partnerB], defaultPartnerId: 'partner-b' })
    await flushPromises()

    // Partner A of proxy-a is never sent to the EDC of proxy-c, nor with its old address to the one of proxy-d
    expect(mocks.queryCatalogPage.mock.calls.map(([proxyId, partner]) => [proxyId, partner.counterPartyAddress])).toEqual([
      ['proxy-a', partnerA.counterPartyAddress],
      ['proxy-c', partnerC.counterPartyAddress],
      ['proxy-d', movedPartnerA.counterPartyAddress],
      ['proxy-e', partnerB.counterPartyAddress],
    ])
  })

  it('loads the catalog from the new address when the address of the selected partner changes in the config', async () => {
    const { partnerSelect } = mountCatalog()
    await flushPromises()

    const movedPartnerA = { ...partnerA, counterPartyAddress: 'https://a-new.test/api/v1/dsp' }
    switchInfrastructure({ proxyId: 'proxy-a', partners: [movedPartnerA, partnerB], defaultPartnerId: 'partner-a' })
    await flushPromises()

    expect(mocks.queryCatalogPage).toHaveBeenCalledTimes(2)
    expect(mocks.queryCatalogPage).toHaveBeenLastCalledWith('proxy-a', movedPartnerA, 'all', expect.anything())
    expect(partnerSelect.props('modelValue')).toEqual(movedPartnerA)
  })

  it('keeps the selected partner and its catalog when the config changes elsewhere', async () => {
    mountCatalog()
    await flushPromises()

    switchInfrastructure({ proxyId: 'proxy-a', partners: [partnerA], defaultPartnerId: 'partner-a' })
    await flushPromises()

    expect(mocks.queryCatalogPage).toHaveBeenCalledTimes(1)
  })

  it('restores the Send Data dialog from the URL for the EDC it was opened for', async () => {
    mocks.queryCatalogPage.mockResolvedValue(catalogOf(partnerA, ['push-asset']))
    openSendDataDialog({ proxy: 'proxy-a', partner: 'partner-a', dataset: 'push-asset' })
    const { wrapper } = mountCatalog()
    await flushPromises()

    expect(mocks.dialog.open.value).toBe(true)
    expect(previewTitles(wrapper)).toEqual(['Catalog Dataset'])
  })

  it('restores the Send Data dialog from the URL for a dataset of a compacted catalog', async () => {
    mocks.queryCatalogPage.mockResolvedValue(catalogOf(partnerA, ['push-asset'], 'id'))
    openSendDataDialog({ proxy: 'proxy-a', partner: 'partner-a', dataset: 'push-asset' })
    const { wrapper } = mountCatalog()
    await flushPromises()

    expect(mocks.dialog.open.value).toBe(true)
    expect(previewTitles(wrapper)).toEqual(['Catalog Dataset'])
  })

  it('closes a Send Data dialog from the URL that was opened for another EDC', async () => {
    mocks.queryCatalogPage.mockResolvedValue(catalogOf(partnerA, ['push-asset']))
    openSendDataDialog({ proxy: 'proxy-b', partner: 'partner-a', dataset: 'push-asset' })
    const { wrapper } = mountCatalog()
    await flushPromises()

    expect(mocks.dialog.open.value).toBe(false)
    expect(previewTitles(wrapper)).toEqual([])
  })

  it('fetches the data of the selected dataset from the partner and shows it', async () => {
    mocks.fetchData.mockResolvedValue({ success: true, data: { data: { value: 42 } } })
    const { wrapper } = mountCatalog()
    await flushPromises()
    await wrapper.find('.dataset').trigger('click')

    await wrapper.find('button[data-text="Fetch Data"]').trigger('click')
    await flushPromises()

    expect(mocks.fetchData).toHaveBeenCalledWith('proxy-a', {
      counterPartyId: 'BPNL-A',
      counterPartyAddress: 'https://a.test/api/v1/dsp',
      assetId: 'asset-a1',
    })
    expect(previewTitles(wrapper)).toEqual(['Catalog Dataset', 'Fetched Data'])
    expect(wrapper.find('.preview[data-title="Fetched Data"]').text()).toBe('{"value":42}')
    expect(wrapper.find('button[data-text="Data Fetched"]').exists()).toBe(true)
  })

  it('lists, fetches and deselects a dataset of a compacted catalog by its id', async () => {
    mocks.queryCatalogPage.mockResolvedValue(catalogOf(partnerA, ['asset-a1', 'asset-a2'], 'id'))
    mocks.fetchData.mockResolvedValue({ success: true, data: { data: { value: 42 } } })
    const { wrapper } = mountCatalog()
    await flushPromises()
    expect(datasetIds(wrapper)).toEqual(['asset-a1', 'asset-a2'])

    await wrapper.find('.dataset').trigger('click')
    await wrapper.find('button[data-text="Fetch Data"]').trigger('click')
    await flushPromises()
    expect(mocks.fetchData).toHaveBeenCalledWith('proxy-a', expect.objectContaining({ assetId: 'asset-a1' }))

    await wrapper.find('.dataset').trigger('click')
    expect(previewTitles(wrapper)).toEqual([])
  })

  it('drops fetched data of a dataset that is no longer selected', async () => {
    let resolveFetch: (result: unknown) => void = () => {}
    mocks.fetchData.mockReturnValue(new Promise(resolve => {
      resolveFetch = resolve
    }))
    const { wrapper } = mountCatalog()
    await flushPromises()
    await wrapper.findAll('.dataset')[0]!.trigger('click')
    await wrapper.find('button[data-text="Fetch Data"]').trigger('click')

    await wrapper.findAll('.dataset')[1]!.trigger('click')
    resolveFetch({ success: true, data: { data: { value: 42 } } })
    await flushPromises()

    expect(previewTitles(wrapper)).toEqual(['Catalog Dataset'])
    expect(wrapper.find('.preview').text()).toContain('asset-a2')
  })

  it('shows a failure message when the fetch fails', async () => {
    mocks.fetchData.mockResolvedValue({ success: false, status: 502 })
    const { wrapper } = mountCatalog()
    await flushPromises()
    await wrapper.find('.dataset').trigger('click')

    await wrapper.find('button[data-text="Fetch Data"]').trigger('click')
    await flushPromises()

    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({ baseError: 'Failed to fetch the data.' }))
    expect(previewTitles(wrapper)).toEqual(['Catalog Dataset'])
  })

  it('enables Send Data for a push asset if the BFF allows pushing', async () => {
    mocks.fetchStatus.mockResolvedValue({ dataPushAllowed: true })
    mocks.queryCatalogPage.mockResolvedValue(catalogOf(partnerA, ['push-asset']))
    const { wrapper } = mountCatalog()
    await flushPromises()

    await wrapper.find('.dataset').trigger('click')

    expect(mocks.fetchStatus).toHaveBeenCalledWith('proxy-a')
    expect(wrapper.find('button[data-text="Send Data"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('.tooltip').exists()).toBe(false)
    expect(wrapper.find('button[data-text="Fetch Data"]').exists()).toBe(false)
  })

  it('offers Fetch Data for a dataset whose @id is no push asset, even if its id is', async () => {
    mocks.fetchStatus.mockResolvedValue({ dataPushAllowed: true })
    mocks.queryCatalogPage.mockResolvedValue({ success: true, data: [{ '@id': 'asset-1', 'id': 'push-asset' }], hasMore: false })
    const { wrapper } = mountCatalog()
    await flushPromises()

    await wrapper.find('.dataset').trigger('click')

    expect(datasetIds(wrapper)).toEqual(['asset-1'])
    expect(wrapper.find('button[data-text="Fetch Data"]').exists()).toBe(true)
    expect(wrapper.find('button[data-text="Send Data"]').exists()).toBe(false)
  })

  it('disables Send Data for a push asset and tells why if the BFF doesn\'t allow pushing', async () => {
    mocks.queryCatalogPage.mockResolvedValue(catalogOf(partnerA, ['push-asset']))
    const { wrapper } = mountCatalog()
    await flushPromises()

    await wrapper.find('.dataset').trigger('click')

    expect(wrapper.find('button[data-text="Send Data"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('.tooltip').text()).toBe(
      'You may not send data through the EDC proxy "proxy-a". '
      + 'The EDC BFF allows it when allowDataPush is set for this proxy and, with JWT auth, you have one of its dataPushRoles.',
    )
  })
})
