// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { formatEdcErrorDetails } from '@/composables/Client/CatenaXEdcClient'
import { buildDspEndpoint } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'
import AddDspEndpointDialog from '@/pages/modules/CatenaXplorer/components/AddDspEndpointDialog.vue'
import { CX_TAXO_NAMESPACE } from '@/utils/Edc/EdcNamespaces'

const mocks = vi.hoisted(() => ({
  queryAssets: vi.fn(),
  infrastructures: [] as unknown[],
}))

vi.mock('@/composables/Client/CatenaXEdcClient', async importOriginal => ({
  ...await importOriginal<Record<string, unknown>>(),
  useCatenaXEdcClient: () => ({ queryAssets: mocks.queryAssets }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({ getInfrastructures: mocks.infrastructures }),
}))

vi.mock('vuetify', () => ({
  useDisplay: () => ({ smAndDown: ref(false) }),
}))

const slotStub = { template: '<div><slot /></div>' }

const JSONPreviewStub = defineComponent({
  props: ['jsonContent', 'title', 'downloadFileName', 'height'],
  template: '<pre class="preview">{{ jsonContent }}</pre>',
})

const stubs = {
  'v-dialog': slotStub,
  'v-sheet': slotStub,
  'v-card-title': slotStub,
  'v-card-text': slotStub,
  'v-card-actions': slotStub,
  'v-divider': true,
  'v-spacer': true,
  'v-alert': { props: ['text'], template: '<div role="alert">{{ text }}</div>' },
  'v-text-field': {
    props: ['modelValue', 'label', 'errorMessages'],
    emits: ['update:modelValue'],
    template: `<label>{{ label }}<input :aria-label="label" :value="modelValue" @input="$emit('update:modelValue', $event.target.value)">
      <span class="field-error">{{ [errorMessages ?? []].flat().join(' ') }}</span></label>`,
  },
  'v-select': {
    props: ['modelValue', 'items', 'itemProps', 'label', 'errorMessages'],
    emits: ['update:modelValue'],
    methods: { itemValue: (item: any) => typeof item === 'string' ? item : item.id },
    template: `<label>{{ label }}<select :aria-label="label" :value="modelValue" @change="$emit('update:modelValue', $event.target.value)">
      <option v-for="item in items" :key="itemValue(item)" :disabled="itemProps?.(item).disabled" :value="itemValue(item)">{{ itemValue(item) }}</option>
      </select><span class="field-error">{{ [errorMessages ?? []].flat().join(' ') }}</span></label>`,
  },
  'v-btn': { props: ['text', 'disabled', 'loading'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')">{{ text }}</button>' },
  'JSONPreview': JSONPreviewStub,
}

const submodelDescriptor = {
  id: 'urn:sm:1',
  idShort: 'TechnicalData',
  endpoints: [{ interface: 'SUBMODEL-3.2', protocolInformation: { href: 'https://repo.test/submodels/x' } }],
}

function edcInfrastructure (id: string, edc: Record<string, unknown>) {
  return { id, name: `EDC ${id}`, template: 'catena-x', catenaX: { accessMode: 'edc', edc }, components: {} }
}

function asset (id: string, baseUrl: string) {
  return { '@id': id, 'dataAddress': { baseUrl } }
}

function mountDialog (props: Record<string, unknown> = {}) {
  return mount(AddDspEndpointDialog, {
    props: { modelValue: true, submodelDescriptor, submodelRepoUrl: 'https://repo.test/submodels', ...props },
    global: { stubs },
  })
}

async function selectInfrastructure (wrapper: ReturnType<typeof mountDialog>, id: string) {
  await wrapper.get('select[aria-label="EDC Infrastructure"]').setValue(id)
  await flushPromises()
}

function preview (wrapper: ReturnType<typeof mountDialog>): any {
  const component = wrapper.findComponent(JSONPreviewStub)
  return component.exists() ? component.props('jsonContent') : undefined
}

function addButton (wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.findAll('button').find(button => button.text() === 'Add')!
}

describe('AddDspEndpointDialog.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.infrastructures = [
      edcInfrastructure('a', { proxyId: 'pa', dspEndpoint: 'https://edc-a.test/api/v1/dsp', dataplaneUrl: 'https://dp-a.test/api/public' }),
      edcInfrastructure('b', {}),
      edcInfrastructure('c', { proxyId: 'pc' }),
      { id: 'direct', name: 'Direct', template: 'catena-x', catenaX: { accessMode: 'direct' }, components: {} },
    ]
    mocks.queryAssets.mockResolvedValue({ success: true, data: [asset('asset-1', 'https://repo.test')] })
  })

  it('lists only Catena-X EDC infrastructures', () => {
    const wrapper = mountDialog()
    const options = wrapper.findAll('select[aria-label="EDC Infrastructure"] option')

    expect(options.map(option => option.attributes('value'))).toEqual(['a', 'b', 'c'])
    expect(options[1].attributes('disabled')).toBeDefined()
    expect(options[0].attributes('disabled')).toBeUndefined()
  })

  it('prefills dspEndpoint and dataplaneUrl and queries submodel service assets', async () => {
    const wrapper = mountDialog()
    await selectInfrastructure(wrapper, 'a')

    expect((wrapper.get('input[aria-label="DSP Endpoint"]').element as HTMLInputElement).value).toBe('https://edc-a.test/api/v1/dsp')
    expect((wrapper.get('input[aria-label="Data Plane URL"]').element as HTMLInputElement).value).toBe('https://dp-a.test/api/public')
    expect(mocks.queryAssets).toHaveBeenCalledWith('pa', expect.objectContaining({
      querySpec: expect.objectContaining({
        filterExpression: [expect.objectContaining({ operandRight: `${CX_TAXO_NAMESPACE}SubmodelBundle` })],
      }),
    }))
  })

  it('preselects the asset matching the submodel repository', async () => {
    mocks.queryAssets.mockResolvedValue({
      success: true,
      data: [asset('asset-other', 'https://other.test'), asset('asset-match', 'https://repo.test/')],
    })
    const wrapper = mountDialog()
    await selectInfrastructure(wrapper, 'a')

    expect(preview(wrapper).endpoints.at(-1).protocolInformation.subprotocolBody).toContain('id=asset-match;')
  })

  it('previews the descriptor read-only', async () => {
    const wrapper = mountDialog()
    await selectInfrastructure(wrapper, 'a')

    expect(preview(wrapper).endpoints).toEqual([
      ...submodelDescriptor.endpoints,
      buildDspEndpoint({
        dataplaneUrl: 'https://dp-a.test/api/public',
        submodelId: 'urn:sm:1',
        assetId: 'asset-1',
        dspEndpoint: 'https://edc-a.test/api/v1/dsp',
        interfaceName: 'SUBMODEL-3.2',
      }),
    ])
    expect(wrapper.find('textarea').exists()).toBe(false)
  })

  it('updates the preview when a field is edited', async () => {
    const wrapper = mountDialog()
    await selectInfrastructure(wrapper, 'a')
    await wrapper.get('input[aria-label="Data Plane URL"]').setValue('https://dp-b.test/public')

    expect(preview(wrapper).endpoints.at(-1).protocolInformation.href).toMatch(/^https:\/\/dp-b\.test\/public\/submodels\//)

    await selectInfrastructure(wrapper, 'c')
    await selectInfrastructure(wrapper, 'a')
    expect((wrapper.get('input[aria-label="Data Plane URL"]').element as HTMLInputElement).value).toBe('https://dp-a.test/api/public')
  })

  it('disables Add for invalid URL, missing asset or existing endpoint', async () => {
    const wrapper = mountDialog()
    await selectInfrastructure(wrapper, 'a')
    expect(addButton(wrapper).attributes('disabled')).toBeUndefined()

    await wrapper.get('input[aria-label="DSP Endpoint"]').setValue('foo')
    expect(addButton(wrapper).attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Enter an HTTP or HTTPS URL.')
    expect(preview(wrapper)).toBeUndefined()

    mocks.queryAssets.mockResolvedValue({ success: true, data: [] })
    await selectInfrastructure(wrapper, 'c')
    expect(addButton(wrapper).attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('No submodel service asset found in this EDC.')

    const existing = buildDspEndpoint({
      dataplaneUrl: 'https://dp-a.test/api/public',
      submodelId: 'urn:sm:1',
      assetId: 'asset-1',
      dspEndpoint: 'https://edc-a.test/api/v1/dsp',
    })
    mocks.queryAssets.mockResolvedValue({ success: true, data: [asset('asset-1', 'https://repo.test')] })
    const withExisting = mountDialog({ submodelDescriptor: { ...submodelDescriptor, endpoints: [existing] } })
    await selectInfrastructure(withExisting, 'a')
    expect(addButton(withExisting).attributes('disabled')).toBeDefined()
    expect(withExisting.text()).toContain('This DSP endpoint already exists.')
  })

  it('ignores a late asset response of a previous infrastructure', async () => {
    let resolveFirst: (value: unknown) => void = () => {}
    mocks.queryAssets
      .mockReturnValueOnce(new Promise(resolve => {
        resolveFirst = resolve
      }))
      .mockResolvedValueOnce({ success: true, data: [asset('asset-c', 'https://repo.test')] })
    const wrapper = mountDialog()

    await wrapper.get('select[aria-label="EDC Infrastructure"]').setValue('a')
    await selectInfrastructure(wrapper, 'c')
    await wrapper.get('input[aria-label="DSP Endpoint"]').setValue('https://edc-c.test/dsp')
    await wrapper.get('input[aria-label="Data Plane URL"]').setValue('https://dp-c.test/public')
    resolveFirst({ success: true, data: [asset('asset-a', 'https://repo.test')] })
    await flushPromises()

    expect(preview(wrapper).endpoints.at(-1).protocolInformation.subprotocolBody).toContain('id=asset-c;')
  })

  it('emits add with the extended descriptor', async () => {
    const wrapper = mountDialog()
    await selectInfrastructure(wrapper, 'a')
    await addButton(wrapper).trigger('click')

    expect((wrapper.emitted('add')![0][0] as any).endpoints.at(-1)).toEqual(buildDspEndpoint({
      dataplaneUrl: 'https://dp-a.test/api/public',
      submodelId: 'urn:sm:1',
      assetId: 'asset-1',
      dspEndpoint: 'https://edc-a.test/api/v1/dsp',
      interfaceName: 'SUBMODEL-3.2',
    }))
  })

  it('shows the save error and keeps the dialog open', () => {
    const wrapper = mountDialog({ error: 'Could not add the DSP endpoint to the Digital Twin Registry.' })

    expect(wrapper.text()).toContain('Could not add the DSP endpoint to the Digital Twin Registry.')
    expect(wrapper.emitted('update:model-value')).toBeUndefined()
  })

  it('shows the EDC error of the asset query', async () => {
    mocks.queryAssets.mockResolvedValue({ success: false, status: 500, details: formatEdcErrorDetails([{ message: 'Asset query failed' }]) })
    const wrapper = mountDialog()
    await selectInfrastructure(wrapper, 'a')

    expect(wrapper.text()).toContain('Asset query failed')
    expect(addButton(wrapper).attributes('disabled')).toBeDefined()
  })
})
