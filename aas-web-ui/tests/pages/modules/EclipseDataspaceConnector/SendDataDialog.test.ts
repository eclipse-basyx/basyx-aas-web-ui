// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import * as aasCore from '@aas-core-works/aas-core3.1-typescript'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onMounted, ref } from 'vue'
import SendDataDialog from '@/pages/modules/EclipseDataspaceConnector/components/Catalog/Dialogs/SendDataDialog.vue'

const internalSmUrl = 'https://sm-repo.internal/submodels/dXJuOnNtOjE'
const internalAasUrl = 'https://aas-repo.internal/shells/dXJuOmFhczox'

const selection = vi.hoisted(() => ({
  aas: null as any,
  submodels: [] as any[],
}))

const mocks = vi.hoisted(() => ({
  pushData: vi.fn(),
  dispatchSnackbar: vi.fn(),
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({ pushData: mocks.pushData }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({ getSnackbar: { status: false }, dispatchSnackbar: mocks.dispatchSnackbar }),
}))

vi.mock('@/pages/modules/EclipseDataspaceConnector/composables/EdcDialogRoute', () => ({
  useEdcDialogRoute: () => ({ dialogState: () => ref(null) }),
}))

const slotStub = { template: '<div><slot /></div>' }
const defaultCatalogDataset = { '@id': 'push-asset' }

function mountDialog (catalogDataset: Record<string, unknown> = defaultCatalogDataset) {
  return mount(SendDataDialog, {
    props: {
      modelValue: true,
      proxyId: 'proxy-a',
      businessPartner: { id: 'provider-a', name: 'Provider A', counterPartyId: 'BPNL-A', counterPartyAddress: 'https://provider-a.test/api/v1/dsp' } as any,
      catalogDataset,
    },
    global: {
      stubs: {
        // The selection of the drawers: the AAS and its Submodels as loaded by the repository clients
        'InfrastructureSelectionDrawers': {
          emits: ['update:aas', 'update:submodels'],
          setup (_props: unknown, { emit }: { emit: (event: string, value: unknown) => void }) {
            onMounted(() => {
              emit('update:aas', { aas: selection.aas }) // An item of the AAS list
              emit('update:submodels', selection.submodels)
            })
          },
          template: '<div />',
        },
        'JsonPreviewTabs': true,
        'SelectAasEmptyState': true,
        'v-dialog': slotStub,
        'v-sheet': slotStub,
        'v-card-title': slotStub,
        'v-card-text': slotStub,
        'v-card-actions': slotStub,
        'v-layout': slotStub,
        'v-main': slotStub,
        'v-container': slotStub,
        'v-alert': slotStub,
        'v-divider': true,
        'v-spacer': true,
        'v-btn': { props: ['text', 'disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')">{{ text }}</button>' },
      },
    },
  })
}

async function clickButton (wrapper: ReturnType<typeof mountDialog>, text: string): Promise<void> {
  await wrapper.findAll('button').find(button => button.text() === text)!.trigger('click')
  await flushPromises()
}

describe('SendDataDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.pushData.mockResolvedValue({ success: true, data: { data: {}, edc: {} } })
    selection.aas = {
      modelType: 'AssetAdministrationShell',
      id: 'urn:aas:1',
      path: internalAasUrl,
      endpoints: [{ protocolInformation: { href: internalAasUrl }, interface: 'AAS-3.0' }],
      submodels: [
        { type: 'ModelReference', keys: [{ type: 'Submodel', value: 'urn:sm:1' }] },
        { type: 'ModelReference', keys: [{ type: 'Submodel', value: 'urn:sm:2' }] },
      ],
    }
    selection.submodels = [{
      modelType: 'Submodel',
      id: 'urn:sm:1',
      idShort: 'Nameplate',
      path: internalSmUrl,
      endpoints: [{ protocolInformation: { href: internalSmUrl }, interface: 'SUBMODEL-3.0' }],
      submodelElements: [],
    }]
  })

  it('sends a Submodel without the internal repository URLs', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    await clickButton(wrapper, 'Send Submodel')

    expect(mocks.pushData).toHaveBeenCalledWith('proxy-a', expect.objectContaining({
      counterPartyId: 'BPNL-A',
      assetId: 'push-asset',
      data: { modelType: 'Submodel', id: 'urn:sm:1', idShort: 'Nameplate' }, // Without the empty list
    }))
  })

  it('sends to a dataset of a compacted catalog by its id', async () => {
    const wrapper = mountDialog({ id: 'push-asset' })
    await flushPromises()

    await clickButton(wrapper, 'Send Submodel')

    expect(wrapper.text()).toContain('Send Data to push-asset')
    expect(mocks.pushData).toHaveBeenCalledWith('proxy-a', expect.objectContaining({ assetId: 'push-asset' }))
  })

  it('sends the AAS Environment without the internal repository URLs, with only the selected Submodels', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    await clickButton(wrapper, 'Send AAS')

    const environment = mocks.pushData.mock.calls[0]![1].data
    expect(environment).toEqual({
      assetAdministrationShells: [{
        modelType: 'AssetAdministrationShell',
        id: 'urn:aas:1',
        submodels: [{ type: 'ModelReference', keys: [{ type: 'Submodel', value: 'urn:sm:1' }] }],
      }],
      submodels: [{ modelType: 'Submodel', id: 'urn:sm:1', idShort: 'Nameplate' }],
    })
    expect(JSON.stringify(environment)).not.toContain('.internal')
  })

  it('leaves out the Submodel references of the AAS when none of them is selected', async () => {
    selection.aas.submodels = [{ type: 'ModelReference', keys: [{ type: 'Submodel', value: 'urn:sm:2' }] }]
    const wrapper = mountDialog()
    await flushPromises()

    await clickButton(wrapper, 'Send AAS')

    const environment = mocks.pushData.mock.calls[0]![1].data
    expect(environment.assetAdministrationShells[0]).not.toHaveProperty('submodels')
  })

  it('sends an AAS Environment that aas-core verifies without errors, also from empty lists', async () => {
    selection.aas.assetInformation = { assetKind: 'Instance', globalAssetId: 'urn:asset:1' }
    // Empty lists as a repository may return them, which the metamodel doesn't allow
    selection.aas.description = []
    selection.submodels[0].description = []
    selection.submodels[0].submodelElements = [{ modelType: 'SubmodelElementCollection', idShort: 'Empty', value: [] }]
    const wrapper = mountDialog()
    await flushPromises()

    await clickButton(wrapper, 'Send AAS')

    const environmentOrError = aasCore.jsonization.environmentFromJsonable(mocks.pushData.mock.calls[0]![1].data)
    expect(environmentOrError.error).toBeNull()
    const errors = [...aasCore.verification.verify(environmentOrError.mustValue())].map(error => error.message)
    expect(errors).toEqual([])
    expect(wrapper.text()).not.toContain('does not conform to the AAS metamodel')
  })

  it('warns about an AAS Environment that does not conform to the AAS metamodel, but still sends it', async () => {
    selection.aas.assetInformation = { assetKind: 'Instance', globalAssetId: 'urn:asset:1' }
    selection.submodels[0].idShort = 'Name plate' // No valid idShort
    const wrapper = mountDialog()
    await flushPromises()

    expect(wrapper.text()).toContain('The AAS Environment does not conform to the AAS metamodel. Validation found 1 issue. The partner may refuse the data.')
    expect(wrapper.text()).toContain('submodels[0].idShort: ')

    await clickButton(wrapper, 'Send AAS')

    expect(mocks.pushData).toHaveBeenCalled()
  })
})
