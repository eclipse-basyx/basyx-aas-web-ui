// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { createVuetify } from 'vuetify'
import DescriptionElement from '@/components/UIComponents/DescriptionElement.vue'
import InfoExpansionPanel from '@/components/UIComponents/InfoExpansionPanel.vue'
import QualifierElement from '@/components/UIComponents/QualifierElement.vue'
import SemanticId from '@/components/UIComponents/SemanticId.vue'
import SpecificAssetIds from '@/components/UIComponents/SpecificAssetIds.vue'
import SupplementalSemanticId from '@/components/UIComponents/SupplementalSemanticId.vue'

vi.mock('@/composables/ClipboardUtil', () => ({
  useClipboardUtil: () => ({
    copyToClipboard: vi.fn(),
  }),
}))

const wrappers: Array<ReturnType<typeof mount>> = []

function mountWithVuetify (component: any, options: Record<string, unknown>) {
  const wrapper = mount(component, {
    ...options,
    global: { plugins: [createVuetify()] },
  })
  wrappers.push(wrapper)
  return wrapper
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class {
    disconnect () {}
    observe () {}
    unobserve () {}
  })
})

afterEach(() => {
  for (const wrapper of wrappers.splice(0)) {
    wrapper.unmount()
  }
})

describe('InfoExpansionPanel.vue', () => {
  it('renders the title and hides the content until expanded', async () => {
    const wrapper = mountWithVuetify(InfoExpansionPanel, {
      props: { title: 'Some Block' },
      slots: { default: () => h('span', 'Panel content') },
    })

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe('Some Block')
    expect(wrapper.text()).not.toContain('Panel content')

    await wrapper.find('.v-expansion-panel-title').trigger('click')

    expect(wrapper.text()).toContain('Panel content')
  })

  it('starts expanded when expanded is set', () => {
    const wrapper = mountWithVuetify(InfoExpansionPanel, {
      props: { title: 'Some Block', expanded: true },
      slots: { default: () => h('span', 'Panel content') },
    })

    expect(wrapper.find('.v-expansion-panel--active').exists()).toBe(true)
    expect(wrapper.text()).toContain('Panel content')
  })

  it('renders an icon before the title when given', () => {
    const wrapper = mountWithVuetify(InfoExpansionPanel, { props: { title: 'Some Block', icon: 'mdi-qrcode' } })

    expect(wrapper.find('.v-expansion-panel-title .mdi-qrcode').exists()).toBe(true)
  })

  it('renders no icon by default', () => {
    const wrapper = mountWithVuetify(InfoExpansionPanel, { props: { title: 'Some Block' } })

    expect(wrapper.find('.v-expansion-panel-title .v-icon.mr-2').exists()).toBe(false)
  })

  it('appends the count to the title when given', () => {
    const wrapper = mountWithVuetify(InfoExpansionPanel, { props: { title: 'Some Block', count: 3 } })

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe('Some Block (3)')
  })
})

describe('QualifierElement.vue', () => {
  const qualifierArray = [{ type: 'ExampleQualifierType', valueType: 'xs:string', value: 'ExampleValue', kind: 'ConceptQualifier' }]

  it('renders the qualifier panel collapsed by default', async () => {
    const wrapper = mountWithVuetify(QualifierElement, { props: { qualifierArray, qualifierTitle: 'Qualifiers' } })

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe('Qualifiers (1)')
    expect(wrapper.text()).not.toContain('ExampleQualifierType')

    await wrapper.find('.v-expansion-panel-title').trigger('click')

    expect(wrapper.text()).toContain('ExampleQualifierType')
  })

  it('shows every qualifier field as text after expanding', async () => {
    const wrapper = mountWithVuetify(QualifierElement, { props: { qualifierArray } })

    await wrapper.find('.v-expansion-panel-title').trigger('click')

    for (const text of ['Type:', 'ExampleQualifierType', 'Value Type:', 'xs:string', 'Value:', 'ExampleValue', 'ConceptQualifier']) {
      expect(wrapper.text()).toContain(text)
    }
  })

  it('renders nothing for an empty qualifier array', () => {
    const wrapper = mountWithVuetify(QualifierElement, { props: { qualifierArray: [] } })

    expect(wrapper.find('.v-expansion-panel').exists()).toBe(false)
  })
})

describe('SupplementalSemanticId.vue', () => {
  const supplementalSemanticIdsArray = [
    { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'https://example.com/ids/cd/Supplemental' }] },
  ]

  it('renders the supplemental semantic id panel collapsed by default', async () => {
    const wrapper = mountWithVuetify(SupplementalSemanticId, {
      props: { supplementalSemanticIdsArray, supplementalSemanticIdsTitle: 'Supplemental Semantic ID' },
    })

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe('Supplemental Semantic ID (1)')
    expect(wrapper.text()).not.toContain('https://example.com/ids/cd/Supplemental')

    await wrapper.find('.v-expansion-panel-title').trigger('click')

    expect(wrapper.text()).toContain('https://example.com/ids/cd/Supplemental')
  })

  it('renders nothing for an empty supplemental semantic id array', () => {
    const wrapper = mountWithVuetify(SupplementalSemanticId, { props: { supplementalSemanticIdsArray: [] } })

    expect(wrapper.find('.v-expansion-panel').exists()).toBe(false)
  })
})

const semanticIdObject = { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'https://example.com/ids/cd/Semantic' }] }
const descriptionArray = [{ language: 'en', text: 'Example description' }]

describe.each([
  ['SemanticId.vue', SemanticId, { semanticIdObject, semanticTitle: 'Semantic ID' }, 'Semantic ID', 'Semantic ID', 'https://example.com/ids/cd/Semantic', false],
  ['DescriptionElement.vue', DescriptionElement, { descriptionArray, descriptionTitle: 'Description' }, 'Description', 'Description (1)', 'Example description', true],
])('%s', (_name, component, props, title, header, content, expanded) => {
  it(`renders ${expanded ? 'an open' : 'a collapsed'} panel when collapsible`, async () => {
    const wrapper = mountWithVuetify(component, { props: { ...props, collapsible: true } })

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe(header)
    expect(wrapper.find('.v-expansion-panel--active').exists()).toBe(expanded)

    await wrapper.find('.v-expansion-panel-title').trigger('click')

    expect(wrapper.find('.v-expansion-panel--active').exists()).toBe(!expanded)
  })

  it('shows its content in the open panel', async () => {
    const wrapper = mountWithVuetify(component, { props: { ...props, collapsible: true } })

    if (!expanded) {
      await wrapper.find('.v-expansion-panel-title').trigger('click')
    }

    expect(wrapper.text()).toContain(content)
  })

  it('renders no panel by default', () => {
    const wrapper = mountWithVuetify(component, { props })

    expect(wrapper.find('.v-expansion-panel').exists()).toBe(false)
    expect(wrapper.text()).toContain(title + ':')
    expect(wrapper.text()).toContain(content)
  })
})

describe('SpecificAssetIds.vue', () => {
  const specificAssetIds = [{ name: 'manufacturerPartId', value: '100120800' }]

  it('renders an open specific asset ids panel', () => {
    const wrapper = mountWithVuetify(SpecificAssetIds, { props: { specificAssetIds } })

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe('Specific Asset IDs (1)')
    expect(wrapper.find('.v-expansion-panel--active').exists()).toBe(true)
    expect(wrapper.text()).toContain('100120800')
  })

  it('renders nothing for an empty specific asset ids array', () => {
    const wrapper = mountWithVuetify(SpecificAssetIds, { props: { specificAssetIds: [] } })

    expect(wrapper.find('.v-expansion-panel').exists()).toBe(false)
  })
})
