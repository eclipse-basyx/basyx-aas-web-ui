// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CompanyDescriptor } from '@/composables/Client/CompanyLookup/types/company'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, shallowRef } from 'vue'
import CompanyJsonView from '@/pages/modules/CompanyLookup/components/detail/CompanyJsonView.vue'

vi.mock('@/pages/modules/CompanyLookup/i18n/useCompanyLookupI18n', () => ({ useCompanyLookupI18n: () => ({ t: (key: string) => key }) }))
const viewer = defineComponent({
  props: ['text', 'fileName', 'copyLabel', 'downloadLabel'],
  template: '<div>{{ text }}</div>',
})
const global = { stubs: { CodeViewer: viewer } }

describe('CompanyJsonView', () => {
  it('passes serialized company JSON exactly once and updates its filename with the company', async () => {
    const company = shallowRef<CompanyDescriptor>({ domain: 'example.org', idShort: 'First', endpoints: [{ interface: 'example', protocolInformation: { href: 'https://example.org' } }] })
    const wrapper = mount(CompanyJsonView, { props: { company: company.value }, global })
    expect(JSON.parse(wrapper.getComponent(viewer).props('text'))).toEqual(company.value)
    expect(wrapper.getComponent(viewer).props('copyLabel')).toBe('detail.json.copy')
    await wrapper.setProps({ company: { ...company.value, idShort: 'Second' } })
    expect(wrapper.getComponent(viewer).props('fileName')).toBe('Second.json')
    wrapper.unmount()
  })
})
