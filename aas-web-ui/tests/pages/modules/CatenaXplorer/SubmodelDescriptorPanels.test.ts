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

  it('shows and emits the direct Submodel action when a Submodel href is available', async () => {
    const wrapper = createWrapper({ edcAccessEnabled: false, descriptors: [{ ...submodelDescriptor, endpoints: [directEndpoint] }] })
    const openButton = wrapper.find('[data-testid="open-submodel"]')

    expect(openButton.exists()).toBe(true)
    expect(openButton.text()).toContain('Open Submodel')
    expect(openButton.attributes('aria-label')).toBe(
      'Open Submodel TechnicalData (urn:example:submodel:1)',
    )

    await openButton.trigger('click')

    expect(wrapper.emitted('open-submodel')?.[0]).toEqual([{ ...submodelDescriptor, endpoints: [directEndpoint] }])
  })

  it('shows Add DSP Endpoint left of Open Submodel in direct mode', () => {
    const wrapper = createWrapper({ edcAccessEnabled: false, descriptors: [mixedDescriptor] })
    const buttons = wrapper.findAll('[data-testid="add-dsp-endpoint"], [data-testid="open-submodel"]')

    expect(buttons.map(button => button.attributes('data-testid'))).toEqual(['add-dsp-endpoint', 'open-submodel'])
    expect(buttons[0]!.attributes('aria-label')).toBe('Add DSP Endpoint TechnicalData (urn:example:submodel:1)')
  })

  it('hides Add DSP Endpoint in EDC mode and without submodel id', () => {
    expect(createWrapper({ edcAccessEnabled: true }).find('[data-testid="add-dsp-endpoint"]').exists()).toBe(false)
    expect(
      createWrapper({ edcAccessEnabled: false, descriptors: [{ ...mixedDescriptor, id: undefined }] })
        .find('[data-testid="add-dsp-endpoint"]').exists(),
    ).toBe(false)
  })

  it('emits add-dsp-endpoint with the descriptor', async () => {
    const wrapper = createWrapper({ edcAccessEnabled: false, descriptors: [mixedDescriptor] })

    await wrapper.find('[data-testid="add-dsp-endpoint"]').trigger('click')

    expect(wrapper.emitted('add-dsp-endpoint')?.[0]).toEqual([mixedDescriptor])
  })

  it('opens the submodel through the non-DSP endpoint', () => {
    const wrapper = createWrapper({ edcAccessEnabled: false, descriptors: [mixedDescriptor] })

    expect(wrapper.find<HTMLButtonElement>('[data-testid="open-submodel"]').element.disabled).toBe(false)
    expect(wrapper.text()).not.toContain('has only DSP endpoints')
  })

  it('disables Open Submodel with only DSP endpoints', () => {
    const wrapper = createWrapper({ edcAccessEnabled: false })

    expect(wrapper.find<HTMLButtonElement>('[data-testid="open-submodel"]').element.disabled).toBe(true)
    expect(wrapper.text()).toContain('This submodel descriptor has only DSP endpoints.')
  })

  it('hides the direct Submodel action when no Submodel href is available', () => {
    const wrapper = createWrapper({
      edcAccessEnabled: false,
      descriptors: [{ ...submodelDescriptor, endpoints: [] }],
    })

    expect(wrapper.find('[data-testid="open-submodel"]').exists()).toBe(false)
  })

  it('shows progress while the direct Submodel endpoint is being resolved', () => {
    const wrapper = createWrapper({
      edcAccessEnabled: false,
      openingSubmodelKey: submodelDescriptor.id,
      descriptors: [
        mixedDescriptor,
        {
          ...mixedDescriptor,
          id: 'urn:example:submodel:2',
          idShort: 'Documentation',
        },
      ],
    })

    const openButtons = wrapper.findAll<HTMLButtonElement>('[data-testid="open-submodel"]')
    expect(openButtons).toHaveLength(2)
    expect(openButtons.every(button => button.element.disabled)).toBe(true)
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
