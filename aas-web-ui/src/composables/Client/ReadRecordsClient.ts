// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { ResolvedTimeRange } from '@/components/Plugins/Submodels/TimeSeries/timeRange'
import { readRecordsDatasets, readRecordsRequest } from '@/components/Plugins/Submodels/TimeSeries/readRecords'
import { useRequestHandling } from '@/composables/RequestHandling'

export function useReadRecordsClient () {
  const { postRequest } = useRequestHandling()

  async function fetchRecords (operationPath: string, range: ResolvedTimeRange, fields: string[]) {
    const headers = new Headers({ 'Content-Type': 'application/json', 'Accept': 'application/json' })
    const response = await postRequest(`${operationPath}/invoke`, readRecordsRequest(range, fields), headers, 'reading time-series records', false)
    return response.success ? readRecordsDatasets(response.data, fields) : undefined
  }

  return { fetchRecords }
}
