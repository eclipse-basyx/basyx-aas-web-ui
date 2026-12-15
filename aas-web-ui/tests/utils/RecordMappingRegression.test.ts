// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { operationRecordTable } from '@/utils/AAS/OperationResultUtils'
import { filterRecordRows, recordsCsv } from '@/utils/AAS/RecordTableUtils'

const property = (idShort: string, value: string, valueType = 'xs:string') => ({ modelType: 'Property', idShort, valueType, value })
const records = (values: ReturnType<typeof property>[][]) => ({ modelType: 'SubmodelElementCollection', value: values.map((value, index) => ({ modelType: 'SubmodelElementCollection', idShort: `R${index}`, value })) })

describe('record mapping regressions', () => {
  it('keeps field identity when metadata reorders columns', () => {
    const input = records([[property('Temperature', '20'), property('Humidity', '48')]])
    const before = operationRecordTable(input)!
    const after = operationRecordTable(input, [property('Humidity', ''), property('Temperature', '')])!
    const key = before.headers.find(header => header.title.startsWith('Temperature'))!.key
    expect(after.headers.find(header => header.title.startsWith('Temperature'))!.key).toBe(key)
    expect(after.items[0][key]).toBe('20')
  })

  it('preserves literal missing-value text while excluding absent measurements from search', () => {
    const table = operationRecordTable(records([[property('Text', '(no value)')], [property('Other', 'present')]]))!
    const columns = table.headers.map(header => ({ key: header.key, title: header.title }))
    expect(filterRecordRows(table.items, columns, 'value', [])).toHaveLength(1)
    expect(recordsCsv(table.items, columns, false)).toContain('"(no value)"')
  })

  it('uses returned double values for filtering and export despite integer metadata', () => {
    const table = operationRecordTable(records([[property('Temperature', '20.5', 'xs:double')], [property('Temperature', '21', 'xs:double')]]), [property('Temperature', '', 'xs:integer')])!
    const column = { key: table.headers[1].key, title: 'Temperature', valueType: table.fields[0].valueType }
    const filtered = filterRecordRows(table.items, [column], '', [{ key: column.key, operator: 'gt', value: '20' }])
    expect(filtered).toHaveLength(2)
    expect(recordsCsv(filtered, [column], false)).toContain('"20.5"')
  })

  it('stores only present cells for a thousand distinct sparse metrics', () => {
    const table = operationRecordTable(records(Array.from({ length: 1000 }, (_, i) => [property(`metric${i}`, String(i))])))!
    expect(table.headers).toHaveLength(1001)
    expect(table.items.reduce((sum, row) => sum + Object.keys(row).length, 0)).toBe(2000)
  })
})
