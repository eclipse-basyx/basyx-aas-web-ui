// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import OperationResultValue from '@/components/SubmodelElements/OperationResultValue.vue'

const mocks = vi.hoisted(() => ({ fetchSme: vi.fn(), fetchCds: vi.fn() }))
vi.mock('@/composables/Client/SMRepositoryClient', () => ({ useSMRepositoryClient: () => ({ fetchSme: mocks.fetchSme }) }))
vi.mock('@/composables/AAS/ReferableUtils', () => ({
  useReferableUtils: () => ({
    nameToDisplay: (element: any) => element.displayName?.[0]?.text || element.idShort,
  }),
}))
vi.mock('@/composables/AAS/ConceptDescriptionHandling', () => ({
  useConceptDescriptionHandling: () => ({ fetchCds: mocks.fetchCds, unitSuffix: (element: any) => element.conceptDescriptions[0]?.unit ?? '' }),
}))

const temperature = { modelType: 'Property', idShort: 'Temperature', valueType: 'xs:integer', value: '20' }
const records = { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [
  { modelType: 'SubmodelElementCollection', idShort: 'Record1', value: [temperature] },
  { modelType: 'SubmodelElementCollection', idShort: 'Record2', value: [{ ...temperature, value: '21' }] },
] }
function render () {
  return mount(OperationResultValue, {
    props: { element: records, operationPath: 'http://localhost:8081/submodels/id/submodel-elements/ReadRecords' },
    global: { stubs: {
      'v-data-table': { props: ['headers', 'items'], template: '<div>{{ headers }} {{ items }}</div>' },
      'OperationRecordsTable': { name: 'OperationRecordsTable', props: ['title', 'rows', 'columns'], template: '<div><div class="text-title-small">{{ title }} ({{ rows.length }})</div>{{ columns }} {{ rows }}</div>' },
    } },
  })
}
describe('OperationResultValue metadata', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.fetchSme.mockResolvedValue({ value: [{ idShort: 'Record', value: [temperature] }] })
    mocks.fetchCds.mockResolvedValue([{ unit: '°C' }])
  })
  it('shows the total record count and updates it for subsequent and empty results', async () => {
    const wrapper = render()
    await flushPromises()
    expect(wrapper.get('.text-title-small').text()).toBe('Records (2)')
    await wrapper.setProps({ element: { ...records, value: Array.from({ length: 25 }, (_, index) => ({ ...records.value[0], idShort: `Record${index + 1}` })) } })
    expect(wrapper.get('.text-title-small').text()).toBe('Records (25)')
    await wrapper.setProps({ element: { ...records, value: [] } })
    expect(wrapper.get('.text-title-small').text()).toBe('Records (0)')
    wrapper.unmount()
  })
  it('resolves units once per column without changing the returned values', async () => {
    const before = structuredClone(records)
    const wrapper = render()
    await flushPromises()
    expect(mocks.fetchSme).toHaveBeenCalledWith('http://localhost:8081/submodels/id/submodel-elements/Metadata')
    expect(mocks.fetchCds).toHaveBeenCalledTimes(1)
    expect(mocks.fetchCds.mock.calls[0][2]).toBeInstanceOf(Map)
    expect(wrapper.text()).toContain('°C')
    expect(wrapper.text()).toContain('xs:integer')
    expect(records).toEqual(before)
    wrapper.unmount()
  })
  it('shows every metadata column in schema order even when the response omits a metric', async () => {
    const schema = [{ ...temperature, idShort: 'Humidity', value: '999' }, { ...temperature, value: undefined }]
    mocks.fetchSme.mockResolvedValue({ value: [{ idShort: 'Record', value: schema }] })
    const wrapper = render()
    await flushPromises()
    const table = wrapper.getComponent({ name: 'OperationRecordsTable' })
    expect(table.props('columns').map((column: { title: string }) => column.title)).toEqual(['Record', 'Humidity', 'Temperature'])
    expect(table.props('rows')[0]).toEqual({ 'record': 'Record1', 'field:Temperature': '20' })
    expect(mocks.fetchCds).toHaveBeenCalledTimes(2)
    expect(mocks.fetchCds.mock.calls[0][2]).toBe(mocks.fetchCds.mock.calls[1][2])
    expect(schema[0].value).toBe('999')
    wrapper.unmount()
  })
  it('does not infer units when the returned type disagrees with metadata', async () => {
    mocks.fetchSme.mockResolvedValue({ value: [{ idShort: 'Record', value: [{ ...temperature, valueType: 'xs:double' }] }] })
    const wrapper = render()
    await flushPromises()
    expect(mocks.fetchCds).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('do not match')
    expect(wrapper.text()).not.toContain('°C')
    wrapper.unmount()
  })
  it('parses returned values with their returned type when metadata declares another type', async () => {
    const doubles = { ...records, value: [{ ...records.value[0], value: [{ ...temperature, valueType: 'xs:double', value: '20.5' }] }] }
    const wrapper = mount(OperationResultValue, {
      props: { element: doubles, operationPath: 'http://localhost:8081/submodels/id/submodel-elements/ReadRecords' },
      global: { stubs: { OperationRecordsTable: { name: 'OperationRecordsTable', props: ['title', 'rows', 'columns'], template: '<div />' } } },
    })
    await flushPromises()
    const column = wrapper.getComponent({ name: 'OperationRecordsTable' }).props('columns').find((item: { key: string }) => item.key === 'field:Temperature')
    expect(column.valueType).toBe('xs:double')
    expect(column.unit).toBeFalsy()
    wrapper.unmount()
  })
  it('keeps values visible if metadata is missing', async () => {
    mocks.fetchSme.mockResolvedValue({})
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('metadata unavailable')
    expect(wrapper.text()).toContain('21')
    wrapper.unmount()
  })
  it('ignores a late metadata response after changing operations', async () => {
    let resolveFirst!: (value: any) => void
    mocks.fetchSme.mockImplementationOnce(() => new Promise(resolve => {
      resolveFirst = resolve
    }))
    mocks.fetchSme.mockResolvedValueOnce({})
    const wrapper = render()
    await wrapper.setProps({ operationPath: 'http://localhost:8081/submodels/other/submodel-elements/ReadRecords' })
    await flushPromises()
    resolveFirst({ value: [{ idShort: 'Record', value: [temperature] }] })
    await flushPromises()
    expect(wrapper.text()).toContain('metadata unavailable')
    expect(mocks.fetchCds).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('keeps the row identifier distinct from a property named Record', async () => {
    const fields = [
      { ...temperature, idShort: 'Record' },
      { ...temperature, idShort: 'externalId', displayName: [{ language: 'en', text: 'Record ID' }] },
    ]
    mocks.fetchSme.mockResolvedValue({ value: [{ idShort: 'Record', value: fields }] })
    const wrapper = render()
    await wrapper.setProps({ element: { ...records, value: [{ ...records.value[0], value: fields }] } })
    await flushPromises()
    const table = wrapper.getComponent({ name: 'OperationRecordsTable' })
    expect(table.props('columns').map((column: { title: string }) => column.title)).toEqual(['Record ID', 'Record', 'Record ID (externalId)'])
    wrapper.unmount()
  })

  it('uses the returned label instead of a conflicting declared semantic label and disambiguates colliding display names', async () => {
    const declaredReading = {
      modelType: 'Property', idShort: 'reading', valueType: 'xs:double', value: '',
      displayName: [{ language: 'en', text: 'Temperature' }],
      semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'urn:temperature' }] },
    }
    const returnedReading = {
      modelType: 'Property', idShort: 'reading', valueType: 'xs:double', value: '20',
      displayName: [{ language: 'en', text: 'Pressure' }],
      semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'urn:pressure' }] },
    }
    const inlet = {
      modelType: 'Property', idShort: 'inletTemperature', valueType: 'xs:double', value: '21',
      displayName: [{ language: 'en', text: 'Temperature' }],
    }
    const outlet = {
      modelType: 'Property', idShort: 'outletTemperature', valueType: 'xs:double', value: '29',
      displayName: [{ language: 'en', text: 'Temperature' }],
    }
    mocks.fetchSme.mockResolvedValue({ value: [{ idShort: 'Record', value: [declaredReading, outlet, inlet] }] })
    const wrapper = mount(OperationResultValue, {
      props: {
        element: {
          modelType: 'SubmodelElementCollection', idShort: 'Records',
          value: [{ modelType: 'SubmodelElementCollection', idShort: 'Record1', value: [returnedReading, inlet, outlet] }],
        },
        operationPath: 'http://localhost:8081/submodels/id/submodel-elements/ReadRecords',
      },
      global: { stubs: { OperationRecordsTable: { name: 'OperationRecordsTable', props: ['title', 'rows', 'columns'], template: '<div />' } } },
    })
    await flushPromises()
    const cols = wrapper.getComponent({ name: 'OperationRecordsTable' }).props('columns')
    expect(cols.map((c: { title: string }) => c.title)).toEqual([
      'Record',
      'Pressure',
      'Temperature (outletTemperature)',
      'Temperature (inletTemperature)',
    ])
    expect(cols[1].unit).toBeFalsy()
    wrapper.unmount()
  })
})
