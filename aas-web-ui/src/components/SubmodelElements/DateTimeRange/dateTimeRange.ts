// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { isUnselectedTime, orderedBounds, parseTimestamp, recordRangeValid, subMillisecondDigits, validOffset } from './fixedOffsetRange'

export type Endpoint = 'start' | 'end'
export type DisplayOffset = number | 'none' | 'mixed'
export type RangePoint = { date: string, time: string, original?: string }

export function hasZone (value: string): boolean {
  return /(?:Z|[+-]\d\d:\d\d)$/.test(value)
}

// Treat a floating date-time as wall time. Never let Date.parse apply the browser's zone.
export function parseBound (value: string): Date | null {
  if (typeof value !== 'string') {
    return null
  }
  return parseTimestamp(hasZone(value) ? value : value + 'Z')
}

export function validDateTimeRange (start: string, end: string, timespan: boolean): boolean {
  if (timespan) {
    return recordRangeValid(start, end)
  }
  const min = start ? parseBound(start) : null
  const max = end ? parseBound(end) : null
  if ((start && !min) || (end && !max)) {
    return false
  }
  if (!min || !max) {
    return true
  }
  // With only one known timezone, reject a reversal only if no legal offset could order the pair.
  const allowance = hasZone(start) === hasZone(end) ? 0 : 14 * 60 * 60 * 1000
  return orderedBounds(start, end, min.getTime() - max.getTime() - allowance)
}

export function displayOffset (start: string, end: string, fallback: number, timespan: boolean): DisplayOffset {
  const values = [start, end].filter(Boolean)
  if (!timespan && values.some(value => !hasZone(value))) {
    return values.some(value => hasZone(value)) ? 'mixed' : 'none'
  }
  const offset = validOffset(fallback) ? fallback : 0
  if (timespan && (isUnselectedTime(start, 'start') || isUnselectedTime(end, 'end'))) {
    return offset
  }
  if (fitsOffset(values, offset)) {
    return offset
  }
  return fitsOffset(values, 0) ? 0 : 'mixed'
}

// The calendar supports four-digit years. Keep the original wall times for extreme dates.
export function fitsOffset (values: string[], offset: number): boolean {
  return values.every(value => {
    const date = parseBound(value)
    if (!date) {
      return true
    }
    const year = new Date(date.getTime() + offset * 60_000).getUTCFullYear()
    return year >= 1 && year <= 9999
  })
}

export function blankPoint (endpoint: Endpoint): RangePoint {
  return { date: '', time: endpoint === 'start' ? '000000000' : '235959999' }
}

export function displayPoint (raw: string, endpoint: Endpoint, offset: DisplayOffset): RangePoint {
  if (!raw) {
    return blankPoint(endpoint)
  }
  const timestamp = parseBound(raw)
  if (!timestamp) {
    const day = raw.split('T', 1)[0]!
    return { date: day, time: '' }
  }
  if (offset === 'mixed') {
    const digits = raw.slice(11).replace(/(?:Z|[+-]\d\d:\d\d)$/, '').replace(/\D/g, '')
    return { date: raw.slice(0, 10), time: digits.padEnd(9, '0').slice(0, 9), original: raw }
  }
  const minutes = typeof offset === 'number' ? offset : 0
  const iso = new Date(timestamp.getTime() + minutes * 60_000).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 23).replace(/\D/g, ''), original: raw }
}

export function formatTime (digits: string): string {
  return digits.slice(0, 2) + ':' + digits.slice(2, 4) + ':' + digits.slice(4, 6) + '.' + digits.slice(6)
}

export function validTime (digits: string): boolean {
  return /^(?:[01]\d|2[0-3])[0-5]\d[0-5]\d{4}$/.test(digits)
}

// Changing the offset alone must preserve precision beyond the mask's milliseconds.
export function withOffset (point: RangePoint, prior: string, endpoint: Endpoint, offset: number | 'none'): RangePoint {
  if (typeof offset === 'number' && hasZone(prior) && parseBound(prior)) {
    return displayPoint(prior, endpoint, offset)
  }
  const wallTime = { date: point.date, time: point.time }
  const tail = subMillisecondDigits(prior)
  if (!tail) {
    return wallTime
  }
  const original = serializePoint(wallTime, offset).replace(/Z?$/, match => tail + match)
  return { ...wallTime, original }
}

export function serializePoint (point: RangePoint, offset: DisplayOffset): string {
  if (!point.date) {
    return ''
  }
  if (point.original) {
    return point.original
  }
  const value = point.date + 'T' + formatTime(point.time)
  if (offset === 'none') {
    return value
  }
  if (offset === 'mixed') {
    return ''
  }
  const date = parseTimestamp(value + 'Z')
  return date ? new Date(date.getTime() - offset * 60_000).toISOString() : ''
}
