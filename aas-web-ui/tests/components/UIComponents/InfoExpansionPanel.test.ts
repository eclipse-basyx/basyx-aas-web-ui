// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { createVuetify } from 'vuetify'
import InfoExpansionPanel from '@/components/UIComponents/InfoExpansionPanel.vue'
import QualifierElement from '@/components/UIComponents/QualifierElement.vue'
import SupplementalSemanticID from '@/components/UIComponents/SupplementalSemanticID.vue'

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

  it('renders an icon before the title when given', () => {
    const wrapper = mountWithVuetify(InfoExpansionPanel, { props: { title: 'Some Block', icon: 'mdi-qrcode' } })

    expect(wrapper.find('.v-expansion-panel-title .mdi-qrcode').exists()).toBe(true)
  })

  it('renders no icon by default', () => {
    const wrapper = mountWithVuetify(InfoExpansionPanel, { props: { title: 'Some Block' } })

    expect(wrapper.find('.v-expansion-panel-title .v-icon.mr-2').exists()).toBe(false)
  })
})

describe('QualifierElement.vue', () => {
  const qualifierArray = [{ type: 'ExampleQualifierType', valueType: 'xs:string', value: 'ExampleValue', kind: 'ConceptQualifier' }]

  it('renders the qualifier panel collapsed by default', async () => {
    const wrapper = mountWithVuetify(QualifierElement, { props: { qualifierArray, qualifierTitle: 'Qualifiers' } })

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe('Qualifiers')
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

describe('SupplementalSemanticID.vue', () => {
  const supplementalSemanticIdsArray = [
    { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'https://example.com/ids/cd/Supplemental' }] },
  ]

  it('renders the supplemental semantic id panel collapsed by default', async () => {
    const wrapper = mountWithVuetify(SupplementalSemanticID, {
      props: { supplementalSemanticIdsArray, supplementalSemanticIdsTitle: 'Supplemental Semantic ID' },
    })

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe('Supplemental Semantic ID')
    expect(wrapper.text()).not.toContain('https://example.com/ids/cd/Supplemental')

    await wrapper.find('.v-expansion-panel-title').trigger('click')

    expect(wrapper.text()).toContain('https://example.com/ids/cd/Supplemental')
  })

  it('renders nothing for an empty supplemental semantic id array', () => {
    const wrapper = mountWithVuetify(SupplementalSemanticID, { props: { supplementalSemanticIdsArray: [] } })

    expect(wrapper.find('.v-expansion-panel').exists()).toBe(false)
  })
})
