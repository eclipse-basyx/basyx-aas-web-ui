// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXPartner } from '@/types/Infrastructure'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import CatalogDatasetDetails from '@/pages/modules/EclipseDataspaceConnector/components/Catalog/CatalogDatasetDetails.vue'

const mocks = vi.hoisted(() => ({
  getModuleRouteLocation: vi.fn(),
  infrastructureStore: null as unknown as { getSelectedInfrastructure: Record<string, unknown> },
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({ fetchData: vi.fn() }),
}))

vi.mock('@/composables/ModuleHandling', () => ({
  useModuleHandling: () => ({ getModuleRouteLocation: mocks.getModuleRouteLocation }),
}))

vi.mock('@/pages/modules/EclipseDataspaceConnector/composables/EdcRequestFailure', () => ({
  edcBffFailureText: vi.fn(),
  useEdcRequestFailureMessage: () => ({ showFailureMessage: vi.fn() }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => mocks.infrastructureStore,
}))

const partner: CatenaXPartner = { id: 'partner-a', counterPartyId: 'BPNL-A', counterPartyAddress: 'https://a.test/api/v1/dsp' }
const dtrDataset = { '@id': 'dtr-asset', 'dct:type': { '@id': 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry' } }

const slotStub = { template: '<div><slot /></div>' }
const buttonStub = { props: ['text', 'to'], template: '<button :data-text="text">{{ text }}</button>' }

function mountDetails (dataset: unknown) {
  return mount(CatalogDatasetDetails, {
    props: {
      businessPartner: partner,
      dataset,
      proxyId: 'proxy-a',
      listLoading: false,
      catalogRequestFailed: false,
      dataPushAllowed: false,
    },
    global: {
      stubs: {
        'v-container': slotStub,
        'v-btn': buttonStub,
        'v-tooltip': true,
        'v-spacer': true,
        'JSONPreview': true,
        'ImportSubmodelDialog': true,
      },
    },
  })
}

function catenaXplorerButton (wrapper: ReturnType<typeof mountDetails>) {
  return wrapper.findAllComponents(buttonStub).find(button => button.props('text') === 'Open in CatenaXplorer')
}

describe('CatalogDatasetDetails', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getModuleRouteLocation.mockReturnValue({ path: '/modules/catenaxplorer' })
    mocks.infrastructureStore = reactive({
      getSelectedInfrastructure: { template: 'catena-x', catenaX: { accessMode: 'edc' } },
    })
  })

  it('links a Digital Twin Registry to the CatenaXplorer with the partner and the registry', () => {
    const button = catenaXplorerButton(mountDetails(dtrDataset))

    expect(mocks.getModuleRouteLocation).toHaveBeenCalledWith('CatenaXplorer')
    expect(button?.props('to')).toEqual({
      path: '/modules/catenaxplorer',
      query: { counterPartyId: 'BPNL-A', counterPartyAddress: 'https://a.test/api/v1/dsp', dtrAssetId: 'dtr-asset' },
    })
  })

  it('links a compacted Digital Twin Registry by its id', () => {
    const button = catenaXplorerButton(mountDetails({ id: 'dtr-2', type: 'cx-taxo:DigitalTwinRegistry' }))

    expect(button?.props('to')).toMatchObject({ query: { dtrAssetId: 'dtr-2' } })
  })

  it('hides the link for a Digital Twin Registry without an asset ID', () => {
    expect(catenaXplorerButton(mountDetails({ ...dtrDataset, '@id': ' ' }))).toBeUndefined()
  })

  it('links a Digital Twin Registry whose description mentions push to the CatenaXplorer', () => {
    const wrapper = mountDetails({ ...dtrDataset, description: 'Registry for push notifications' })

    expect(catenaXplorerButton(wrapper)).toBeDefined()
  })

  it('hides the link for a Digital Twin Registry recognized only by its name', () => {
    expect(catenaXplorerButton(mountDetails({ '@id': 'dt-registry-1' }))).toBeUndefined()
  })

  it('hides the link if the CatenaXplorer is not available', () => {
    mocks.getModuleRouteLocation.mockReturnValue(undefined)

    expect(catenaXplorerButton(mountDetails(dtrDataset))).toBeUndefined()
  })

  it('hides the link for assets that are no Digital Twin Registry', () => {
    const wrapper = mountDetails({ '@id': 'battery-data' })

    expect(catenaXplorerButton(wrapper)).toBeUndefined()
    expect(wrapper.find('[data-text="Fetch Data"]').exists()).toBe(true)
  })

  it('hides the link if the CatenaXplorer does not access partners through the EDC', () => {
    mocks.infrastructureStore.getSelectedInfrastructure = { template: 'catena-x', catenaX: { accessMode: 'direct' } }

    expect(catenaXplorerButton(mountDetails(dtrDataset))).toBeUndefined()
  })
})
