// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { operationRecordTable } from '@/utils/AAS/OperationResultUtils'
import { filterRecordRows, recordFilterError, recordsCsv, sortRecordRows } from '@/utils/AAS/RecordTableUtils'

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

  it('uses the returned field label and CSV header on semanticId conflict even when valueType matches', () => {
    const declared = {
      modelType: 'Property', idShort: 'reading', valueType: 'xs:double', value: '',
      displayName: [{ language: 'en', text: 'Temperature' }],
      semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'urn:temperature' }] },
    }
    const returned = {
      modelType: 'Property', idShort: 'reading', valueType: 'xs:double', value: '20',
      displayName: [{ language: 'en', text: 'Pressure' }],
      semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'urn:pressure' }] },
    }
    const table = operationRecordTable(records([[returned]]), [declared])!
    expect(table.fields[0].displayName?.[0]?.text).toBe('Pressure')
    const csv = recordsCsv(table.items, [
      { key: 'record', title: 'Record' },
      { key: table.headers[1].key, title: table.fields[0].displayName?.[0]?.text ?? table.fields[0].idShort!, valueType: table.fields[0].valueType },
    ], true)
    expect(csv).toContain('"Record","Pressure"')
    expect(csv).not.toContain('Temperature')
  })

  it('compares semanticId references structurally while preserving keys array order', () => {
    const first = {
      modelType: 'Property', idShort: 'reading', valueType: 'xs:double', value: '20',
      semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'urn:a' }, { type: 'GlobalReference', value: 'urn:b' }] },
    }
    const reorderedMembers = {
      modelType: 'Property', idShort: 'reading', valueType: 'xs:double', value: '21',
      semanticId: { keys: [{ value: 'urn:a', type: 'GlobalReference' }, { value: 'urn:b', type: 'GlobalReference' }], type: 'ExternalReference' },
    }
    const swappedKeys = {
      modelType: 'Property', idShort: 'reading', valueType: 'xs:double', value: '22',
      semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'urn:b' }, { type: 'GlobalReference', value: 'urn:a' }] },
    }
    expect(operationRecordTable(records([[first], [reorderedMembers]]))?.items).toHaveLength(2)
    expect(operationRecordTable(records([[first], [swappedKeys]]))).toBeUndefined()
  })

  it('rejects impossible calendar dates in time filters while accepting leap-year Feb 29', () => {
    const column = { key: 'field:time', title: 'time', valueType: 'xs:dateTime' }
    const marchRow = { 'record': 'R1', 'field:time': '2026-03-01T00:00:00Z' }
    const leapRow = { 'record': 'R2', 'field:time': '2024-02-29T00:00:00Z' }
    expect(recordFilterError({ key: column.key, operator: 'eq', value: '2026-02-29T00:00:00Z' }, [column])).toBeTruthy()
    expect(filterRecordRows([marchRow], [column], '', [{ key: column.key, operator: 'eq', value: '2026-02-29T00:00:00Z' }])).toHaveLength(0)
    expect(recordFilterError({ key: column.key, operator: 'eq', value: '2024-02-29T00:00:00Z' }, [column])).toBe('')
    expect(filterRecordRows([leapRow], [column], '', [{ key: column.key, operator: 'eq', value: '2024-02-29T00:00:00Z' }])).toHaveLength(1)
  })

  it('preserves full xs:decimal precision when filtering and sorting', () => {
    const column = { key: 'field:val', title: 'val', valueType: 'xs:decimal' }
    const rows = [
      { 'record': 'R1', 'field:val': '1.0000000000000001' },
      { 'record': 'R2', 'field:val': '1.0000000000000000' },
      { 'record': 'R3', 'field:val': '-0.50' },
      { 'record': 'R4', 'field:val': '-0.5000000000000001' },
    ]
    expect(filterRecordRows(rows, [column], '', [{ key: column.key, operator: 'eq', value: '1' }]).map(r => r.record)).toEqual(['R2'])
    expect(filterRecordRows(rows, [column], '', [{ key: column.key, operator: 'gt', value: '1' }]).map(r => r.record)).toEqual(['R1'])
    expect(sortRecordRows(rows, [column], [{ key: column.key, order: 'asc' }]).map(r => r.record)).toEqual(['R4', 'R3', 'R2', 'R1'])
  })
})
