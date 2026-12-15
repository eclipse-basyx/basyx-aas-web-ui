// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { TIMESPAN_SEMANTIC_ID } from '@/components/Plugins/Submodels/TimeSeries/timespan'
import Range from '@/components/SubmodelElements/Range.vue'
import { decorateResolvedOperationNode } from '@/utils/AAS/OperationTreeUtils'

vi.mock('@/composables/AAS/ConceptDescriptionHandling', () => ({ useConceptDescriptionHandling: () => ({ unitSuffix: () => '' }) }))

const stubs = { 'v-container': { template: '<div><slot /></div>' }, 'v-list-item': { template: '<div><slot /></div>' }, 'v-list-item-title': { template: '<div><slot /></div>' }, 'v-card': true, 'v-range-slider': true }
function timespan (min: string, max: string) {
  return {
    modelType: 'Range', idShort: 'Timespan', valueType: 'xs:dateTime', min, max,
    semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: TIMESPAN_SEMANTIC_ID }] },
  }
}

describe('Range Timespan summary', () => {
  it('shows the original bounds with seconds, fractions and offsets unchanged', () => {
    const wrapper = mount(Range, { props: { rangeObject: timespan('2026-11-24T00:00:20.123Z', '2026-11-24T01:00:30.456+01:00') }, global: { stubs } })
    expect(wrapper.text()).toContain('2026-11-24T00:00:20.123Z → 2026-11-24T01:00:30.456+01:00')
    expect(wrapper.find('input').exists()).toBe(false)
  })

  it('states an empty selection and names the owning Operation', () => {
    const node = decorateResolvedOperationNode(timespan('0001-01-01T00:00:00.000Z', '9999-12-31T23:59:59.999Z'),
      'http://localhost:8081/submodels/c20=/submodel-elements/Telemetry.GetTimeSeries', ['inputVariables', 0, 'value'])
    const wrapper = mount(Range, { props: { rangeObject: node }, global: { stubs } })
    expect(wrapper.text()).toContain('No timespan selected')
    expect(wrapper.text()).toContain('Select the GetTimeSeries Operation')
    expect(wrapper.text()).not.toContain('ReadRecords')
  })

  it('omits the Operation instruction for standalone ranges', () => {
    const wrapper = mount(Range, { props: { rangeObject: timespan('2026-11-24T00:00:00Z', '2026-11-25T00:00:00Z') }, global: { stubs } })
    expect(wrapper.text()).not.toContain('Operation')
  })
})
