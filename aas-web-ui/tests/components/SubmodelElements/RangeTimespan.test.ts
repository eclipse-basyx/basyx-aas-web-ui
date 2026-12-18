// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { TIMESPAN_SEMANTIC_ID } from '@/components/SubmodelElements/DateTimeRange/timespan'
import Range from '@/components/SubmodelElements/Range.vue'
import { decorateResolvedOperationNode } from '@/utils/AAS/OperationTreeUtils'

const routeName = ref('AASEditor')
const allowEditing = ref(true)

vi.mock('vue-router', () => ({
  useRoute: () => ({
    get name () {
      return routeName.value
    },
  }),
}))
vi.mock('@/store/EnvironmentStore', () => ({
  useEnvStore: () => ({
    get getAllowEditing () {
      return allowEditing.value
    },
  }),
}))
vi.mock('@/composables/AAS/ConceptDescriptionHandling', () => ({ useConceptDescriptionHandling: () => ({ unitSuffix: () => '' }) }))

const stubs = { 'v-chip': true, 'v-container': { template: '<div><slot /></div>' }, 'v-list-item': { template: '<div><slot /></div>' }, 'v-list-item-title': { template: '<div><slot /></div>' }, 'v-card': true, 'v-range-slider': true }
function timespan (min: string, max: string) {
  return {
    modelType: 'Range', idShort: 'Timespan', valueType: 'xs:dateTime', min, max,
    semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: TIMESPAN_SEMANTIC_ID }] },
  }
}

describe('Range Timespan summary', () => {
  beforeEach(() => {
    routeName.value = 'AASEditor'
    allowEditing.value = true
  })

  it('shows the original bounds with seconds, fractions and offsets unchanged', () => {
    const wrapper = mount(Range, { props: { rangeObject: timespan('2026-11-24T00:00:20.123Z', '2026-11-24T01:00:30.456+01:00') }, global: { stubs } })
    expect(wrapper.findAll('time').map(bound => bound.text())).toEqual(['2026-11-24T00:00:20.123Z', '2026-11-24T01:00:30.456+01:00'])
    expect(wrapper.find('input').exists()).toBe(false)
  })

  it('states an empty selection and names the owning Operation in AAS Editor', () => {
    const node = decorateResolvedOperationNode(timespan('0001-01-01T00:00:00.000Z', '9999-12-31T23:59:59.999Z'),
      'http://localhost:8081/submodels/c20=/submodel-elements/Telemetry.GetTimeSeries', ['inputVariables', 0, 'value'])
    const wrapper = mount(Range, { props: { rangeObject: node }, global: { stubs } })
    expect(wrapper.text()).toContain('No timespan selected')
    expect(wrapper.text()).toContain('Select the GetTimeSeries Operation to choose a timespan and execute it.')
    expect(wrapper.text()).not.toContain('ReadRecords')
  })

  it('points to AAS Editor from the viewer when editing is enabled and omits the hint when editing is disabled', () => {
    const node = decorateResolvedOperationNode(timespan('2026-11-24T00:00:00Z', '2026-11-25T00:00:00Z'),
      'http://localhost:8081/submodels/c20=/submodel-elements/ReadRecords', ['inputVariables', 0, 'value'])
    routeName.value = 'AASViewer'
    allowEditing.value = true
    const viewerWrapper = mount(Range, { props: { rangeObject: node }, global: { stubs } })
    expect(viewerWrapper.text()).toContain('Open the ReadRecords Operation in AAS Editor to choose a timespan and execute it.')
    viewerWrapper.unmount()

    allowEditing.value = false
    const readOnlyWrapper = mount(Range, { props: { rangeObject: node }, global: { stubs } })
    expect(readOnlyWrapper.text()).not.toContain('choose a timespan')
    expect(readOnlyWrapper.text()).not.toContain('AAS Editor')
    readOnlyWrapper.unmount()
  })

  it('omits the Operation instruction for standalone and output ranges', () => {
    const standalone = mount(Range, { props: { rangeObject: timespan('2026-11-24T00:00:00Z', '2026-11-25T00:00:00Z') }, global: { stubs } })
    expect(standalone.text()).not.toContain('Operation')
    standalone.unmount()

    const outputNode = decorateResolvedOperationNode(
      timespan('2026-11-24T00:00:00Z', '2026-11-25T00:00:00Z'),
      'http://localhost:8081/submodels/c20=/submodel-elements/ReadRecords',
      ['outputVariables', 0, 'value'],
    )
    const output = mount(Range, { props: { rangeObject: outputNode }, global: { stubs } })
    expect(output.text()).not.toContain('choose a timespan')
    output.unmount()
  })
})
