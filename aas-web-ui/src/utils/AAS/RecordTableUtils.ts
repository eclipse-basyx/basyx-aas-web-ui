// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export interface RecordColumn {
  key: string
  title: string
  valueType?: string
  unit?: string
}

export type RecordRow = Record<string, string>
export type RecordOperator = 'contains' | 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte'
export interface RecordFilter {
  key: string
  operator: RecordOperator
  value: string
}
export interface RecordSort {
  key: string
  order?: 'asc' | 'desc' | boolean
}

type ParsedDecimal = {
  digits: bigint
  scale: number
}

type ComparableValue = string | number | bigint | ParsedDecimal

const integerTypes = new Set(['integer', 'int', 'long', 'short', 'byte', 'nonNegativeInteger', 'positiveInteger', 'nonPositiveInteger', 'negativeInteger', 'unsignedLong', 'unsignedInt', 'unsignedShort', 'unsignedByte'])

export function recordColumnKind (column: RecordColumn): 'number' | 'time' | 'text' {
  const type = column.valueType?.replace('xs:', '') ?? ''
  if (integerTypes.has(type) || ['decimal', 'double', 'float'].includes(type)) {
    return 'number'
  }
  if (['dateTime', 'dateTimeStamp'].includes(type)) {
    return 'time'
  }
  return 'text'
}

export function parseStrictDateTime (value: string): number | undefined {
  const trimmed = value.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|([+-])(\d{2}):(\d{2}))$/.exec(trimmed)
  if (!match) {
    return
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6])
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return
  }
  if (match[7]) {
    const offsetHour = Number(match[8])
    const offsetMinute = Number(match[9])
    if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute > 0)) {
      return
    }
  }
  const calendar = new Date(0)
  calendar.setUTCFullYear(year, month - 1, day)
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) {
    return
  }
  const timestamp = Date.parse(trimmed)
  return Number.isFinite(timestamp) ? timestamp : undefined
}

function parseDecimal (value: string): ParsedDecimal | undefined {
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(value.trim())
  if (!match) {
    return
  }
  const negative = match[1] === '-'
  const integerPart = match[2] ?? '0'
  const fractionPart = (match[3] ?? match[4] ?? '').replace(/0+$/, '')
  const magnitude = BigInt(`${integerPart}${fractionPart}`)
  return {
    digits: negative && magnitude !== 0n ? -magnitude : magnitude,
    scale: fractionPart.length,
  }
}

function isParsedDecimal (value: ComparableValue): value is ParsedDecimal {
  return typeof value === 'object' && value !== null && 'digits' in value && 'scale' in value
}

function compareParsedValues (left: ComparableValue, right: ComparableValue): number {
  if (typeof left === 'string' && typeof right === 'string') {
    return left.localeCompare(right, undefined, { numeric: true })
  }
  if (isParsedDecimal(left) && isParsedDecimal(right)) {
    const maxScale = Math.max(left.scale, right.scale)
    const a = left.digits * (10n ** BigInt(maxScale - left.scale))
    const b = right.digits * (10n ** BigInt(maxScale - right.scale))
    return a < b ? -1 : (a > b ? 1 : 0)
  }
  if (left === right) {
    return 0
  }
  return (left as number | bigint) < (right as number | bigint) ? -1 : 1
}

function comparable (value: string | undefined, column: RecordColumn): ComparableValue | undefined {
  if (value == null) {
    return
  }
  const kind = recordColumnKind(column)
  if (kind === 'text') {
    return value.toLocaleLowerCase()
  }
  if (!value.trim()) {
    return
  }
  if (kind === 'time') {
    return parseStrictDateTime(value)
  }
  const type = column.valueType?.replace('xs:', '') ?? ''
  if (integerTypes.has(type)) {
    return /^[+-]?\d+$/.test(value.trim()) ? BigInt(value.trim()) : undefined
  }
  if (type === 'decimal') {
    return parseDecimal(value)
  }
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

export function recordFilterError (filter: RecordFilter, columns: RecordColumn[]): string {
  const column = columns.find(column => column.key === filter.key)
  if (!column) {
    return 'Select a column.'
  }
  if (!filter.value.trim()) {
    return 'Enter a value.'
  }
  if (recordColumnKind(column) === 'time' && !/(?:Z|[+-]\d{2}:\d{2})$/.test(filter.value.trim())) {
    return 'Include Z or an explicit timezone offset.'
  }
  if (filter.operator !== 'contains' && comparable(filter.value, column) === undefined) {
    return recordColumnKind(column) === 'time' ? 'Enter a valid date-time with timezone.' : 'Enter a valid number for this column.'
  }
  return ''
}

export function filterRecordRows (rows: RecordRow[], columns: RecordColumn[], search: string, filters: RecordFilter[]): RecordRow[] {
  const query = search.trim().toLocaleLowerCase()
  return rows.filter(row => (!query || columns.some(column => (row[column.key] ?? '').toLocaleLowerCase().includes(query)))
    && filters.every(filter => {
      const column = columns.find(column => column.key === filter.key)
      if (!column || recordFilterError(filter, columns)) {
        return false
      }
      const raw = row[filter.key]
      if (raw == null) {
        return false
      }
      if (filter.operator === 'contains') {
        return raw.toLocaleLowerCase().includes(filter.value.toLocaleLowerCase())
      }
      const left = comparable(raw, column)
      const right = comparable(filter.value, column)
      if (left === undefined || right === undefined) {
        return false
      }
      let comparison: number
      if (typeof left === 'string' && typeof right === 'string') {
        comparison = left === right ? 0 : (left < right ? -1 : 1)
      } else {
        comparison = compareParsedValues(left, right)
      }
      switch (filter.operator) {
        case 'eq': { return comparison === 0 }
        case 'ne': { return comparison !== 0 }
        case 'gt': { return comparison > 0 }
        case 'gte': { return comparison >= 0 }
        case 'lt': { return comparison < 0 }
        case 'lte': { return comparison <= 0 }
        default: { return false }
      }
    }))
}

export function sortRecordRows (rows: RecordRow[], columns: RecordColumn[], sort: RecordSort[]): RecordRow[] {
  return rows.toSorted((left, right) => {
    for (const rule of sort) {
      const column = columns.find(column => column.key === rule.key)
      if (!column) {
        continue
      }
      const a = comparable(left[rule.key], column)
      const b = comparable(right[rule.key], column)
      if (a === undefined || b === undefined) {
        if (a !== b) {
          return a === undefined ? 1 : -1
        }
        continue
      }
      const comparison = compareParsedValues(a, b)
      if (comparison) {
        return rule.order === 'desc' ? -comparison : comparison
      }
    }
    return 0
  })
}

function csvCell (value: string, numeric = false): string {
  // Escape spreadsheet formulas in text cells, while preserving negative numbers.
  const safe = !numeric && /^\s*[=+@\-\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replaceAll('"', '""')}"`
}

export function recordsCsv (rows: RecordRow[], columns: RecordColumn[], includeHeaders: boolean): string {
  const lines: string[] = []
  if (includeHeaders) {
    lines.push(columns.map(column => csvCell(`${column.title}${column.unit ? ` [${column.unit}]` : ''}`)).join(','))
  }
  for (const row of rows) {
    lines.push(columns.map(column => {
      const value = row[column.key] ?? ''
      return csvCell(value, recordColumnKind(column) === 'number' && comparable(value, column) !== undefined)
    }).join(','))
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`
}
