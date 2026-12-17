// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createVuetify } from 'vuetify'
import OperationRecordsTable from '@/components/SubmodelElements/OperationRecordsTable.vue'
import RecordFilterMenu from '@/components/SubmodelElements/RecordFilterMenu.vue'

const temperature = { key: 'field:Temperature', title: 'Temperature', valueType: 'xs:double' }
const humidity = { key: 'field:Humidity', title: 'Humidity', valueType: 'xs:double' }
const global = { plugins: [createVuetify()] }

describe('late Record metadata', () => {
  it('keeps an open filter draft on its field when metadata reorders columns', async () => {
    const wrapper = mount(RecordFilterMenu, { props: { columns: [temperature], filters: [] }, global })
    const vm = wrapper.vm as any
    vm.draft = [{ key: temperature.key, operator: 'gte', value: '40' }]
    await wrapper.setProps({ columns: [humidity, temperature] })
    expect(vm.draft).toEqual([{ key: temperature.key, operator: 'gte', value: '40' }])
    await wrapper.setProps({ columns: [humidity, { ...temperature, valueType: 'xs:string' }] })
    expect(vm.draft).toEqual([])
  })

  it('keeps applied filters and selections for unchanged fields', async () => {
    const rows = [{ 'record': 'R1', 'field:Temperature': '45', 'field:Humidity': '40' }, { 'record': 'R2', 'field:Temperature': '20', 'field:Humidity': '50' }]
    const wrapper = mount(OperationRecordsTable, { props: { title: 'Records', columns: [{ key: 'record', title: 'Record' }, temperature, humidity], rows }, global })
    const vm = wrapper.vm as any
    vm.filters = [{ key: temperature.key, operator: 'gte', value: '40' }]
    await wrapper.setProps({ columns: [{ key: 'record', title: 'Record' }, humidity, { ...temperature, unit: '°C' }] })
    expect(vm.filters).toEqual([{ key: temperature.key, operator: 'gte', value: '40' }])
    expect(vm.sortedRows.map((row: { record: string }) => row.record)).toEqual(['R1'])
  })

  it('keeps filters and sorting on Record when late metadata reorders metric columns', async () => {
    const rows = [
      { 'record': 'Record1', 'field:Temperature': '45', 'field:Humidity': '40' },
      { 'record': 'Record2', 'field:Temperature': '20', 'field:Humidity': '50' },
    ]
    const wrapper = mount(OperationRecordsTable, { props: { title: 'Records', columns: [{ key: 'record', title: 'Record' }, temperature, humidity], rows }, global })
    const vm = wrapper.vm as any
    vm.filters = [{ key: 'record', operator: 'eq', value: 'Record1' }]
    vm.sortBy = [{ key: 'record', order: 'desc' }]
    await wrapper.setProps({ columns: [{ key: 'record', title: 'Record' }, humidity, { ...temperature, unit: '°C' }] })
    expect(vm.filters).toEqual([{ key: 'record', operator: 'eq', value: 'Record1' }])
    expect(vm.sortBy).toEqual([{ key: 'record', order: 'desc' }])
    expect(vm.sortedRows.map((row: { record: string }) => row.record)).toEqual(['Record1'])
  })
})
