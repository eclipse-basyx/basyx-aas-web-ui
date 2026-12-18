// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export type HourFormat = '12' | '24'
export type TimePoint = { date: string, hour: string, minute: string, second: string, millisecond: string, period: string }
export type RecordRange = { start: string, end: string }
export type QuickRange = 'Today' | 'Yesterday' | 'Last 24 hours' | 'Last 7 days' | 'Last 30 days' | 'This month' | 'Last month' | 'Custom range'

export const QUICK_RANGES: QuickRange[] = ['Today', 'Yesterday', 'Last 24 hours', 'Last 7 days', 'Last 30 days', 'This month', 'Last month', 'Custom range']
export const DEFAULT_START_TIME = '0001-01-01T00:00:00.000Z'
export const DEFAULT_END_TIME = '9999-12-31T23:59:59.999Z'

const PLACEHOLDER_START_UTC = '0001-01-01T00:00:00.000Z'
const PLACEHOLDER_END_UTC_ZERO = '9999-12-31T23:59:59.000Z'
const PLACEHOLDER_END_UTC_MAX = '9999-12-31T23:59:59.999Z'

// Strictly validates RFC 3339 / xs:dateTime strings with explicit timezone (Z or ±HH:MM),
// rejecting impossible calendar dates like 2026-02-29 that Date.parse would silently normalize.
export function parseTimestamp (value: unknown): Date | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|([+-])(\d{2}):(\d{2}))$/.exec(trimmed)
  if (!match) {
    return null
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6])
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null
  }
  if (match[7]) {
    const offsetHour = Number(match[8])
    const offsetMinute = Number(match[9])
    if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute > 0)) {
      return null
    }
  }
  const calendar = new Date(0)
  calendar.setUTCFullYear(year, month - 1, day)
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) {
    return null
  }
  const parsed = new Date(trimmed)
  return Number.isFinite(parsed.getTime()) ? parsed : null
}

// JS Date truncates fractional seconds after three digits.
export function subMillisecondDigits (value: unknown): string {
  return typeof value === 'string' ? /\.\d{3}(\d+)/.exec(value)?.[1] ?? '' : ''
}

export function orderedBounds (start: unknown, end: unknown, differenceMs: number): boolean {
  if (differenceMs !== 0) {
    return differenceMs < 0
  }
  return subMillisecondDigits(start).replace(/0+$/, '') <= subMillisecondDigits(end).replace(/0+$/, '')
}

// AAS repositories can normalize xs:dateTime defaults by omitting fractions or using +00:00.
// Compare the normalized UTC instant so Z, fractional Z and +00:00 behave identically.
export function isUnselectedTime (value: unknown, endpoint: 'start' | 'end'): boolean {
  const parsed = parseTimestamp(value)
  if (!parsed) {
    return false
  }
  const iso = parsed.toISOString()
  const tail = subMillisecondDigits(value).replace(/0+$/, '')
  if (endpoint === 'start') {
    return iso === PLACEHOLDER_START_UTC && !tail
  }
  // Repositories can use a maximum fraction at microsecond or nanosecond precision.
  return (iso === PLACEHOLDER_END_UTC_ZERO && !tail) || (iso === PLACEHOLDER_END_UTC_MAX && /^9*$/.test(tail))
}

export function offsetLabel (minutes: number): string {
  const absolute = Math.abs(minutes)
  return `UTC${minutes < 0 ? '-' : '+'}${String(Math.floor(absolute / 60)).padStart(2, '0')}:${String(absolute % 60).padStart(2, '0')}`
}

export function validOffset (minutes: number): boolean {
  return Number.isInteger(minutes) && minutes >= -720 && minutes <= 840 && minutes % 15 === 0
}

export function emptyTimePoint (end = false, hourFormat: HourFormat = '12'): TimePoint {
  const hours = hourFormat === '24' ? ['00', '23'] : ['12', '11']
  const hour = hours[end ? 1 : 0]!
  return { date: '', hour, minute: end ? '59' : '00', second: end ? '59' : '00', millisecond: end ? '999' : '000', period: end ? 'PM' : 'AM' }
}

export function parseDateInput (value: string): string | null {
  let key = value.trim()
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
  const match = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),?\s+(\d{4})$/i.exec(key)
  if (match) {
    key = `${match[3]}-${String(months.indexOf(match[1]!.toLowerCase()) + 1).padStart(2, '0')}-${match[2]!.padStart(2, '0')}`
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return null
  }
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(0)
  date.setUTCFullYear(year!, month! - 1, day!)
  date.setUTCHours(0, 0, 0, 0)
  return year! >= 1 && date.toISOString().slice(0, 10) === key ? key : null
}

export function formatRangeDate (value: string, year = true): string {
  const key = parseDateInput(value)
  if (!key) {
    return value
  }
  if (key.startsWith('0')) {
    return key
  }
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) }).format(new Date(`${key}T00:00:00Z`))
}

export function pointError (point: TimePoint, hourFormat: HourFormat = '12'): string | null {
  if (!parseDateInput(point.date)) {
    return 'Enter a valid date, such as Nov 19, 2026 or 2026-11-19.'
  }
  for (const [field, min, max, digits] of [['hour', hourFormat === '24' ? 0 : 1, hourFormat === '24' ? 23 : 12, 2], ['minute', 0, 59, 2], ['second', 0, 59, 2], ['millisecond', 0, 999, 3]] as const) {
    const value = point[field]
    if (!/^\d+$/.test(value) || value.length > digits || Number(value) < min || Number(value) > max) {
      return `Enter a valid ${field} (${min}–${max}).`
    }
  }
  return hourFormat === '24' || ['AM', 'PM'].includes(point.period.toUpperCase()) ? null : 'Select AM or PM.'
}

export function pointToUtc (point: TimePoint, offset: number, hourFormat: HourFormat = '12'): string {
  const error = pointError(point, hourFormat)
  if (error || !validOffset(offset)) {
    throw new RangeError(error || 'Select a valid fixed offset.')
  }
  const [year, month, day] = parseDateInput(point.date)!.split('-').map(Number)
  const date = new Date(0)
  date.setUTCFullYear(year!, month! - 1, day!)
  const hour = hourFormat === '24' ? Number(point.hour) : Number(point.hour) % 12 + (point.period.toUpperCase() === 'PM' ? 12 : 0)
  date.setUTCHours(hour, Number(point.minute), Number(point.second), Number(point.millisecond))
  const utc = new Date(date.getTime() - offset * 60_000).toISOString()
  if (!/^\d{4}-/.test(utc) || utc.startsWith('0000-')) {
    throw new RangeError('The UTC timestamp must fall within years 0001–9999.')
  }
  return utc
}

export function pointFromUtc (value: string, offset: number, hourFormat: HourFormat = '12'): TimePoint {
  const parsed = parseTimestamp(value)
  if (!parsed || !validOffset(offset)) {
    throw new RangeError('Enter a valid timestamp and fixed offset.')
  }
  const date = new Date(parsed.getTime() + offset * 60_000)
  const hour = date.getUTCHours()
  return { date: date.toISOString().slice(0, 10), hour: String(hourFormat === '24' ? hour : hour % 12 || 12).padStart(2, '0'), minute: String(date.getUTCMinutes()).padStart(2, '0'), second: String(date.getUTCSeconds()).padStart(2, '0'), millisecond: String(date.getUTCMilliseconds()).padStart(3, '0'), period: hour < 12 ? 'AM' : 'PM' }
}

export function convertPointHourFormat (point: TimePoint, from: HourFormat, to: HourFormat): TimePoint {
  if (from === to) {
    return { ...point }
  }
  const hour = Number(point.hour)
  const validHour = /^\d{1,2}$/.test(point.hour) && hour >= (from === '24' ? 0 : 1) && hour <= (from === '24' ? 23 : 12)
  if (!validHour || (from === '12' && !['AM', 'PM'].includes(point.period.toUpperCase()))) {
    return { ...point }
  }
  const hour24 = from === '24' ? hour : hour % 12 + (point.period.toUpperCase() === 'PM' ? 12 : 0)
  return { ...point, hour: String(to === '24' ? hour24 : hour24 % 12 || 12).padStart(2, '0'), period: hour24 < 12 ? 'AM' : 'PM' }
}

export function normalizeRecordRange (first: string, second: string): RecordRange {
  return Date.parse(first) <= Date.parse(second) ? { start: first, end: second } : { start: second, end: first }
}

export function recordRangeValid (start: unknown, end: unknown): boolean {
  const startDate = parseTimestamp(start)
  const endDate = parseTimestamp(end)
  return startDate !== null && endDate !== null
    && !isUnselectedTime(start, 'start') && !isUnselectedTime(end, 'end')
    && orderedBounds(start, end, startDate.getTime() - endDate.getTime())
}

export function formatRangeTimestamp (value: string, offset: number, hourFormat: HourFormat = '24'): string {
  const point = pointFromUtc(value, offset, hourFormat)
  const hour = Number(point.hour)
  return `${formatRangeDate(point.date)}, ${String(hour).padStart(2, '0')}:${point.minute}:${point.second}.${point.millisecond}${hourFormat === '12' ? ' ' + point.period : ''}`
}

export function rangeDuration (milliseconds: number): string {
  let remaining = Math.max(0, milliseconds)
  const parts: string[] = []
  for (const [size, label] of [[86_400_000, 'day'], [3_600_000, 'hour'], [60_000, 'minute'], [1000, 'second'], [1, 'ms']] as const) {
    const value = Math.floor(remaining / size)
    remaining %= size
    if (value) {
      parts.push(`${value} ${label}${label === 'ms' || value === 1 ? '' : 's'}`)
    }
  }
  return parts.slice(0, 2).join(' ') || '0 seconds'
}

export function quickRecordRange (preset: QuickRange, offset: number, now = new Date()): RecordRange | null {
  if (preset === 'Custom range') {
    return null
  }
  if (!validOffset(offset) || !Number.isFinite(now.getTime())) {
    throw new RangeError('Select a valid fixed offset and date.')
  }
  const local = new Date(now.getTime() + offset * 60_000)
  const midnight = new Date(local)
  midnight.setUTCHours(0, 0, 0, 0)
  let start = midnight.getTime() - offset * 60_000
  let end = now.getTime()
  if (preset === 'Yesterday') {
    end = start - 1
    midnight.setUTCDate(midnight.getUTCDate() - 1)
    start = midnight.getTime() - offset * 60_000
  } else if (preset.startsWith('Last ') && preset !== 'Last month') {
    const days = preset === 'Last 24 hours' ? 1 : (preset === 'Last 7 days' ? 7 : 30)
    start = end - days * 86_400_000
  } else if (preset === 'This month' || preset === 'Last month') {
    midnight.setUTCDate(1)
    if (preset === 'Last month') {
      end = midnight.getTime() - offset * 60_000 - 1
      midnight.setUTCMonth(midnight.getUTCMonth() - 1)
    }
    start = midnight.getTime() - offset * 60_000
  }
  return { start: new Date(start).toISOString(), end: new Date(end).toISOString() }
}

export function calendarDateKey (date: Date): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function parseCalendarDate (value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null
  }
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(0)
  date.setFullYear(year!, month! - 1, day!)
  date.setHours(0, 0, 0, 0)
  return calendarDateKey(date) === value ? date : null
}
