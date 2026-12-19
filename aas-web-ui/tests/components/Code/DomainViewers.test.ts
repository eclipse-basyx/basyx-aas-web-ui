// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import SubmodelElementJSONView from '@/components/SubmodelElementJSONView.vue'

const mocks = vi.hoisted(() => ({ selected: undefined as unknown }))
vi.mock('@/store/AASDataStore', () => ({ useAASStore: () => ({ get getSelectedNode () {
  return mocks.selected
} }) }))
const viewer = defineComponent({
  props: ['text', 'fileName', 'copyLabel', 'downloadLabel'],
  template: '<div>{{ text }}</div>',
})
const global = { stubs: { CodeViewer: viewer } }

describe('domain JSON viewers', () => {
  it('cleans tree metadata and restores children without modifying the selected node', () => {
    const selected = {
      modelType: 'Submodel', id: 'urn:sm', idShort: 'Fixture', path: '/private/tree/path',
      children: [{ modelType: 'Property', idShort: 'Value', path: '/child/path', valueType: 'xs:string', value: 'kept' }],
    }
    mocks.selected = selected
    const wrapper = mount(SubmodelElementJSONView, { global })
    expect(JSON.parse(wrapper.getComponent(viewer).props('text'))).toEqual({
      modelType: 'Submodel', id: 'urn:sm', idShort: 'Fixture',
      submodelElements: [{ modelType: 'Property', idShort: 'Value', valueType: 'xs:string', value: 'kept' }],
    })
    expect(selected.children).toEqual([expect.objectContaining({ path: '/child/path' })])
    expect(wrapper.getComponent(viewer).props('fileName')).toBe('Fixture.json')
    wrapper.unmount()
  })
})
