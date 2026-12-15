// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { TIMESPAN_SEMANTIC_ID, timespanHasBounds } from '@/components/Plugins/Submodels/TimeSeries/timespan'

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
  ])('treats placeholder bound %s → %s as unselected', (min, max) => {
    expect(timespanHasBounds(range(min, max))).toBe(false)
  })

  it('rejects missing, reversed and non-Timespan ranges', () => {
    expect(timespanHasBounds(range(null, '2026-11-24T11:00:00Z'))).toBe(false)
    expect(timespanHasBounds(range('2026-11-25T00:00:00Z', '2026-11-24T00:00:00Z'))).toBe(false)
    expect(timespanHasBounds({ ...range('2026-11-24T09:00:00Z', '2026-11-24T11:00:00Z'), semanticId: undefined })).toBe(false)
  })
})
