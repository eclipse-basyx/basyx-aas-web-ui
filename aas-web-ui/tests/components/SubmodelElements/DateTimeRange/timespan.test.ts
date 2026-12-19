// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { readablePrimaryColor, TIMESPAN_SEMANTIC_ID, timespanHasBounds } from '@/components/SubmodelElements/DateTimeRange/timespan'

function range (min: unknown, max: unknown) {
  return {
    modelType: 'Range', valueType: 'xs:dateTime', min, max,
    semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: TIMESPAN_SEMANTIC_ID }] },
  }
}

describe('timespanHasBounds', () => {
  it('accepts a real selected interval', () => {
    expect(timespanHasBounds(range('2026-11-24T09:00:00Z', '2026-11-24T11:00:00.999Z'))).toBe(true)
  })

  it.each([
    ['0001-01-01T00:00:00Z', '9999-12-31T23:59:59Z'],
    ['0001-01-01T00:00:00.000Z', '9999-12-31T23:59:59.999Z'],
    ['0001-01-01T00:00:00.000Z', '2026-11-24T11:00:00Z'],
    ['2026-11-24T09:00:00Z', '9999-12-31T23:59:59.999999Z'],
    ['0001-01-01T00:00:00+00:00', '9999-12-31T23:59:59+00:00'],
    ['0001-01-01T00:00:00+00:00', '2026-11-24T11:00:00Z'],
    ['2026-11-24T09:00:00Z', '9999-12-31T23:59:59+00:00'],
  ])('treats placeholder bound %s → %s as unselected', (min, max) => {
    expect(timespanHasBounds(range(min, max))).toBe(false)
  })

  it('rejects impossible calendar dates such as 2026-02-29 while accepting leap-year Feb 29', () => {
    expect(timespanHasBounds(range('2026-02-29T00:00:00Z', '2026-03-03T00:00:00Z'))).toBe(false)
    expect(timespanHasBounds(range('2024-02-29T00:00:00Z', '2024-03-03T00:00:00Z'))).toBe(true)
  })

  it('rejects missing, reversed and non-Timespan ranges', () => {
    expect(timespanHasBounds(range(null, '2026-11-24T11:00:00Z'))).toBe(false)
    expect(timespanHasBounds(range('2026-11-25T00:00:00Z', '2026-11-24T00:00:00Z'))).toBe(false)
    expect(timespanHasBounds({ ...range('2026-11-24T09:00:00Z', '2026-11-24T11:00:00Z'), semanticId: undefined })).toBe(false)
  })
})

describe('readablePrimaryColor', () => {
  it('keeps corporate design primaries unchanged when they already meet WCAG AA contrast', () => {
    expect(readablePrimaryColor('#C62828', false)).toBe('primary')
    expect(readablePrimaryColor('#2E7D32', false)).toBe('primary')
    expect(readablePrimaryColor('#F69222', true)).toBe('primary')
  })

  it('darkens overly bright light-theme primaries strictly within their own hue', () => {
    const adjustedCyan = readablePrimaryColor('#0cb2f0', false)
    expect(adjustedCyan).toMatch(/^#[0-9a-f]{6}$/i)
    expect(adjustedCyan).not.toBe('primary')
    // Bright red stays red (r > g and r > b), never falling back to a hardcoded blue.
    const adjustedRed = readablePrimaryColor('#FF3B30', false)
    expect(adjustedRed).toMatch(/^#[0-9a-f]{6}$/i)
    const r = Number.parseInt(adjustedRed.slice(1, 3), 16)
    const g = Number.parseInt(adjustedRed.slice(3, 5), 16)
    const b = Number.parseInt(adjustedRed.slice(5, 7), 16)
    expect(r).toBeGreaterThan(g * 2)
    expect(r).toBeGreaterThan(b * 2)
  })
})
