// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveTimeRange } from '@/components/Plugins/Submodels/TimeSeries/timeRange'
import { useReadRecordsClient } from '@/composables/Client/ReadRecordsClient'

const mocks = vi.hoisted(() => ({ postRequest: vi.fn() }))
vi.mock('@/composables/RequestHandling', () => ({ useRequestHandling: () => mocks }))
const range = resolveTimeRange({ mode: 'absolute', start: '2026-11-24T09:00:00Z', stop: '2026-11-24T10:00:00Z' })

describe('ReadRecordsClient', () => {
  beforeEach(() => mocks.postRequest.mockReset())

  it('submits a Timespan Range and converts successful records', async () => {
    mocks.postRequest.mockResolvedValue({ success: true, data: { executionState: 'Completed', success: true, outputArguments: [
      { value: { idShort: 'Records', value: JSON.stringify([{ time: range.start, rpm: 42 }]) } },
    ] } })
    expect(await useReadRecordsClient().fetchRecords('/operation', range, ['rpm'])).toEqual([[{ time: range.start, value: 42 }]])
    expect(mocks.postRequest.mock.calls[0][0]).toBe('/operation/invoke')
    const args = JSON.parse(mocks.postRequest.mock.calls[0][1]).inputArguments
    expect(args.map((argument: { value: { idShort: string } }) => argument.value.idShort)).toEqual(['Timespan', 'Fields'])
    expect(args[0].value.max).toBe('2026-11-24T09:59:59.999Z')
  })

  it('does not parse an unsuccessful HTTP result', async () => {
    mocks.postRequest.mockResolvedValue({ success: false })
    expect(await useReadRecordsClient().fetchRecords('/operation', range, ['rpm'])).toBeUndefined()
  })

  it('propagates malformed successful payloads to the caller', async () => {
    mocks.postRequest.mockResolvedValue({ success: true, data: { executionState: 'Completed', success: true, outputArguments: [] } })
    await expect(useReadRecordsClient().fetchRecords('/operation', range, ['rpm'])).rejects.toThrow('invalid Records')
  })
})
