// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { isUnselectedTime } from './fixedOffsetRange'

export const TIMESPAN_SEMANTIC_ID = 'https://admin-shell.io/idta/TimeSeries/Timespan/1/1'

export function isTimespanRange (element: any): boolean {
  return element?.modelType === 'Range' && element.valueType === 'xs:dateTime'
    && element.semanticId?.keys?.some((key: any) => key.value === TIMESPAN_SEMANTIC_ID) === true
}

// Placeholder bounds (0001/9999, with or without fractions) mean "nothing selected".
export function timespanHasBounds (element: any): boolean {
  return isTimespanRange(element) && typeof element.min === 'string' && typeof element.max === 'string'
    && !isUnselectedTime(element.min, 'start') && !isUnselectedTime(element.max, 'end')
    && Number.isFinite(Date.parse(element.min)) && Number.isFinite(Date.parse(element.max))
    && Date.parse(element.min) <= Date.parse(element.max)
}
