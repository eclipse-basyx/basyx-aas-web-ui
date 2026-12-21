// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CreateAssetDialog from '@/pages/modules/EclipseDataspaceConnector/components/Assets/Dialogs/CreateAssetDialog.vue'
import { formStub } from '../../../helpers/vuetifyStubs'

const mocks = vi.hoisted(() => ({
  createAsset: vi.fn(),
  dispatchSnackbar: vi.fn(),
  infrastructures: [] as unknown[],
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({ createAsset: mocks.createAsset }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({ getSnackbar: { status: false }, dispatchSnackbar: mocks.dispatchSnackbar }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({ getInfrastructures: mocks.infrastructures }),
}))

const slotStub = { template: '<div><slot /></div>' }

function mountDialog (fromTemplate = false) {
  return mount(CreateAssetDialog, {
    props: { modelValue: true, proxyId: 'proxy-a', fromTemplate },
    global: {
      stubs: {
        'v-dialog': slotStub,
        'v-sheet': slotStub,
        'v-card-title': slotStub,
        'v-card-text': slotStub,
        'v-card-actions': slotStub,
        'v-layout': slotStub,
        'v-main': slotStub,
        'v-form': formStub,
        'v-divider': true,
        'v-spacer': true,
        'v-text-field': {
          props: ['modelValue', 'label'],
          emits: ['update:modelValue'],
          template: '<div><input :data-label="label" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)"><slot name="append" /></div>',
        },
        'v-tooltip': { template: '<div><slot name="activator" :props="{}" /></div>' },
        'v-select': {
          props: ['modelValue', 'items', 'itemProps'],
          emits: ['update:modelValue'],
          template: `<select class="infrastructure" :value="modelValue" @change="$emit('update:modelValue', $event.target.value)">
            <option v-for="item in items" :key="item.id" :disabled="itemProps(item).disabled" :value="item.id">{{ item.name }}|{{ itemProps(item).subtitle }}</option>
          </select>`,
        },
        'v-btn': { props: ['text', 'disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')">{{ text }}</button>' },
        'JSONPreview': { props: ['jsonContent'], template: '<pre class="preview">{{ jsonContent }}</pre>' },
        'EdcAssetSettingsDrawer': true,
        'EdcAssetOAuth2Fields': true,
        'EdcAssetSettingsButton': true,
        'EdcTemplateSelect': {
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option value="" /><option value="default" /><option value="digitalTwinRegistry" /><option value="submodelService" /><option value="pushAsset" /></select>',
        },
      },
    },
  })
}

describe('CreateAssetDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.infrastructures = []
    mocks.createAsset.mockResolvedValue({ success: true, data: { '@id': 'dtr"test', 'createdAt': 1 } })
  })

  it('creates an asset with a quote in its ID, as the value was entered', async () => {
    const wrapper = mountDialog()
    await wrapper.find('input[data-label="Asset ID *"]').setValue('dtr"test')
    await wrapper.find('input[data-label="Asset Endpoint *"]').setValue('https://backend.test/api')

    const preview = JSON.parse(wrapper.find('pre.preview').text())
    await wrapper.findAll('button').find(button => button.text() === 'Create')!.trigger('click')
    await flushPromises()

    const asset = mocks.createAsset.mock.calls[0]![1]
    expect(mocks.createAsset).toHaveBeenCalledWith('proxy-a', expect.any(Object))
    expect(asset).toMatchObject({
      '@id': 'dtr"test',
      'properties': { id: 'dtr"test' },
      'dataAddress': { type: 'HttpData', baseUrl: 'https://backend.test/api' },
    })
    // Unfilled optional placeholders are left out, the preview shows the created asset
    expect(asset.properties).not.toHaveProperty('displayName')
    expect(asset.dataAddress).not.toHaveProperty('oauth2:clientId')
    expect(preview).toEqual(asset)
    expect(wrapper.emitted('assets-created')).toEqual([['dtr"test']])
  })

  it('does not count a mandatory field with only spaces as filled', async () => {
    const wrapper = mountDialog()
    await wrapper.find('input[data-label="Asset ID *"]').setValue(' '.repeat(3))
    await wrapper.find('input[data-label="Asset Endpoint *"]').setValue('https://backend.test/api')

    expect(createButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('shows the fields of a template only after it is chosen', async () => {
    const wrapper = mountDialog(true)
    expect(wrapper.find('input').exists()).toBe(false)
    expect(createButton(wrapper).attributes('disabled')).toBeDefined()

    await wrapper.find('select').setValue('digitalTwinRegistry')
    expect(wrapper.find('input[data-label="Digital Twin Registry Asset ID *"]').exists()).toBe(true)
  })

  it.each([
    ['digitalTwinRegistry', 'Digital Twin Registry', 'https://dtr.test/api', 'http://shell-descriptors'],
    ['submodelService', 'Submodel Service', 'https://submodels.test/api', 'https://submodels'],
  ])('fills the endpoint of the %s template from a Catena-X infrastructure with direct access', async (template, label, url, hostUrl) => {
    const components = (dtr: string, submodelService = dtr) => ({ AASDiscovery: { url: dtr }, AASRegistry: { url: dtr }, SubmodelRepo: { url: submodelService } })
    mocks.infrastructures = [
      { id: 'full', name: 'Full', template: 'full', components: components('https://full.test') },
      { id: 'edc', name: 'EDC', template: 'catena-x', catenaX: { accessMode: 'edc' }, components: components('') },
      { id: 'direct', name: 'Direct', template: 'catena-x', catenaX: { accessMode: 'direct' }, components: components('https://dtr.test/api', 'https://submodels.test/api') },
      { id: 'path', name: 'Path', template: 'catena-x', catenaX: { accessMode: 'direct' }, components: components('https://path.test/shell-descriptors//', 'https://path.test/submodels') },
      { id: 'no-url', name: 'No URL', template: 'catena-x', catenaX: { accessMode: 'direct' }, components: components('') },
      { id: 'host', name: 'Host', template: 'catena-x', catenaX: { accessMode: 'direct' }, components: components('http://shell-descriptors', 'https://submodels/') },
    ]
    const wrapper = mountDialog(true)
    await wrapper.find('select').setValue(template)
    await wrapper.find(`input[data-label="${label} Asset ID *"]`).setValue('asset')

    const items = wrapper.findAll('select.infrastructure option')
    const selectButton = wrapper.findAll('button').find(button => button.text() === 'Select')!
    // Consumers append the endpoint path themselves, so it is removed from the URL, but not from its host
    expect(items.map(item => item.text())).toEqual([`Direct|${url}`, 'Path|https://path.test', `No URL|No ${label} URL configured`, `Host|${hostUrl}`])
    expect(items[2]!.attributes('disabled')).toBeDefined()

    expect(selectButton.attributes('disabled')).toBeDefined()

    await wrapper.find('select.infrastructure').setValue('direct')
    await selectButton.trigger('click')
    expect(wrapper.find<HTMLInputElement>(`input[data-label="${label} Endpoint *"]`).element.value).toBe(url)
    expect(wrapper.find<HTMLInputElement>(`input[data-label="${label} Asset ID *"]`).element.value).toBe('asset')
  })

  it('uses the AAS Registry URL for the digitalTwinRegistry template if AAS Discovery has its own', async () => {
    const infrastructure = (id: string, registryUrl: string) => ({
      id,
      name: id,
      template: 'catena-x',
      catenaX: { accessMode: 'direct' },
      components: { AASDiscovery: { url: 'https://discovery.test' }, AASRegistry: { url: registryUrl }, SubmodelRepo: { url: '' } },
    })
    mocks.infrastructures = [infrastructure('separate', 'https://registry.test'), infrastructure('discovery-only', '')]
    const wrapper = mountDialog(true)
    await wrapper.find('select').setValue('digitalTwinRegistry')
    await wrapper.find('input[data-label="Digital Twin Registry Asset ID *"]').setValue('dtr')

    const items = wrapper.findAll('select.infrastructure option')
    expect(items.map(item => item.text())).toEqual(['separate|https://registry.test', 'discovery-only|No Digital Twin Registry URL configured'])
    expect(items[1]!.attributes('disabled')).toBeDefined()

    await wrapper.find('select.infrastructure').setValue('separate')
    await wrapper.findAll('button').find(button => button.text() === 'Select')!.trigger('click')
    expect(JSON.parse(wrapper.find('pre.preview').text()).dataAddress.baseUrl).toBe('https://registry.test')

    await createButton(wrapper).trigger('click')
    await flushPromises()
    expect(mocks.createAsset.mock.calls[0]![1].dataAddress.baseUrl).toBe('https://registry.test')
  })

  it('offers no infrastructures for the endpoint of other templates', async () => {
    const url = 'https://dtr.test/api'
    mocks.infrastructures = [
      { id: 'dtr', name: 'DTR', template: 'catena-x', catenaX: { accessMode: 'direct' }, components: { AASDiscovery: { url }, AASRegistry: { url } } },
    ]
    const wrapper = mountDialog(true)
    await wrapper.find('select').setValue('pushAsset')

    expect(wrapper.find('input[data-label="Push Endpoint *"]').exists()).toBe(true)
    expect(wrapper.find('select.infrastructure').exists()).toBe(false)
  })

  it('creates a push asset that POSTs the body of a push to its endpoint, without method, path or query of the consumer', async () => {
    const wrapper = mountDialog(true)
    await wrapper.find('select').setValue('pushAsset')
    await wrapper.find('input[data-label="Push Asset ID *"]').setValue('push-asset')
    await wrapper.find('input[data-label="Push Endpoint *"]').setValue('https://receiver.test/api')

    await createButton(wrapper).trigger('click')
    await flushPromises()

    expect(mocks.createAsset.mock.calls[0]![1]).toMatchObject({
      '@id': 'push-asset',
      'properties': { id: 'push-asset', displayName: 'Push Endpoint' },
      'dataAddress': {
        type: 'HttpData',
        baseUrl: 'https://receiver.test/api',
        method: 'POST',
        proxyBody: 'true',
        proxyMethod: 'false',
        proxyPath: 'false',
        proxyQueryParams: 'false',
      },
    })
  })
})

function createButton (wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.findAll('button').find(button => button.text() === 'Create')!
}
