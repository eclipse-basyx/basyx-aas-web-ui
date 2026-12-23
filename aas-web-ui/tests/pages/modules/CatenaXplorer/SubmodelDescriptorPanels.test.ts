// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { computed, defineComponent } from 'vue'
import { getEndpointKey } from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'
import SubmodelDescriptorPanels from '@/pages/modules/CatenaXplorer/components/SubmodelDescriptorPanels.vue'

const submodelDescriptor = {
  id: 'urn:example:submodel:1',
  idShort: 'TechnicalData',
  semanticId: { keys: [{ value: 'urn:samm:example:1.0.0#TechnicalData' }] },
  endpoints: [{
    interface: 'SUBMODEL-3.0',
    protocolInformation: {
      href: 'https://data-plane.test/api/public/submodel-asset/submodel',
      endpointProtocol: 'HTTP',
      subprotocol: 'DSP',
      subprotocolBody: 'id=asset-1;dspEndpoint=https://dsp.test/api/v1/dsp',
    },
  }],
}

const directEndpoint = {
  interface: 'SUBMODEL-3.0',
  protocolInformation: { href: 'https://direct.test/submodel', endpointProtocol: 'HTTP' },
}

const dspBody = 'id=asset-1;dspEndpoint=https://dsp.test/api/v1/dsp'
const dspEndpoint = submodelDescriptor.endpoints[0]!
const mixedDescriptor = { ...submodelDescriptor, endpoints: [directEndpoint, dspEndpoint] }

const PassthroughStub = defineComponent({
  template: '<div><slot /><slot name="prepend" /><slot name="append" /></div>',
})

const VBtnStub = defineComponent({
  name: 'VBtn',
  inheritAttrs: false,
  props: {
    disabled: Boolean,
    loading: Boolean,
  },
  emits: ['click'],
  template: `
    <button v-bind="$attrs" :disabled="disabled || loading" type="button" @click="$emit('click', $event)">
      <slot />
    </button>
  `,
})

const VBtnToggleStub = defineComponent({
  emits: ['update:modelValue'],
  template: `
    <div>
      <button data-testid="show-table" type="button" @click="$emit('update:modelValue', 'table')">Table</button>
      <button data-testid="show-json" type="button" @click="$emit('update:modelValue', 'json')">JSON</button>
      <slot />
    </div>
  `,
})

const GenericDataTableViewStub = defineComponent({
  name: 'GenericDataTableView',
  props: {
    submodelElementData: {
      type: Array,
      default: () => [],
    },
  },
  template: '<tr data-testid="generic-table"><td>{{ submodelElementData.length }}</td></tr>',
})

const SubmodelValueOnlyViewStub = defineComponent({
  name: 'SubmodelValueOnlyView',
  props: {
    value: {
      type: Object,
      default: () => ({}),
    },
  },
  setup (props) {
    const keys = computed(() => Object.keys(props.value).join(','))
    return { keys }
  },
  template: '<div data-testid="value-only-view">{{ keys }}</div>',
})

const JSONPreviewStub = defineComponent({
  props: {
    jsonContent: {
      type: Object,
      default: () => ({}),
    },
    title: {
      type: String,
      default: '',
    },
  },
  template: '<div data-testid="json-preview">{{ title }} {{ jsonContent.id }}</div>',
})

function createWrapper (props?: Record<string, unknown>) {
  return mount(SubmodelDescriptorPanels, {
    props: {
      descriptors: [submodelDescriptor],
      ...props,
    },
    global: {
      stubs: {
        GenericDataTableView: GenericDataTableViewStub,
        JSONPreview: JSONPreviewStub,
        ReferenceChips: true,
        SubmodelValueOnlyView: SubmodelValueOnlyViewStub,
        VAlert: { props: ['text'], template: '<div data-testid="alert"><slot />{{ text }}</div>' },
        VBtn: VBtnStub,
        VBtnToggle: VBtnToggleStub,
        VChip: { template: '<span><slot /></span>' },
        VCol: PassthroughStub,
        VExpansionPanel: PassthroughStub,
        VExpansionPanels: PassthroughStub,
        VExpansionPanelText: PassthroughStub,
        VExpansionPanelTitle: PassthroughStub,
        VIcon: true,
        VRow: PassthroughStub,
        VSheet: PassthroughStub,
        VTable: { template: '<table><slot /></table>' },
        VTooltip: { props: ['text', 'disabled'], template: '<div><slot name="activator" :props="{}" /><span v-if="!disabled">{{ text }}</span></div>' },
      },
    },
  })
}

describe('SubmodelDescriptorPanels.vue', () => {
  it('marks DSP endpoints', () => {
    const wrapper = createWrapper({ edcAccessEnabled: true, descriptors: [mixedDescriptor] })
    const dspRows = wrapper.findAll('tr').filter(row => row.text().includes('DSP'))

    expect(dspRows).toHaveLength(1)
    expect(dspRows[0]!.text()).toContain('asset-1')
    expect(dspRows[0]!.text()).toContain('https://dsp.test/api/v1/dsp')
  })

  it('shows Load Submodel only in DSP rows in EDC mode', () => {
    const wrapper = createWrapper({ edcAccessEnabled: true, descriptors: [mixedDescriptor] })
    const buttons = wrapper.findAll('[data-testid="load-submodel"]')

    expect(buttons).toHaveLength(1)
    expect(buttons[0]!.element.closest('tr')?.textContent).toContain('asset-1')

    const direct = createWrapper({ edcAccessEnabled: false, descriptors: [mixedDescriptor] })
    expect(direct.find('[data-testid="load-submodel"]').exists()).toBe(false)
  })

  it('disables Load Submodel for an incomplete DSP endpoint', () => {
    const incomplete = {
      ...submodelDescriptor,
      endpoints: [{
        ...dspEndpoint,
        protocolInformation: { ...dspEndpoint.protocolInformation, subprotocolBody: 'id=asset-1' },
      }],
    }
    const wrapper = createWrapper({ edcAccessEnabled: true, descriptors: [incomplete] })

    expect(wrapper.find<HTMLButtonElement>('[data-testid="load-submodel"]').element.disabled).toBe(true)
  })

  it('emits the clicked endpoint', async () => {
    const wrapper = createWrapper({ edcAccessEnabled: true, descriptors: [mixedDescriptor] })

    await wrapper.find('[data-testid="load-submodel"]').trigger('click')

    const [descriptor, endpoint] = wrapper.emitted('load-edc-submodel')![0]
    expect(descriptor).toEqual(mixedDescriptor)
    expect(endpoint).toMatchObject({ href: dspEndpoint.protocolInformation.href, subprotocolBody: dspBody })
  })

  it('names the endpoint of the loaded submodel', () => {
    const wrapper = createWrapper({
      edcAccessEnabled: true,
      edcSubmodels: {
        'urn:example:submodel:1': {
          data: { id: 'x', submodelElements: [] },
          endpointHref: 'https://dp.test/api/public/submodel',
        },
      },
    })

    expect(wrapper.text()).toContain('https://dp.test/api/public/submodel')
  })

  it('shows loading on the loading row only and disables the other rows', () => {
    const other = {
      ...dspEndpoint,
      protocolInformation: { ...dspEndpoint.protocolInformation, href: 'https://other.test/submodel' },
    }
    const wrapper = createWrapper({
      edcAccessEnabled: true,
      descriptors: [{ ...submodelDescriptor, endpoints: [dspEndpoint, other] }],
      edcSubmodels: {
        'urn:example:submodel:1': { loadingEndpointKey: getEndpointKey('https://other.test/submodel', dspBody) },
      },
    })
    const buttons = wrapper.findAllComponents({ name: 'VBtn' }).filter(button => button.attributes('data-testid') === 'load-submodel')

    expect(buttons.map(button => button.props('loading'))).toEqual([false, true])
    expect(buttons[0]!.props('disabled')).toBe(true)
  })

  it('tells DSP endpoints with the same href apart by their body', () => {
    const second = {
      ...dspEndpoint,
      protocolInformation: { ...dspEndpoint.protocolInformation, subprotocolBody: 'id=asset-2;dspEndpoint=https://dsp.test/api/v1/dsp' },
    }
    const wrapper = createWrapper({
      edcAccessEnabled: true,
      descriptors: [{ ...submodelDescriptor, endpoints: [dspEndpoint, second] }],
      edcSubmodels: {
        'urn:example:submodel:1': {
          loadingEndpointKey: getEndpointKey(second.protocolInformation.href, second.protocolInformation.subprotocolBody),
        },
      },
    })
    const buttons = wrapper.findAllComponents({ name: 'VBtn' }).filter(button => button.attributes('data-testid') === 'load-submodel')

    expect(buttons.map(button => button.props('loading'))).toEqual([false, true])
  })

  it('keeps naming the previous endpoint while another one loads', () => {
    const wrapper = createWrapper({
      edcAccessEnabled: true,
      edcSubmodels: {
        'urn:example:submodel:1': {
          data: { id: 'x', submodelElements: [] },
          endpointHref: 'https://old.test/submodel',
          loadingEndpointKey: getEndpointKey('https://new.test/submodel', dspBody),
        },
      },
    })

    expect(wrapper.text()).toContain('loaded via https://old.test/submodel')
    expect(wrapper.text()).not.toContain('https://new.test/submodel')
  })

  it('warns only without DSP endpoint', () => {
    const warning = 'This submodel descriptor has no complete DSP endpoint information.'

    expect(createWrapper({ edcAccessEnabled: true, descriptors: [{ ...submodelDescriptor, endpoints: [directEndpoint] }] }).text()).toContain(warning)
    expect(createWrapper({ edcAccessEnabled: true }).text()).not.toContain(warning)
  })

  it('shows Open Submodel in each openable non-DSP row in direct mode', async () => {
    const secondDirect = { interface: 'SUBMODEL-REPOSITORY-3.0', protocolInformation: { href: 'https://second.test/submodels' } }
    const descriptor = { ...submodelDescriptor, endpoints: [directEndpoint, dspEndpoint, secondDirect] }
    const wrapper = createWrapper({ descriptors: [descriptor] })
    const buttons = wrapper.findAll('[data-testid="open-submodel"]')

    expect(buttons).toHaveLength(2)
    expect(buttons[1]!.attributes('aria-label')).toBe('Open Submodel via https://second.test/submodels')

    await buttons[1]!.trigger('click')

    expect(wrapper.emitted('open-submodel')?.[0]).toEqual([descriptor, 'https://second.test/submodels'])
  })

  it('shows no Open Submodel in EDC mode', () => {
    expect(createWrapper({ edcAccessEnabled: true, descriptors: [mixedDescriptor] }).find('[data-testid="open-submodel"]').exists())
      .toBe(false)
  })

  it.each([
    { editable: true },
    { editable: false },
  ])('offers Add, Edit and Delete only when editable is $editable', ({ editable }) => {
    const wrapper = createWrapper({ editable, descriptors: [mixedDescriptor] })

    for (const testId of ['add-dsp-endpoint', 'edit-dsp-endpoint', 'delete-dsp-endpoint']) {
      expect(wrapper.find(`[data-testid="${testId}"]`).exists()).toBe(editable)
    }
    expect(wrapper.find('[data-testid="open-submodel"]').exists()).toBe(true)
  })

  it('labels Add DSP Endpoint with the descriptor', () => {
    expect(createWrapper({ editable: true, descriptors: [mixedDescriptor] }).find('[data-testid="add-dsp-endpoint"]').attributes('aria-label'))
      .toBe('Add DSP Endpoint TechnicalData (urn:example:submodel:1)')
  })

  it('hides Add DSP Endpoint without submodel id', () => {
    expect(createWrapper({ editable: true, descriptors: [{ ...mixedDescriptor, id: undefined }] }).find('[data-testid="add-dsp-endpoint"]').exists())
      .toBe(false)
  })

  it('hides Edit and Delete without submodel id', () => {
    const wrapper = createWrapper({ editable: true, descriptors: [{ ...mixedDescriptor, id: undefined }] })

    expect(wrapper.find('[data-testid="edit-dsp-endpoint"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="delete-dsp-endpoint"]').exists()).toBe(false)
  })

  it('labels Edit and Delete with text and names the endpoint for screen readers', () => {
    const wrapper = createWrapper({ editable: true, descriptors: [mixedDescriptor] })
    const href = dspEndpoint.protocolInformation.href
    const edit = wrapper.find('[data-testid="edit-dsp-endpoint"]')
    const remove = wrapper.find('[data-testid="delete-dsp-endpoint"]')

    expect(edit.text()).toBe('Edit DSP Endpoint')
    expect(remove.text()).toBe('Delete DSP Endpoint')
    expect(edit.attributes('aria-label')).toBe(`Edit DSP Endpoint ${href}`)
    expect(remove.attributes('aria-label')).toBe(`Delete DSP Endpoint ${href}`)
  })

  it('disables Delete for the last endpoint and says why', () => {
    const only = createWrapper({ editable: true })
    expect(only.find<HTMLButtonElement>('[data-testid="delete-dsp-endpoint"]').element.disabled).toBe(true)
    expect(only.text()).toContain('A Submodel descriptor needs at least one endpoint.')

    const mixed = createWrapper({ editable: true, descriptors: [mixedDescriptor] })
    expect(mixed.find<HTMLButtonElement>('[data-testid="delete-dsp-endpoint"]').element.disabled).toBe(false)
    expect(mixed.text()).not.toContain('A Submodel descriptor needs at least one endpoint.')
  })

  it('shows Add DSP Endpoint without endpoints', () => {
    expect(createWrapper({ editable: true, descriptors: [{ ...submodelDescriptor, endpoints: [] }] }).find('[data-testid="add-dsp-endpoint"]').exists())
      .toBe(true)
  })

  it('emits add, edit and delete with the index in endpoints', async () => {
    const descriptor = { ...submodelDescriptor, endpoints: [{ interface: 'SUBMODEL-3.0' }, dspEndpoint] }
    const wrapper = createWrapper({ editable: true, descriptors: [descriptor] })

    await wrapper.find('[data-testid="add-dsp-endpoint"]').trigger('click')
    await wrapper.find('[data-testid="edit-dsp-endpoint"]').trigger('click')
    await wrapper.find('[data-testid="delete-dsp-endpoint"]').trigger('click')

    expect(wrapper.emitted('add-dsp-endpoint')?.[0]).toEqual([descriptor])
    expect(wrapper.emitted('edit-dsp-endpoint')?.[0]).toEqual([descriptor, 1])
    expect(wrapper.emitted('delete-dsp-endpoint')?.[0]).toEqual([descriptor, 1])
  })

  it('shows progress only on the opening row of the opening descriptor', () => {
    const second = { ...mixedDescriptor, id: 'urn:example:submodel:2', idShort: 'Documentation' }
    const wrapper = createWrapper({
      descriptors: [mixedDescriptor, second],
      openingSubmodel: { descriptorKey: submodelDescriptor.id, href: directEndpoint.protocolInformation.href },
    })
    const buttons = wrapper.findAllComponents({ name: 'VBtn' }).filter(button => button.attributes('data-testid') === 'open-submodel')

    expect(buttons.map(button => button.props('loading'))).toEqual([true, false])
    expect(buttons[1]!.props('disabled')).toBe(true)
  })

  it('hides the action column without any action', () => {
    const wrapper = createWrapper({ edcAccessEnabled: true, descriptors: [{ ...submodelDescriptor, endpoints: [directEndpoint] }] })

    expect(wrapper.findAll('th')).toHaveLength(4)
  })

  it('renders loaded submodel elements with the generic table view', () => {
    const wrapper = createWrapper({
      edcAccessEnabled: true,
      edcSubmodels: {
        'urn:example:submodel:1': {
          data: {
            id: 'urn:example:submodel:1',
            submodelElements: [{ modelType: 'Property', idShort: 'temperature', value: '20' }],
          },
        },
      },
    })

    expect(wrapper.find('[data-testid="generic-table"]').text()).toBe('1')
  })

  it('renders value-only submodel payloads with the value-only view', () => {
    const wrapper = createWrapper({
      edcAccessEnabled: true,
      edcSubmodels: {
        'urn:example:submodel:1': {
          data: {
            general: [{ pcfLegalStatement: 'PCF legal statement' }],
            scopeOfPcfForm: [{ specVersion: 'urn:io.catenax.pcf:datamodel:version:9.0.0' }],
          },
        },
      },
    })

    expect(wrapper.text()).toContain('Submodel Value')
    expect(wrapper.find('[data-testid="generic-table"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="value-only-view"]').text()).toBe('general,scopeOfPcfForm')
  })

  it('switches loaded submodels to raw JSON preview', async () => {
    const wrapper = createWrapper({
      edcAccessEnabled: true,
      edcSubmodels: {
        'urn:example:submodel:1': {
          data: {
            id: 'urn:example:submodel:1',
            submodelElements: [{ modelType: 'Property', idShort: 'temperature', value: '20' }],
          },
        },
      },
    })

    expect(wrapper.find('[data-testid="json-preview"]').exists()).toBe(false)

    await wrapper.find('[data-testid="show-json"]').trigger('click')

    expect(wrapper.find('[data-testid="json-preview"]').text()).toContain('Submodel JSON')
    expect(wrapper.find('[data-testid="json-preview"]').text()).toContain('urn:example:submodel:1')
    expect(wrapper.find('[data-testid="generic-table"]').exists()).toBe(false)
  })

  it('renders detailed EDC submodel errors', () => {
    const wrapper = createWrapper({
      edcAccessEnabled: true,
      edcSubmodels: {
        'urn:example:submodel:1': {
          error: 'Could not load the Submodel through EDC.\nStatus: 404\nCode: ROUTE_NOT_FOUND',
        },
      },
    })

    expect(wrapper.text()).toContain('Could not load the Submodel through EDC.')
    expect(wrapper.text()).toContain('Status: 404')
    expect(wrapper.text()).toContain('Code: ROUTE_NOT_FOUND')
  })
})
