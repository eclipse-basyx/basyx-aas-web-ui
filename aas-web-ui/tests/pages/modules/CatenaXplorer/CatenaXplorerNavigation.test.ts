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
  triggerAASListReload: 0,
}))

// Reactive, so a test can change the URL of a mounted CatenaXplorer
const mockRouteState = await vi.hoisted(async () => (await import('vue')).reactive({
  currentRoute: { value: { name: 'CatenaXplorer', query: {} as Record<string, string> } },
  route: { query: {} as Record<string, string> },
}))
const mockDeps = vi.hoisted(() => ({
  consumeFailureDetails: vi.fn(),
  consumeFailureStatus: vi.fn(),
  deleteAasDescriptor: vi.fn(),
  dispatchSnackbar: vi.fn(),
  fetchAasDescriptorListPage: vi.fn(),
  fetchDtrShellDescriptorById: vi.fn(),
  fetchDtrShellDescriptors: vi.fn(),
  fetchSm: vi.fn(),
  fetchSubmodel: vi.fn(),
  postAasDescriptor: vi.fn(),
  putAasDescriptor: vi.fn(),
  putSubmodelDescriptorOfAas: vi.fn(),
  fetchAasDescriptorById: vi.fn(),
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
    deleteAasDescriptor: mockDeps.deleteAasDescriptor,
    fetchAasDescriptorById: mockDeps.fetchAasDescriptorById,
    fetchAasDescriptorListPage: mockDeps.fetchAasDescriptorListPage,
    postAasDescriptor: mockDeps.postAasDescriptor,
    putAasDescriptor: mockDeps.putAasDescriptor,
    putSubmodelDescriptorOfAas: mockDeps.putSubmodelDescriptorOfAas,
  }),
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({
    consumeLastRequestFailureDetails: vi.fn(),
    fetchDtrShellDescriptorById: mockDeps.fetchDtrShellDescriptorById,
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
    get getTriggerAASListReload () {
      return mockState.triggerAASListReload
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

// The DSP endpoint is the second entry of `endpoints`, behind one without href that the table leaves out
const submodelDescriptorWithGap = {
  ...extendedSubmodelDescriptor,
  endpoints: [{ interface: 'SUBMODEL-3.0' }, extendedSubmodelDescriptor.endpoints[1]],
}

const onlyDspSubmodelDescriptor = {
  ...extendedSubmodelDescriptor,
  endpoints: [extendedSubmodelDescriptor.endpoints[1]],
}

const DescriptorDetailsStub = defineComponent({
  name: 'DescriptorDetails',
  props: {
    descriptor: { type: Object, default: null },
    edcSubmodels: { type: Object, default: () => ({}) },
    editable: Boolean,
  },
  emits: ['add-dsp-endpoint', 'delete-dsp-endpoint', 'edit-dsp-endpoint', 'load-edc-submodel', 'open-submodel'],
  template: `
    <div>
      <button data-testid="add-dsp" @click="$emit('add-dsp-endpoint', descriptors[0].submodelDescriptors[0])" />
      <button data-testid="add-dsp-shown" @click="$emit('add-dsp-endpoint', descriptor.submodelDescriptors[0])" />
      <button data-testid="edit-dsp" @click="$emit('edit-dsp-endpoint', extended, 1)" />
      <button data-testid="delete-dsp" @click="$emit('delete-dsp-endpoint', withGap, 1)" />
      <button data-testid="delete-only-dsp" @click="$emit('delete-dsp-endpoint', onlyDsp, 0)" />
      <button data-testid="load-a" @click="$emit('load-edc-submodel', descriptors[0].submodelDescriptors[0], endpointA)" />
      <button data-testid="load-b" @click="$emit('load-edc-submodel', descriptors[0].submodelDescriptors[0], endpointB)" />
      <pre data-testid="edc-state">{{ JSON.stringify(edcSubmodels) }}</pre>
      <button data-testid="open-one" @click="$emit('open-submodel', descriptors[0].submodelDescriptors[0], 'https://repository.test/submodels/one')">
        Open one
      </button>
      <button data-testid="open-two" @click="$emit('open-submodel', descriptors[0].submodelDescriptors[1], 'https://repository.test/submodels/two')">
        Open two
      </button>
      <button data-testid="open-two-copy" @click="$emit('open-submodel', descriptors[0].submodelDescriptors[1], 'https://copy.test/submodels/two-copy')" />
    </div>
  `,
  setup () {
    return { descriptors, endpointA: dspEndpointA, endpointB: dspEndpointB, extended: extendedSubmodelDescriptor, withGap: submodelDescriptorWithGap, onlyDsp: onlyDspSubmodelDescriptor }
  },
})

// Exposes what the dialog gets and lets a test confirm with the extended descriptor, or with one more endpoint than it got
const AddDspEndpointDialogStub = defineComponent({
  name: 'AddDspEndpointDialog',
  props: {
    endpointIndex: { type: Number, default: null },
    error: { type: String, default: '' },
    modelValue: Boolean,
    submodelDescriptor: { type: Object, default: null },
  },
  emits: ['save'],
  template: `
    <div data-testid="dsp-dialog" :data-open="modelValue" :data-error="error" :data-index="endpointIndex">
      <button data-testid="dsp-confirm" @click="$emit('save', extended)" />
      <button data-testid="dsp-confirm-appended" @click="$emit('save', appended(submodelDescriptor))" />
    </div>
  `,
  setup () {
    const appended = (submodelDescriptor: any) => ({
      ...submodelDescriptor,
      endpoints: [...submodelDescriptor.endpoints, { interface: 'SUBMODEL-3.0', protocolInformation: { href: `https://dp.test/${submodelDescriptor.endpoints.length}` } }],
    })
    return { appended, extended: extendedSubmodelDescriptor }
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

function dspDeleteDialog (wrapper: VueWrapper) {
  return wrapper.findAllComponents({ name: 'DeleteDescriptorDialog' }).find(dialog => dialog.props('title') === 'Delete DSP Endpoint')!
}

async function createWrapper (): Promise<VueWrapper> {
  const wrapper = mount(CatenaXplorer, {
    global: {
      stubs: {
        AddDspEndpointDialog: AddDspEndpointDialogStub,
        CatenaXPartnerDialog: true,
        CatenaXplorerNavigationDrawer: true,
        DeleteDescriptorDialog: {
          name: 'DeleteDescriptorDialog',
          props: ['descriptor', 'loading', 'modelValue', 'title'],
          emits: ['delete', 'update:model-value'],
          template: '<div :data-title="title"><slot /></div>',
        },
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

  it('opens the href of the clicked row', async () => {
    const wrapper = await createWrapper()

    await wrapper.find('[data-testid="open-two-copy"]').trigger('click')
    await flushPromises()

    expect(mockDeps.fetchSm).toHaveBeenCalledWith('https://copy.test/submodels/two-copy')
    expect(mockDeps.routerPush).toHaveBeenCalledWith({
      name: 'SMEditor',
      query: { path: 'https://copy.test/submodels/two-copy' },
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
    mockDeps.routerPush.mockResolvedValue(undefined)
    mockState.allowEditing = true
    mockState.selectedInfrastructure = {
      id: 'catena-x-direct',
      template: 'catena-x',
      catenaX: { accessMode: 'direct' },
    }
    mockRouteState.route.query = { descriptorId: 'urn:example:aas:1' }
    mockDeps.fetchAasDescriptorListPage.mockResolvedValue({ items: descriptors, hasMore: false })
  })

  it.each([
    { accessMode: 'direct', allowEditing: true, editable: true },
    { accessMode: 'direct', allowEditing: false, editable: false },
    { accessMode: 'edc', allowEditing: true, editable: false },
  ])('lets DSP endpoints be edited in $accessMode mode with ALLOW_EDITING $allowEditing: $editable', async ({ accessMode, allowEditing, editable }) => {
    mockState.allowEditing = allowEditing
    mockState.selectedInfrastructure = { id: `catena-x-${accessMode}`, template: 'catena-x', catenaX: { accessMode, edc: { proxyId: 'test-proxy', partners } } }
    mockDeps.fetchDtrShellDescriptors.mockResolvedValue({ data: { result: descriptors }, edc: {} })
    const wrapper = await createWrapper()

    expect(wrapper.findComponent({ name: 'DescriptorDetails' }).props('editable')).toBe(editable)
  })

  it('saves nothing without ALLOW_EDITING', async () => {
    mockState.allowEditing = false
    const wrapper = await createWrapper()

    await wrapper.find('[data-testid="edit-dsp"]').trigger('click')
    await wrapper.find('[data-testid="dsp-confirm"]').trigger('click')
    await wrapper.find('[data-testid="delete-dsp"]').trigger('click')
    dspDeleteDialog(wrapper).vm.$emit('delete')
    await flushPromises()

    expect(mockDeps.putSubmodelDescriptorOfAas).not.toHaveBeenCalled()
  })

  describe('editing', () => {
    it('opens the dialog for the endpoint and saves the changed Submodel descriptor', async () => {
      mockDeps.putSubmodelDescriptorOfAas.mockResolvedValue(true)
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="edit-dsp"]').trigger('click')
      const dialog = wrapper.find('[data-testid="dsp-dialog"]')
      expect(dialog.attributes('data-open')).toBe('true')
      expect(dialog.attributes('data-index')).toBe('1')

      await wrapper.find('[data-testid="dsp-confirm"]').trigger('click')
      await flushPromises()

      expect(mockDeps.putSubmodelDescriptorOfAas).toHaveBeenCalledWith(descriptors[0]!.id, extendedSubmodelDescriptor)
      expect(mockDeps.fetchAasDescriptorById).toHaveBeenCalledWith(descriptors[0]!.id)
      expect(wrapper.find('[data-testid="dsp-dialog"]').attributes('data-open')).toBe('false')
    })

    it('shows the save error of an edit and keeps the dialog open', async () => {
      mockDeps.putSubmodelDescriptorOfAas.mockResolvedValue(false)
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="edit-dsp"]').trigger('click')
      await wrapper.find('[data-testid="dsp-confirm"]').trigger('click')
      await flushPromises()

      const dialog = wrapper.find('[data-testid="dsp-dialog"]')
      expect(dialog.attributes('data-open')).toBe('true')
      expect(dialog.attributes('data-error')).toBe('Could not save the DSP endpoint to the Digital Twin Registry.')
    })

    it('adds again after an edit', async () => {
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="edit-dsp"]').trigger('click')
      await wrapper.find('[data-testid="add-dsp"]').trigger('click')

      expect(wrapper.find('[data-testid="dsp-dialog"]').attributes('data-index')).toBeUndefined()
    })
  })

  describe('deleting', () => {
    it('deletes the DSP endpoint by its index in endpoints after confirming', async () => {
      mockDeps.putSubmodelDescriptorOfAas.mockResolvedValue(true)
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="delete-dsp"]').trigger('click')
      expect(dspDeleteDialog(wrapper).props('modelValue')).toBe(true)
      expect(mockDeps.putSubmodelDescriptorOfAas).not.toHaveBeenCalled()

      dspDeleteDialog(wrapper).vm.$emit('delete')
      await flushPromises()

      expect(mockDeps.putSubmodelDescriptorOfAas).toHaveBeenCalledWith(descriptors[0]!.id, {
        ...submodelDescriptorWithGap,
        endpoints: [{ interface: 'SUBMODEL-3.0' }],
      })
      expect(dspDeleteDialog(wrapper).props('modelValue')).toBe(false)
    })

    it('lists what the delete dialog would delete', async () => {
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="delete-dsp"]').trigger('click')
      const text = wrapper.find('[data-title="Delete DSP Endpoint"]').text()

      for (const value of ['TechnicalData', dspEndpointA.href, dspEndpointA.assetId, dspEndpointA.dspEndpoint]) {
        expect(text).toContain(value)
      }
    })

    it('sends no Submodel descriptor without endpoints', async () => {
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="delete-only-dsp"]').trigger('click')
      dspDeleteDialog(wrapper).vm.$emit('delete')
      await flushPromises()

      expect(mockDeps.putSubmodelDescriptorOfAas).not.toHaveBeenCalled()
      expect(wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).props('inlineError'))
        .toBe('Could not delete the last endpoint of a Submodel descriptor.')
    })

    it('keeps the delete dialog open on failure', async () => {
      mockDeps.putSubmodelDescriptorOfAas.mockResolvedValue(false)
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="delete-dsp"]').trigger('click')
      dspDeleteDialog(wrapper).vm.$emit('delete')
      await flushPromises()

      expect(dspDeleteDialog(wrapper).props('modelValue')).toBe(true)
      expect(wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).props('inlineError'))
        .toBe('Could not delete the DSP endpoint from the Digital Twin Registry.')
    })
  })

  describe('saving', () => {
    it('closes the dialog when the infrastructure changes', async () => {
      const wrapper = await createWrapper()
      await wrapper.find('[data-testid="add-dsp"]').trigger('click')
      expect(wrapper.find('[data-testid="dsp-dialog"]').attributes('data-open')).toBe('true')

      mockState.selectedInfrastructure = { id: 'catena-x-edc', template: 'catena-x', catenaX: { accessMode: 'edc', edc: { proxyId: 'test-proxy', partners } } }
      await flushPromises()

      expect(wrapper.find('[data-testid="dsp-dialog"]').attributes('data-open')).toBe('false')
    })

    it('saves only the extended Submodel descriptor in the Digital Twin Registry and closes the dialog', async () => {
      mockDeps.putSubmodelDescriptorOfAas.mockResolvedValue(true)
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="add-dsp"]').trigger('click')
      expect(wrapper.find('[data-testid="dsp-dialog"]').attributes('data-open')).toBe('true')
      await wrapper.find('[data-testid="dsp-confirm"]').trigger('click')
      await flushPromises()

      expect(mockDeps.putSubmodelDescriptorOfAas).toHaveBeenCalledWith(descriptors[0]!.id, extendedSubmodelDescriptor)
      expect(mockDeps.putAasDescriptor).not.toHaveBeenCalled()
      expect(wrapper.find('[data-testid="dsp-dialog"]').attributes('data-open')).toBe('false')
    })

    it('writes to the AAS the dialogs were opened for after the selection changed', async () => {
      const copy = { ...descriptors[0]!, id: 'urn:example:aas:copy', submodelDescriptors: [] }
      mockDeps.putSubmodelDescriptorOfAas.mockResolvedValue(true)
      mockDeps.fetchAasDescriptorById.mockResolvedValue(copy)
      const wrapper = await createWrapper()

      await wrapper.find('[data-testid="add-dsp"]').trigger('click')
      await wrapper.find('[data-testid="delete-dsp"]').trigger('click')
      mockRouteState.route.query = { descriptorId: copy.id }
      await flushPromises()
      expect(wrapper.findComponent({ name: 'DescriptorDetails' }).props('descriptor').id).toBe(copy.id)

      await wrapper.find('[data-testid="dsp-confirm"]').trigger('click')
      dspDeleteDialog(wrapper).vm.$emit('delete')
      await flushPromises()

      expect(mockDeps.putSubmodelDescriptorOfAas.mock.calls.map(call => call[0])).toEqual([descriptors[0]!.id, descriptors[0]!.id])
    })

    it('keeps a saved endpoint when the refresh after it fails', async () => {
      mockDeps.putSubmodelDescriptorOfAas.mockResolvedValue(true)
      const wrapper = await createWrapper()
      mockDeps.fetchAasDescriptorById.mockResolvedValue({})

      for (let write = 0; write < 2; write++) {
        await wrapper.find('[data-testid="add-dsp-shown"]').trigger('click')
        await wrapper.find('[data-testid="dsp-confirm-appended"]').trigger('click')
        await flushPromises()
      }

      expect(mockDeps.putSubmodelDescriptorOfAas).toHaveBeenCalledTimes(2)
      expect(mockDeps.putSubmodelDescriptorOfAas.mock.calls[1]![1].endpoints.map((endpoint: any) => endpoint.protocolInformation.href)).toEqual([
        'https://repository.test/submodels/one',
        'https://dp.test/1',
        'https://dp.test/2',
      ])
    })

    it('replaces only the saved descriptor, so the details keep their open panels', async () => {
      const refreshed = {
        ...descriptors[0],
        submodelDescriptors: [extendedSubmodelDescriptor, descriptors[0]!.submodelDescriptors[1]],
      }
      mockDeps.putSubmodelDescriptorOfAas.mockResolvedValue(true)
      mockDeps.fetchAasDescriptorById.mockResolvedValue(refreshed)
      const wrapper = await createWrapper()
      const shownDescriptors: unknown[] = []
      wrapper.vm.$watch(() => wrapper.findComponent({ name: 'DescriptorDetails' }).props('descriptor'), (descriptor: unknown) => {
        shownDescriptors.push(descriptor)
      })

      await wrapper.find('[data-testid="add-dsp"]').trigger('click')
      await wrapper.find('[data-testid="dsp-confirm"]').trigger('click')
      await flushPromises()

      expect(mockDeps.fetchAasDescriptorById).toHaveBeenCalledWith(descriptors[0]!.id)
      expect(mockDeps.fetchAasDescriptorListPage).toHaveBeenCalledTimes(1)
      expect(shownDescriptors).not.toContain(null)
      expect(wrapper.findComponent({ name: 'DescriptorDetails' }).props('descriptor')).toEqual(refreshed)
    })

    it('keeps the dialog open with an error when saving fails', async () => {
      mockDeps.putSubmodelDescriptorOfAas.mockResolvedValue(false)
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

describe('CatenaXplorer infrastructure switch', () => {
  const directInfrastructure = {
    id: 'catena-x-direct',
    template: 'catena-x',
    catenaX: { accessMode: 'direct' },
  }

  function edcInfrastructure (name: string, hasPartner = true) {
    const partners = hasPartner
      ? [{ id: name, name, counterPartyId: `did:web:${name}`, counterPartyAddress: `https://${name}.test/api/v1/dsp` }]
      : []
    return {
      id: `edc-${name}`,
      template: 'catena-x',
      catenaX: { accessMode: 'edc', edc: { proxyId: `proxy-${name}`, partners } },
    }
  }

  async function switchInfrastructure (infrastructure: unknown, aasRegistryURL = ''): Promise<void> {
    mockDeps.fetchAasDescriptorListPage.mockClear()
    mockDeps.fetchDtrShellDescriptors.mockClear()
    mockState.selectedInfrastructure = infrastructure
    mockState.aasRegistryURL = aasRegistryURL
    await flushPromises()
  }

  function shownDescriptors (wrapper: VueWrapper): unknown {
    return wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).props('descriptors')
  }

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear() // Holds the recent partners
    mockRouteState.route.query = {}
    mockState.aasRegistryURL = ''
    mockState.selectedInfrastructure = edcInfrastructure('one')
    mockDeps.fetchAasDescriptorListPage.mockResolvedValue({ items: descriptors, hasMore: false })
    mockDeps.fetchDtrShellDescriptors.mockResolvedValue({ data: { result: descriptors }, edc: {} })
  })

  it('loads the descriptors once when switching from EDC to direct', async () => {
    const wrapper = await createWrapper()
    await switchInfrastructure(directInfrastructure, 'https://registry.test')

    expect(mockDeps.fetchAasDescriptorListPage).toHaveBeenCalledTimes(1)
    expect(shownDescriptors(wrapper)).toEqual(descriptors)
    expect(wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).props('readOnly')).toBe(false)
  })

  it('requests only the partner of the new infrastructure when switching from direct to EDC', async () => {
    const wrapper = await createWrapper()
    await switchInfrastructure(directInfrastructure, 'https://registry.test')
    await switchInfrastructure(edcInfrastructure('two'))

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledTimes(1)
    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledWith('proxy-two', expect.objectContaining({
      counterPartyId: 'did:web:two',
      counterPartyAddress: 'https://two.test/api/v1/dsp',
    }))
    expect(shownDescriptors(wrapper)).toEqual(descriptors)
  })

  it('ignores a pending EDC response after switching to a direct infrastructure without registry URL', async () => {
    let resolveRequest!: (value: unknown) => void
    mockDeps.fetchDtrShellDescriptors.mockImplementationOnce(() => new Promise(resolve => {
      resolveRequest = resolve
    }))
    const wrapper = await createWrapper()
    await switchInfrastructure(directInfrastructure)
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    expect(drawer.props('isLoading')).toBe(false)

    resolveRequest({ data: { result: descriptors }, edc: {} })
    await flushPromises()

    expect(shownDescriptors(wrapper)).toEqual([])
  })

  it('reloads the descriptors when the new direct infrastructure has the same registry URL', async () => {
    await createWrapper()
    await switchInfrastructure(directInfrastructure, 'https://registry.test')
    await switchInfrastructure({ ...directInfrastructure, id: 'catena-x-direct-2' }, 'https://registry.test')

    expect(mockDeps.fetchAasDescriptorListPage).toHaveBeenCalledTimes(1)
  })

  it('reloads the descriptors when the registry URL of the selected infrastructure changes', async () => {
    await createWrapper()
    await switchInfrastructure(directInfrastructure, 'https://registry.test')
    await switchInfrastructure(directInfrastructure, 'https://registry-2.test')

    expect(mockDeps.fetchAasDescriptorListPage).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['EDC', edcInfrastructure('one'), ''],
    ['direct', directInfrastructure, 'https://registry.test'],
  ])('shows no descriptors when switching from %s to a non-Catena-X infrastructure', async (_mode, infrastructure, registryURL) => {
    mockState.selectedInfrastructure = infrastructure
    mockState.aasRegistryURL = registryURL
    const wrapper = await createWrapper()
    expect(shownDescriptors(wrapper)).toEqual(descriptors)

    await switchInfrastructure({ id: 'full', template: 'full' }, 'https://aas-registry.test')

    expect(mockDeps.fetchAasDescriptorListPage).not.toHaveBeenCalled()
    expect(shownDescriptors(wrapper)).toEqual([])
    expect(wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).props('readOnly')).toBe(true)
  })

  it('requests the default partner of the new EDC infrastructure when both know the selected one', async () => {
    const partners = ['provider', 'consumer'].map(id => ({
      id, name: id, counterPartyId: `did:web:${id}`, counterPartyAddress: `https://${id}.test/api/v1/dsp`,
    }))
    const sharedPartnersInfrastructure = (id: string, defaultPartnerId: string) => ({
      id,
      template: 'catena-x',
      catenaX: { accessMode: 'edc', edc: { proxyId: id, defaultPartnerId, partners } },
    })
    mockState.selectedInfrastructure = sharedPartnersInfrastructure('edc-provider', 'consumer')
    await createWrapper()
    await switchInfrastructure(sharedPartnersInfrastructure('edc-consumer', 'provider'))

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledTimes(1)
    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledWith('edc-consumer', expect.objectContaining({
      counterPartyId: 'did:web:provider',
    }))
  })

  it('keeps an unknown partner from the URL when switching from direct to EDC', async () => {
    mockDeps.routerReplace.mockResolvedValue(undefined)
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    mockRouteState.route.query = {
      counterPartyId: 'did:web:unknown',
      counterPartyAddress: 'https://unknown.test/api/v1/dsp',
    }
    const wrapper = await createWrapper()
    mockRouteState.route.query = {} // Cleared by the infrastructure selector before the switch
    await switchInfrastructure(edcInfrastructure('two'))

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledTimes(1)
    expect(shownDescriptors(wrapper)).toEqual(descriptors)
    expect(wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).props('edcCounterPartyId'))
      .toBe('did:web:unknown')
  })

  it('keeps the linked registry when the configuration spells the partner address differently', async () => {
    mockDeps.routerReplace.mockResolvedValue(undefined)
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    mockRouteState.route.query = {
      counterPartyId: 'did:web:two',
      counterPartyAddress: 'https://TWO.test/api/v1/dsp/',
      dtrAssetId: 'second-registry',
    }
    const wrapper = await createWrapper()
    mockRouteState.route.query = {}
    await switchInfrastructure(edcInfrastructure('two'))

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledTimes(1)
    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledWith('proxy-two', expect.objectContaining({
      counterPartyAddress: 'https://two.test/api/v1/dsp',
      dtrAssetId: 'second-registry',
    }))
    expect(shownDescriptors(wrapper)).toEqual(descriptors)
  })

  it('keeps the descriptors when saving a partner entered with a trailing space', async () => {
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('update:edcPartnerId', '')
    drawer.vm.$emit('update:edcCounterPartyId', 'did:web:new')
    drawer.vm.$emit('update:edcCounterPartyAddress', 'https://new.test/api/v1/dsp ')
    drawer.vm.$emit('load-partner')
    await flushPromises()

    // The dialog trims the address, and saving replaces the infrastructure object
    const savedPartner = { id: 'new', name: 'New', counterPartyId: 'did:web:new', counterPartyAddress: 'https://new.test/api/v1/dsp' }
    wrapper.findComponent({ name: 'CatenaXPartnerDialog' }).vm.$emit('save', savedPartner, false)
    const infrastructure = edcInfrastructure('one')
    infrastructure.catenaX.edc.partners.push(savedPartner)
    mockState.selectedInfrastructure = infrastructure
    await flushPromises()

    expect(drawer.props('edcPartnerId')).toBe('new')
    expect(drawer.props('edcCounterPartyAddress')).toBe('https://new.test/api/v1/dsp')
    expect(shownDescriptors(wrapper)).toEqual(descriptors)
  })

  it('reuses the data transfer when the partner address is saved with another spelling', async () => {
    mockDeps.fetchDtrShellDescriptors.mockResolvedValue({
      data: { result: descriptors, paging_metadata: { cursor: 'page-2' } },
      edc: { transferProcessId: 'transfer-1' },
    })
    const wrapper = await createWrapper()
    const infrastructure = edcInfrastructure('one')
    infrastructure.catenaX.edc.partners[0].counterPartyAddress += '/'
    await switchInfrastructure(infrastructure)
    wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).vm.$emit('load-more')
    await flushPromises()

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledTimes(1)
    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledWith('proxy-one', expect.objectContaining({
      cursor: 'page-2',
      transferProcessId: 'transfer-1',
    }))
  })

  it('keeps a partner address entered without an ID when the infrastructure is saved', async () => {
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('update:edcPartnerId', '')
    drawer.vm.$emit('update:edcCounterPartyAddress', 'https://new.test/api/v1/dsp')
    mockState.selectedInfrastructure = { ...edcInfrastructure('one'), name: 'Renamed' }
    await flushPromises()

    expect(drawer.props('edcCounterPartyId')).toBe('')
    expect(drawer.props('edcCounterPartyAddress')).toBe('https://new.test/api/v1/dsp')
  })

  it('forgets a partner deleted in the settings and selects the one added next', async () => {
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    const infrastructure = edcInfrastructure('one', false)
    await switchInfrastructure(infrastructure)

    expect(drawer.props('edcCounterPartyId')).toBe('')
    expect(drawer.props('edcCounterPartyAddress')).toBe('')
    expect(shownDescriptors(wrapper)).toEqual([])

    const { partners } = edcInfrastructure('two').catenaX.edc
    await switchInfrastructure({
      ...infrastructure,
      catenaX: { accessMode: 'edc', edc: { proxyId: 'proxy-one', partners } },
    })

    expect(drawer.props('edcPartnerId')).toBe('two')
    expect(drawer.props('edcCounterPartyId')).toBe('did:web:two')
  })

  it('forgets a partner loaded by hand, saved and then deleted in the settings', async () => {
    const infrastructure = edcInfrastructure('one', false)
    mockState.selectedInfrastructure = infrastructure
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('update:edcPartnerId', '')
    drawer.vm.$emit('update:edcCounterPartyId', 'did:web:new')
    drawer.vm.$emit('update:edcCounterPartyAddress', 'https://new.test/api/v1/dsp')
    drawer.vm.$emit('load-partner')
    await flushPromises()

    // The dialog reuses the ID of the recent partner
    const savedPartner = {
      id: drawer.props('edcPartnerId') as string,
      name: 'New',
      counterPartyId: 'did:web:new',
      counterPartyAddress: 'https://new.test/api/v1/dsp',
    }
    expect(savedPartner.id).not.toBe('')
    wrapper.findComponent({ name: 'CatenaXPartnerDialog' }).vm.$emit('save', savedPartner, false)
    await switchInfrastructure({ ...infrastructure, catenaX: { accessMode: 'edc', edc: { proxyId: 'proxy-one', partners: [savedPartner] } } })
    await switchInfrastructure(infrastructure)

    expect(drawer.props('edcPartnerId')).toBe('')
    expect(drawer.props('edcCounterPartyId')).toBe('')
    expect(shownDescriptors(wrapper)).toEqual([])

    await switchInfrastructure(directInfrastructure, 'https://registry.test')
    await switchInfrastructure(infrastructure)

    expect(mockDeps.fetchDtrShellDescriptors).not.toHaveBeenCalled()
  })

  it('ignores a descriptor saved in the previous infrastructure', async () => {
    let resolveSave!: (saved: boolean) => void
    mockDeps.postAasDescriptor.mockImplementationOnce(() => new Promise(resolve => {
      resolveSave = resolve
    }))
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).vm.$emit('duplicate', descriptors[0])
    await flushPromises()
    await switchInfrastructure(edcInfrastructure('two'))

    resolveSave(true)
    await flushPromises()

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledTimes(1)
    expect(mockDeps.routerPush).not.toHaveBeenCalled()
  })

  it.each(['save', 'delete'])('ignores a finished %s after the infrastructure was changed to EDC access', async action => {
    let resolveRequest!: (success: boolean) => void
    const request = action === 'save' ? mockDeps.postAasDescriptor : mockDeps.deleteAasDescriptor
    request.mockImplementationOnce(() => new Promise(resolve => {
      resolveRequest = resolve
    }))
    mockDeps.routerPush.mockResolvedValue(undefined)
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    if (action === 'save') {
      drawer.vm.$emit('duplicate', descriptors[0])
    } else {
      drawer.vm.$emit('delete', descriptors[0])
      wrapper.findComponent({ name: 'DeleteDescriptorDialog' }).vm.$emit('delete')
    }
    await flushPromises()
    await switchInfrastructure({ ...edcInfrastructure('two'), id: directInfrastructure.id })

    resolveRequest(true)
    await flushPromises()

    expect(request).toHaveBeenCalledTimes(1)
    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledTimes(1)
    expect(mockDeps.routerPush).not.toHaveBeenCalled()
  })

  it('keeps a new search when a duplicate finishes after switching away and back', async () => {
    let resolveSave!: (saved: boolean) => void
    mockDeps.postAasDescriptor.mockImplementationOnce(() => new Promise(resolve => {
      resolveSave = resolve
    }))
    mockDeps.routerPush.mockResolvedValue(undefined)
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('duplicate', descriptors[0])
    await flushPromises()
    await switchInfrastructure({ ...directInfrastructure, id: 'catena-x-direct-2' }, 'https://registry-2.test')
    // ID and registry URL match the ones the duplicate started with
    await switchInfrastructure(directInfrastructure, 'https://registry.test')
    drawer.vm.$emit('update:assetIdName', 'batchId')
    drawer.vm.$emit('update:assetIdValue', '4711')
    drawer.vm.$emit('search')
    await flushPromises()
    mockDeps.fetchAasDescriptorListPage.mockClear()

    resolveSave(true)
    await flushPromises()

    expect(drawer.props('assetIdValue')).toBe('4711')
    expect(mockDeps.fetchAasDescriptorListPage).not.toHaveBeenCalled()
    expect(mockDeps.routerPush).not.toHaveBeenCalled()
  })

  it('neither navigates nor reloads when a duplicate finishes after a logout', async () => {
    let resolveSave!: (saved: boolean) => void
    mockDeps.postAasDescriptor.mockImplementationOnce(() => new Promise(resolve => {
      resolveSave = resolve
    }))
    mockDeps.routerPush.mockResolvedValue(undefined)
    mockState.selectedInfrastructure = { ...directInfrastructure, token: { accessToken: 'token' } }
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).vm.$emit('duplicate', descriptors[0])
    await flushPromises()
    await switchInfrastructure({ ...directInfrastructure, token: undefined }, 'https://registry.test')

    resolveSave(true)
    await flushPromises()

    expect(mockDeps.fetchAasDescriptorListPage).not.toHaveBeenCalled()
    expect(mockDeps.routerPush).not.toHaveBeenCalled()
    expect(shownDescriptors(wrapper)).toEqual([])
  })

  it('reports a failed duplicate as not created when the edit dialog was opened in the meantime', async () => {
    let resolveSave!: (saved: boolean) => void
    mockDeps.postAasDescriptor.mockImplementationOnce(() => new Promise(resolve => {
      resolveSave = resolve
    }))
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('duplicate', descriptors[0])
    drawer.vm.$emit('edit', descriptors[0])
    await flushPromises()

    resolveSave(false)
    await flushPromises()

    expect(drawer.props('inlineError')).toBe('Could not create AAS descriptor in the Digital Twin Registry.')
  })

  it('shows no error for a descriptor that could not be saved in the previous infrastructure', async () => {
    let resolveSave!: (saved: boolean) => void
    mockDeps.postAasDescriptor.mockImplementationOnce(() => new Promise(resolve => {
      resolveSave = resolve
    }))
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('duplicate', descriptors[0])
    await flushPromises()
    // Same registry, so only the ID tells the infrastructures apart
    await switchInfrastructure({ ...directInfrastructure, id: 'catena-x-direct-2' }, 'https://registry.test')

    resolveSave(false)
    await flushPromises()

    expect(mockDeps.postAasDescriptor).toHaveBeenCalledTimes(1)
    expect(drawer.props('inlineError')).toBe('')
  })

  it('selects no saved descriptor after a switch during the reload', async () => {
    mockDeps.postAasDescriptor.mockResolvedValueOnce(true)
    mockDeps.routerPush.mockResolvedValue(undefined)
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    let resolveReload!: (page: unknown) => void
    mockDeps.fetchAasDescriptorListPage.mockImplementationOnce(() => new Promise(resolve => {
      resolveReload = resolve
    }))
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('duplicate', descriptors[0])
    await flushPromises()
    mockDeps.routerPush.mockClear()
    await switchInfrastructure({ ...directInfrastructure, id: 'catena-x-direct-2' }, 'https://registry-2.test')

    resolveReload({ items: descriptors, hasMore: false })
    await flushPromises()

    expect(mockDeps.routerPush).not.toHaveBeenCalled()
    expect(drawer.props('selectedDescriptorId')).toBe('')
  })

  it.each([true, false])('ignores a descriptor deletion of the previous infrastructure (deleted: %s)', async deleted => {
    let resolveDelete!: (deleted: boolean) => void
    mockDeps.deleteAasDescriptor.mockImplementationOnce(() => new Promise(resolve => {
      resolveDelete = resolve
    }))
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('delete', descriptors[0])
    wrapper.findComponent({ name: 'DeleteDescriptorDialog' }).vm.$emit('delete')
    await flushPromises()
    await switchInfrastructure(edcInfrastructure('two'))

    resolveDelete(deleted)
    await flushPromises()

    expect(mockDeps.deleteAasDescriptor).toHaveBeenCalledTimes(1)
    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledTimes(1)
    expect(drawer.props('inlineError')).toBe('')
  })

  it('keeps a dialog open that was opened while a duplicate was being saved', async () => {
    let resolveSave!: (saved: boolean) => void
    mockDeps.postAasDescriptor.mockImplementationOnce(() => new Promise(resolve => {
      resolveSave = resolve
    }))
    mockDeps.routerPush.mockResolvedValue(undefined)
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    const dialog = wrapper.findComponent({ name: 'DescriptorEditDialog' })
    drawer.vm.$emit('duplicate', descriptors[0])
    drawer.vm.$emit('create')
    await flushPromises()

    resolveSave(true)
    await flushPromises()
    expect(dialog.props('modelValue')).toBe(true)

    mockDeps.postAasDescriptor.mockResolvedValueOnce(true)
    dialog.vm.$emit('save', { id: 'urn:example:aas:new' })
    await flushPromises()
    expect(dialog.props('modelValue')).toBe(false)
  })

  it.each(['save', 'delete'])('neither navigates nor reloads when a %s finishes after CatenaXplorer was left', async action => {
    let resolveRequest!: (success: boolean) => void
    const request = action === 'save' ? mockDeps.postAasDescriptor : mockDeps.deleteAasDescriptor
    request.mockImplementationOnce(() => new Promise(resolve => {
      resolveRequest = resolve
    }))
    mockDeps.routerPush.mockResolvedValue(undefined)
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    if (action === 'save') {
      drawer.vm.$emit('duplicate', descriptors[0])
    } else {
      drawer.vm.$emit('delete', descriptors[0])
      wrapper.findComponent({ name: 'DeleteDescriptorDialog' }).vm.$emit('delete')
    }
    await flushPromises()
    mockDeps.fetchAasDescriptorListPage.mockClear()
    wrapper.unmount()

    resolveRequest(true)
    await flushPromises()

    expect(request).toHaveBeenCalledTimes(1)
    expect(mockDeps.routerPush).not.toHaveBeenCalled()
    expect(mockDeps.fetchAasDescriptorListPage).not.toHaveBeenCalled()
  })

  it('clears the search when switching the infrastructure', async () => {
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('update:assetIdName', 'batchId')
    drawer.vm.$emit('update:assetIdValue', '4711')
    await flushPromises()
    await switchInfrastructure({ ...directInfrastructure, id: 'catena-x-direct-2' }, 'https://registry-2.test')

    expect(drawer.props('assetIdName')).toBe('manufacturerPartId')
    expect(drawer.props('assetIdValue')).toBe('')
  })

  it('requests no partner when the new EDC infrastructure has none', async () => {
    const wrapper = await createWrapper()
    await switchInfrastructure(edcInfrastructure('two', false))

    expect(mockDeps.fetchDtrShellDescriptors).not.toHaveBeenCalled()
    expect(shownDescriptors(wrapper)).toEqual([])
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    expect(drawer.props('edcCounterPartyAddress')).toBe('')
    expect(drawer.props('inlineError')).toBe('Enter an EDC counterparty ID and DSP address.')
  })

  it('reloads the descriptors with the current search after a login in direct mode', async () => {
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('update:assetIdValue', '4711')
    drawer.vm.$emit('search')
    await flushPromises()
    mockDeps.fetchAasDescriptorListPage.mockClear()
    mockDeps.fetchAasDescriptorListPage.mockResolvedValue({ items: [], hasMore: false })

    mockState.triggerAASListReload += 1
    await flushPromises()

    expect(mockDeps.fetchAasDescriptorListPage).toHaveBeenCalledTimes(1)
    expect(mockDeps.fetchAasDescriptorListPage).toHaveBeenCalledWith(expect.objectContaining({
      assetIds: [{ name: 'manufacturerPartId', value: '4711' }],
    }))
    expect(shownDescriptors(wrapper)).toEqual([])
  })

  it('reloads the descriptors with the current search after a deletion', async () => {
    mockDeps.deleteAasDescriptor.mockResolvedValueOnce(true)
    mockState.selectedInfrastructure = directInfrastructure
    mockState.aasRegistryURL = 'https://registry.test'
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('update:assetIdValue', '4711')
    drawer.vm.$emit('search')
    await flushPromises()
    mockDeps.fetchAasDescriptorListPage.mockClear()

    drawer.vm.$emit('delete', descriptors[0])
    wrapper.findComponent({ name: 'DeleteDescriptorDialog' }).vm.$emit('delete')
    await flushPromises()

    expect(mockDeps.fetchAasDescriptorListPage).toHaveBeenCalledTimes(1)
    expect(mockDeps.fetchAasDescriptorListPage).toHaveBeenCalledWith(expect.objectContaining({
      assetIds: [{ name: 'manufacturerPartId', value: '4711' }],
    }))
    expect(drawer.props('assetIdValue')).toBe('4711')
  })

  it('clears the descriptors after a login in EDC mode and keeps the registry for the next request', async () => {
    mockDeps.routerReplace.mockResolvedValue(undefined)
    mockRouteState.route.query = {
      counterPartyId: 'did:web:one',
      counterPartyAddress: 'https://one.test/api/v1/dsp',
      dtrAssetId: 'second-registry',
    }
    const wrapper = await createWrapper()
    mockRouteState.route.query = {}
    expect(shownDescriptors(wrapper)).toEqual(descriptors)
    mockDeps.fetchDtrShellDescriptors.mockClear()

    mockState.triggerAASListReload += 1
    await flushPromises()

    expect(mockDeps.fetchDtrShellDescriptors).not.toHaveBeenCalled()
    expect(shownDescriptors(wrapper)).toEqual([])

    wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).vm.$emit('load-partner')
    await flushPromises()

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledWith('proxy-one', expect.objectContaining({
      dtrAssetId: 'second-registry',
    }))
  })

  it('allows loading a Submodel again after a search during its loading', async () => {
    let resolveSubmodel!: (response: unknown) => void
    mockDeps.fetchSubmodel.mockImplementationOnce(() => new Promise(resolve => {
      resolveSubmodel = resolve
    }))
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    const details = wrapper.findComponent({ name: 'DescriptorDetails' })
    const endpoint = {
      href: 'https://one.test/submodel',
      subprotocolBody: 'id=asset-1;dspEndpoint=https://one.test/api/v1/dsp',
      assetId: 'asset-1',
      dspEndpoint: 'https://one.test/api/v1/dsp',
      isComplete: true,
    }
    details.vm.$emit('load-edc-submodel', {
      id: 'urn:example:submodel:1',
      endpoints: [{
        protocolInformation: {
          href: endpoint.href,
          subprotocol: 'DSP',
          subprotocolBody: endpoint.subprotocolBody,
        },
      }],
    }, endpoint)
    await flushPromises()
    expect(details.props('edcSubmodels')['urn:example:submodel:1'].loadingEndpointKey).toBeTruthy()

    drawer.vm.$emit('update:assetIdValue', '4711')
    drawer.vm.$emit('search')
    resolveSubmodel({ data: { id: 'urn:example:submodel:1' }, edc: {} })
    await flushPromises()

    expect(details.props('edcSubmodels')).toEqual({})
  })

  it('requests no descriptor from the URL after a login in EDC mode until the partner is loaded', async () => {
    const wrapper = await createWrapper()
    mockState.triggerAASListReload += 1
    await flushPromises()

    mockRouteState.route.query = { descriptorId: 'urn:example:aas:unlisted' } // E.g. the back button of the browser
    await flushPromises()
    expect(mockDeps.fetchDtrShellDescriptorById).not.toHaveBeenCalled()

    wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' }).vm.$emit('load-partner')
    await flushPromises()
    expect(mockDeps.fetchDtrShellDescriptorById).toHaveBeenCalledTimes(1)
  })

  it('clears the search when loading the partner again after a login in EDC mode', async () => {
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    drawer.vm.$emit('update:assetIdName', 'batchId')
    drawer.vm.$emit('update:assetIdValue', '4711')
    mockState.triggerAASListReload += 1
    await flushPromises()
    mockDeps.fetchDtrShellDescriptors.mockClear()

    drawer.vm.$emit('load-partner')
    await flushPromises()

    expect(mockDeps.fetchDtrShellDescriptors).toHaveBeenCalledWith('proxy-one', expect.objectContaining({
      assetIds: undefined,
    }))
    expect(drawer.props('assetIdName')).toBe('manufacturerPartId')
    expect(drawer.props('assetIdValue')).toBe('')
  })

  // A logout sends no reload signal and may leave the page open
  it.each([
    ['direct', directInfrastructure, 'https://registry.test'],
    ['EDC', edcInfrastructure('one'), ''],
  ])('clears the descriptors without a new request or navigation after a logout in %s mode', async (_mode, infrastructure, registryURL) => {
    mockState.selectedInfrastructure = { ...infrastructure, token: { accessToken: 'token' } }
    mockState.aasRegistryURL = registryURL
    const wrapper = await createWrapper()
    const drawer = wrapper.findComponent({ name: 'CatenaXplorerNavigationDrawer' })
    mockDeps.routerPush.mockResolvedValue(undefined)
    drawer.vm.$emit('select', descriptors[0])
    await flushPromises()
    expect(drawer.props('selectedDescriptorId')).toBe(descriptors[0].id)
    mockDeps.routerPush.mockClear()

    await switchInfrastructure({ ...infrastructure, token: undefined }, registryURL)

    expect(shownDescriptors(wrapper)).toEqual([])
    expect(drawer.props('selectedDescriptorId')).toBe('')
    expect(mockDeps.fetchAasDescriptorListPage).not.toHaveBeenCalled()
    expect(mockDeps.fetchDtrShellDescriptors).not.toHaveBeenCalled()
    expect(mockDeps.routerPush).not.toHaveBeenCalled()
  })
})
