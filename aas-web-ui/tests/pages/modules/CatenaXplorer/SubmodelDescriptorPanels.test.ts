// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { computed, defineComponent } from 'vue'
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
      subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
    },
  }],
}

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
        EndpointTable: true,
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
      },
    },
  })
}

describe('SubmodelDescriptorPanels.vue', () => {
  it('shows and emits the EDC submodel load action in EDC mode', async () => {
    const wrapper = createWrapper({ edcAccessEnabled: true })
    const loadButton = wrapper.find('[data-testid="load-submodel"]')

    expect(loadButton.exists()).toBe(true)
    expect(loadButton.text()).toContain('Load Submodel')

    await loadButton.trigger('click')

    expect(wrapper.emitted('load-edc-submodel')?.[0]).toEqual([submodelDescriptor])
  })

  it('does not show EDC submodel actions in direct mode', () => {
    const wrapper = createWrapper({ edcAccessEnabled: false })

    expect(wrapper.find('[data-testid="load-submodel"]').exists()).toBe(false)
  })

  it('shows and emits the direct Submodel action when a Submodel href is available', async () => {
    const wrapper = createWrapper({ edcAccessEnabled: false })
    const openButton = wrapper.find('[data-testid="open-submodel"]')

    expect(openButton.exists()).toBe(true)
    expect(openButton.text()).toContain('Open Submodel')
    expect(openButton.attributes('aria-label')).toBe(
      'Open Submodel TechnicalData (urn:example:submodel:1)',
    )

    await openButton.trigger('click')

    expect(wrapper.emitted('open-submodel')?.[0]).toEqual([submodelDescriptor])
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
        submodelDescriptor,
        {
          ...submodelDescriptor,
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
    expect(wrapper.text()).toContain('Reload Submodel')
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
