// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { VueWrapper } from '@vue/test-utils'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import CatenaXplorer from '@/pages/modules/CatenaXplorer/index.vue'

// Pages left mounted would react to the reactive mock state of later tests
enableAutoUnmount(afterEach)

const descriptors = [
  {
    id: 'urn:example:aas:1',
    idShort: 'ExampleShell',
    submodelDescriptors: [
      {
        id: 'urn:example:submodel:1',
        idShort: 'TechnicalData',
        endpoints: [{
          interface: 'SUBMODEL-3.0',
          protocolInformation: { href: 'https://repository.test/submodels/one' },
        }],
      },
      {
        id: 'urn:example:submodel:2',
        idShort: 'Documentation',
        endpoints: [{
          interface: 'SUBMODEL-3.0',
          protocolInformation: { href: 'https://repository.test/submodels/two' },
        }],
      },
    ],
  },
]

// Reactive, so a test can switch the selected infrastructure of a mounted CatenaXplorer
const mockState = await vi.hoisted(async () => (await import('vue')).reactive({
  aasRegistryURL: 'https://registry.test',
  allowEditing: true,
  failureDetails: undefined as string | undefined,
  failureStatus: undefined as number | undefined,
  isMobile: false,
  selectedInfrastructure: {
    id: 'catena-x-direct',
    template: 'catena-x',
    catenaX: { accessMode: 'direct' },
  } as any,
  smViewerEditor: true,
  snackbar: { status: false } as Record<string, unknown>,
}))

const mockRouteState = vi.hoisted(() => ({
  currentRoute: { value: { name: 'CatenaXplorer', query: {} as Record<string, string> } },
  route: { query: {} as Record<string, string> },
}))
const mockDeps = vi.hoisted(() => ({
  consumeFailureDetails: vi.fn(),
  consumeFailureStatus: vi.fn(),
  dispatchSnackbar: vi.fn(),
  fetchAasDescriptorListPage: vi.fn(),
  fetchDtrShellDescriptors: vi.fn(),
  fetchSm: vi.fn(),
  fetchSubmodel: vi.fn(),
  putAasDescriptor: vi.fn(),
  routerPush: vi.fn(),
  routerReplace: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => mockRouteState.route,
  useRouter: () => ({
    currentRoute: mockRouteState.currentRoute,
    push: mockDeps.routerPush,
    replace: mockDeps.routerReplace,
  }),
}))

vi.mock('vuetify', () => ({
  useDisplay: () => ({
    mdAndUp: ref(true),
    smAndDown: ref(false),
  }),
}))

vi.mock('@/composables/Client/AASRegistryClient', () => ({
  useAASRegistryClient: () => ({
    deleteAasDescriptor: vi.fn(),
    fetchAasDescriptorById: vi.fn(),
    fetchAasDescriptorListPage: mockDeps.fetchAasDescriptorListPage,
    postAasDescriptor: vi.fn(),
    putAasDescriptor: mockDeps.putAasDescriptor,
  }),
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({
    consumeLastRequestFailureDetails: vi.fn(),
    fetchDtrShellDescriptorById: vi.fn(),
    fetchDtrShellDescriptors: mockDeps.fetchDtrShellDescriptors,
    fetchSubmodel: mockDeps.fetchSubmodel,
  }),
}))

vi.mock('@/composables/Client/SMRepositoryClient', () => ({
  useSMRepositoryClient: () => ({
    consumeLastRequestFailureDetails: mockDeps.consumeFailureDetails,
    consumeLastRequestFailureStatus: mockDeps.consumeFailureStatus,
    fetchSm: mockDeps.fetchSm,
  }),
}))

vi.mock('@/composables/ClipboardUtil', () => ({
  useClipboardUtil: () => ({ copyToClipboard: vi.fn() }),
}))

vi.mock('@/composables/IDUtils', () => ({
  useIDUtils: () => ({ generateIri: vi.fn(() => 'urn:generated') }),
}))

vi.mock('@/store/EnvironmentStore', () => ({
  useEnvStore: () => ({
    get getAllowEditing () {
      return mockState.allowEditing
    },
    get getAuthorizationPrefix () {
      return 'Bearer'
    },
    get getEndpointConfigAvailable () {
      return true
    },
    get getEnvBasePath () {
      return '/'
    },
    get getSmViewerEditor () {
      return mockState.smViewerEditor
    },
  }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    dispatchUpdateInfrastructure: vi.fn(),
    get getAASRegistryURL () {
      return mockState.aasRegistryURL
    },
    get getAASRepoURL () {
      return 'https://repository.test'
    },
    get getSelectedInfrastructure () {
      return mockState.selectedInfrastructure
    },
    get getSubmodelRepoURL () {
      return 'https://repository.test'
    },
  }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    dispatchSnackbar: mockDeps.dispatchSnackbar,
    get getIsMobile () {
      return mockState.isMobile
    },
    get getSnackbar () {
      return mockState.snackbar
    },
  }),
}))

const dspEndpointA = {
  href: 'https://dp.test/a',
  subprotocolBody: 'id=asset-a;dspEndpoint=https://dsp.test/a',
  assetId: 'asset-a',
  dspEndpoint: 'https://dsp.test/a',
  isComplete: true,
}
const dspEndpointB = {
  href: 'https://dp.test/b',
  subprotocolBody: 'id=asset-b;dspEndpoint=https://dsp.test/b',
  assetId: 'asset-b',
  dspEndpoint: 'https://dsp.test/b',
  isComplete: true,
}
const extendedSubmodelDescriptor = {
  ...descriptors[0]!.submodelDescriptors[0]!,
  endpoints: [
    ...descriptors[0]!.submodelDescriptors[0]!.endpoints,
    {
      interface: 'SUBMODEL-3.0',
      protocolInformation: {
        href: dspEndpointA.href,
        subprotocol: 'DSP',
        subprotocolBody: dspEndpointA.subprotocolBody,
      },
    },
  ],
}

const DescriptorDetailsStub = defineComponent({
  name: 'DescriptorDetails',
  props: { edcSubmodels: { type: Object, default: () => ({}) } },
  emits: ['add-dsp-endpoint', 'load-edc-submodel', 'open-submodel'],
  template: `
    <div>
      <button data-testid="add-dsp" @click="$emit('add-dsp-endpoint', descriptors[0].submodelDescriptors[0])" />
      <button data-testid="load-a" @click="$emit('load-edc-submodel', descriptors[0].submodelDescriptors[0], endpointA)" />
      <button data-testid="load-b" @click="$emit('load-edc-submodel', descriptors[0].submodelDescriptors[0], endpointB)" />
      <pre data-testid="edc-state">{{ JSON.stringify(edcSubmodels) }}</pre>
      <button data-testid="open-one" @click="$emit('open-submodel', descriptors[0].submodelDescriptors[0])">
        Open one
      </button>
      <button data-testid="open-two" @click="$emit('open-submodel', descriptors[0].submodelDescriptors[1])">
        Open two
      </button>
    </div>
  `,
  setup () {
    return { descriptors, endpointA: dspEndpointA, endpointB: dspEndpointB }
  },
})

// Exposes what the dialog gets and lets a test confirm with the extended descriptor
const AddDspEndpointDialogStub = defineComponent({
  name: 'AddDspEndpointDialog',
  props: { error: { type: String, default: '' }, modelValue: Boolean },
  emits: ['add'],
  template: `
    <div data-testid="dsp-dialog" :data-open="modelValue" :data-error="error">
      <button data-testid="dsp-confirm" @click="$emit('add', extended)" />
    </div>
  `,
  setup () {
    return { extended: extendedSubmodelDescriptor }
  },
})

function resolvedSubmodel (id: string) {
  return {
    id,
    idShort: id.endsWith(':1') ? 'TechnicalData' : 'Documentation',
    modelType: 'Submodel',
    submodelElements: [],
  }
}

async function createWrapper (): Promise<VueWrapper> {
  const wrapper = mount(CatenaXplorer, {
    global: {
      stubs: {
        AddDspEndpointDialog: AddDspEndpointDialogStub,
        CatenaXPartnerDialog: true,
        CatenaXplorerNavigationDrawer: true,
        DeleteDescriptorDialog: true,
        DescriptorBrowser: true,
        DescriptorDetails: DescriptorDetailsStub,
        DescriptorEditDialog: true,
        VContainer: { template: '<div><slot /></div>' },
      },
    },
  })
  await flushPromises()
  mockDeps.routerPush.mockClear()
  mockDeps.dispatchSnackbar.mockClear()
  return wrapper
}

describe('CatenaXplorer direct Submodel navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockState.aasRegistryURL = 'https://registry.test'
    mockState.allowEditing = true
    mockState.failureDetails = undefined
    mockState.failureStatus = undefined
    mockState.isMobile = false
    mockState.selectedInfrastructure = {
      id: 'catena-x-direct',
      template: 'catena-x',
      catenaX: { accessMode: 'direct' },
    }
    mockState.smViewerEditor = true
    mockState.snackbar = { status: false }
    mockRouteState.route.query = {}
    mockRouteState.currentRoute.value = { name: 'CatenaXplorer', query: {} }
    mockDeps.consumeFailureDetails.mockImplementation(() => mockState.failureDetails)
    mockDeps.consumeFailureStatus.mockImplementation(() => mockState.failureStatus)
    mockDeps.fetchAasDescriptorListPage.mockResolvedValue({ items: descriptors, hasMore: false })
    mockDeps.fetchSm.mockImplementation((endpoint: string) => {
      return Promise.resolve(resolvedSubmodel(endpoint.endsWith('/one')
        ? 'urn:example:submodel:1'
        : 'urn:example:submodel:2'))
    })
    mockDeps.routerPush.mockImplementation(async (target: { name: string, query: Record<string, string> }) => {
      mockRouteState.currentRoute.value = target
    })
  })

  it.each([
    { allowEditing: true, isMobile: false, routeName: 'SMEditor' },
    { allowEditing: false, isMobile: false, routeName: 'SMViewer' },
    { allowEditing: true, isMobile: true, routeName: 'Visualization' },
  ])('opens the resolved endpoint in $routeName', async ({ allowEditing, isMobile, routeName }) => {
    mockState.allowEditing = allowEditing
    mockState.isMobile = isMobile
    const wrapper = await createWrapper()

    await wrapper.find('[data-testid="open-one"]').trigger('click')
    await flushPromises()

    expect(mockDeps.fetchSm).toHaveBeenCalledWith('https://repository.test/submodels/one')
    expect(mockDeps.routerPush).toHaveBeenCalledWith({
      name: routeName,
      query: { path: 'https://repository.test/submodels/one' },
    })
  })

  it('preserves the actionable authentication snackbar', async () => {
    mockState.failureStatus = 401
    mockState.snackbar = { status: true, kind: 'authentication-required' }
    mockDeps.fetchSm.mockResolvedValue({})
    const wrapper = await createWrapper()

    await wrapper.find('[data-testid="open-one"]').trigger('click')
    await flushPromises()

    expect(mockDeps.routerPush).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
  })

  it('rejects an endpoint that resolves to a different Submodel', async () => {
    mockDeps.fetchSm.mockResolvedValue(resolvedSubmodel('urn:example:submodel:other'))
    const wrapper = await createWrapper()

    await wrapper.find('[data-testid="open-one"]').trigger('click')
    await flushPromises()

    expect(mockDeps.routerPush).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      baseError: 'Could not open Submodel',
      extendedError: expect.stringContaining('urn:example:submodel:other'),
    }))
  })

  it('ignores an older resolution after a newer Submodel was opened', async () => {
    let resolveFirst!: (value: ReturnType<typeof resolvedSubmodel>) => void
    let resolveSecond!: (value: ReturnType<typeof resolvedSubmodel>) => void
    mockDeps.fetchSm
      .mockImplementationOnce(() => new Promise(resolve => {
        resolveFirst = resolve
      }))
      .mockImplementationOnce(() => new Promise(resolve => {
        resolveSecond = resolve
      }))
    const wrapper = await createWrapper()

    await wrapper.find('[data-testid="open-one"]').trigger('click')
    await wrapper.find('[data-testid="open-two"]').trigger('click')
    resolveSecond(resolvedSubmodel('urn:example:submodel:2'))
    await flushPromises()
    resolveFirst(resolvedSubmodel('urn:example:submodel:1'))
    await flushPromises()

    expect(mockDeps.routerPush).toHaveBeenCalledTimes(1)
    expect(mockDeps.routerPush).toHaveBeenCalledWith({
      name: 'SMEditor',
      query: { path: 'https://repository.test/submodels/two' },
    })
  })

  it('does not navigate after CatenaXplorer was left', async () => {
    let resolveRequest!: (value: ReturnType<typeof resolvedSubmodel>) => void
    mockDeps.fetchSm.mockImplementationOnce(() => new Promise(resolve => {
      resolveRequest = resolve
    }))
    const wrapper = await createWrapper()

    await wrapper.find('[data-testid="open-one"]').trigger('click')
    wrapper.unmount()
    resolveRequest(resolvedSubmodel('urn:example:submodel:1'))
    await flushPromises()

    expect(mockDeps.routerPush).not.toHaveBeenCalled()
  })

  it('keeps opening a Submodel when the selected infrastructure is saved', async () => {
    let resolveRequest!: (value: ReturnType<typeof resolvedSubmodel>) => void
    mockDeps.fetchSm.mockImplementationOnce(() => new Promise(resolve => {
      resolveRequest = resolve
    }))
    const wrapper = await createWrapper()

    await wrapper.find('[data-testid="open-one"]').trigger('click')
    // Saving replaces the infrastructure object, here with a new name only
    mockState.selectedInfrastructure = { ...mockState.selectedInfrastructure, name: 'Renamed' }
    await flushPromises()
    resolveRequest(resolvedSubmodel('urn:example:submodel:1'))
    await flushPromises()

    expect(mockDeps.routerPush).toHaveBeenCalledWith({
      name: 'SMEditor',
      query: { path: 'https://repository.test/submodels/one' },
    })
  })

  it('does not navigate after the registry URL of the selected infrastructure changed', async () => {
    let resolveRequest!: (value: ReturnType<typeof resolvedSubmodel>) => void
    mockDeps.fetchSm.mockImplementationOnce(() => new Promise(resolve => {
      resolveRequest = resolve
    }))
    const wrapper = await createWrapper()

    await wrapper.find('[data-testid="open-one"]').trigger('click')
    mockState.aasRegistryURL = 'https://registry-2.test'
    await flushPromises()
    resolveRequest(resolvedSubmodel('urn:example:submodel:1'))
    await flushPromises()

    expect(mockDeps.routerPush).not.toHaveBeenCalled()
  })

  it('loads the descriptors once when switching to another direct infrastructure', async () => {
    await createWrapper()
    mockDeps.fetchAasDescriptorListPage.mockClear()
    mockState.selectedInfrastructure = {
      id: 'catena-x-direct-2',
      template: 'catena-x',
      catenaX: { accessMode: 'direct' },
    }
    mockState.aasRegistryURL = 'https://registry-2.test'
    await flushPromises()

    expect(mockDeps.fetchAasDescriptorListPage).toHaveBeenCalledTimes(1)
  })
})

describe('CatenaXplorer business partner from the URL', () => {
  const partners = [
    { id: 'default', name: 'Default', counterPartyId: 'did:web:default', counterPartyAddress: 'https://default.test/api/v1/dsp' },
    { id: 'linked', name: 'Linked', counterPartyId: 'did:web:linked', counterPartyAddress: 'https://linked.test/api/v1/dsp' },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    mockState.selectedInfrastructure = {
      id: 'catena-x-edc',
      template: 'catena-x',
      catenaX: { accessMode: 'edc', edc: { proxyId: 'test-proxy', defaultPartnerId: 'default', partners } },
    }
    mockRouteState.route.query = {
      counterPartyId: 'did:web:linked',
      counterPartyAddress: 'https://linked.test/api/v1/dsp',
      dtrAssetId: 'dtr-2',
      other: 'kept',
    }
    mockDeps.fetchDtrShellDescriptors.mockResolvedValue({ data: { result: descriptors }, edc: {} })
    mockDeps.routerReplace.mockResolvedValue(undefined)
  })

  it('loads the Digital Twin Registry of the linked partner and removes the partner from the URL', async () => {
    await createWrapper()

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledWith('test-proxy', expect.objectContaining({
      counterPartyId: 'did:web:linked',
      counterPartyAddress: 'https://linked.test/api/v1/dsp',
      dtrAssetId: 'dtr-2',
    }))
    expect(mockDeps.routerReplace).toHaveBeenCalledWith({ query: { other: 'kept' } })
  })

  it.each([
    ['another proxy', 'other-proxy'],
    ['the same proxy', 'test-proxy'],
  ])('forgets the Digital Twin Registry of the linked partner when the infrastructure changes to %s', async (_, proxyId) => {
    await createWrapper()
    mockRouteState.route.query = {}
    mockState.selectedInfrastructure = {
      id: 'other-edc',
      template: 'catena-x',
      catenaX: { accessMode: 'edc', edc: { proxyId, defaultPartnerId: 'default', partners } },
    }
    await flushPromises()

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenLastCalledWith(proxyId, expect.not.objectContaining({
      dtrAssetId: expect.anything(),
    }))
  })

  it('keeps the Digital Twin Registry of the linked partner when the infrastructure is renamed', async () => {
    await createWrapper()
    mockRouteState.route.query = {}
    // Saving replaces the infrastructure object
    mockState.selectedInfrastructure = { ...mockState.selectedInfrastructure, name: 'Renamed' }
    await flushPromises()

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenLastCalledWith('test-proxy', expect.objectContaining({
      dtrAssetId: 'dtr-2',
    }))
  })
})

describe('CatenaXplorer DSP endpoints of a Submodel descriptor', () => {
  const partners = [
    { id: 'default', name: 'Default', counterPartyId: 'did:web:default', counterPartyAddress: 'https://default.test/api/v1/dsp' },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    mockState.selectedInfrastructure = {
      id: 'catena-x-direct',
      template: 'catena-x',
      catenaX: { accessMode: 'direct' },
    }
    mockRouteState.route.query = { descriptorId: 'urn:example:aas:1' }
    mockDeps.fetchAasDescriptorListPage.mockResolvedValue({ items: descriptors, hasMore: false })
  })

  describe('saving', () => {
    it('saves the Digital Twin Registry entry with the extended Submodel descriptor and closes the dialog', async () => {
      mockDeps.putAasDescriptor.mockResolvedValue(true)
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="add-dsp"]').trigger('click')
      expect(wrapper.find('[data-testid="dsp-dialog"]').attributes('data-open')).toBe('true')
      await wrapper.find('[data-testid="dsp-confirm"]').trigger('click')
      await flushPromises()

      expect(mockDeps.putAasDescriptor).toHaveBeenCalledWith({
        ...descriptors[0],
        submodelDescriptors: [extendedSubmodelDescriptor, descriptors[0]!.submodelDescriptors[1]],
      })
      expect(wrapper.find('[data-testid="dsp-dialog"]').attributes('data-open')).toBe('false')
    })

    it('keeps the dialog open with an error when saving fails', async () => {
      mockDeps.putAasDescriptor.mockResolvedValue(false)
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="add-dsp"]').trigger('click')
      await wrapper.find('[data-testid="dsp-confirm"]').trigger('click')
      await flushPromises()

      const dialog = wrapper.find('[data-testid="dsp-dialog"]')
      expect(dialog.attributes('data-open')).toBe('true')
      expect(dialog.attributes('data-error')).toBe('Could not add the DSP endpoint to the Digital Twin Registry.')
    })
  })

  describe('loading through EDC', () => {
    beforeEach(() => {
      mockState.selectedInfrastructure = {
        id: 'catena-x-edc',
        template: 'catena-x',
        catenaX: { accessMode: 'edc', edc: { proxyId: 'test-proxy', defaultPartnerId: 'default', partners } },
      }
      mockDeps.fetchDtrShellDescriptors.mockResolvedValue({ data: { result: descriptors }, edc: {} })
    })

    it('sends href, subprotocol body and DSP endpoint of the clicked endpoint', async () => {
      mockDeps.fetchSubmodel.mockResolvedValue({ data: { id: 'x' }, edc: {} })
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="load-b"]').trigger('click')
      await flushPromises()

      expect(mockDeps.fetchSubmodel).toHaveBeenCalledWith('test-proxy', expect.objectContaining({
        counterPartyAddress: dspEndpointB.dspEndpoint,
        href: dspEndpointB.href,
        subprotocolBody: dspEndpointB.subprotocolBody,
      }))
    })

    it('ignores the response of an endpoint that was replaced by a later load', async () => {
      let resolveFirst!: (value: unknown) => void
      mockDeps.fetchSubmodel
        .mockImplementationOnce(() => new Promise(resolve => {
          resolveFirst = resolve
        }))
        .mockResolvedValueOnce({ data: { id: 'second' }, edc: {} })
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="load-a"]').trigger('click')
      await wrapper.find('[data-testid="load-b"]').trigger('click')
      await flushPromises()
      resolveFirst({ data: { id: 'first' }, edc: {} })
      await flushPromises()

      const state = JSON.parse(wrapper.find('[data-testid="edc-state"]').text())['urn:example:submodel:1']
      expect(state).toMatchObject({ data: { id: 'second' }, endpointHref: dspEndpointB.href })
    })
  })
})
