// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { defineStore } from 'pinia'

/**
 * Session-only store for transient Operation input selections.
 *
 * Operation input parameters (e.g. the ReadRecords `Timespan` range) only control a single
 * invocation and are intentionally NOT persisted to the repository. This store keeps the current
 * selection in memory so the read-only Timespan detail view can reflect what was chosen in the
 * ReadRecords picker. State is lost on reload by design.
 *
 * Entries are keyed by the operation-owned node path
 * (`${operationPath}#/inputVariables/<i>/value`), which both the Operation view and the detail
 * view derive identically.
 */
export const useOperationInputStore = defineStore('operationInputStore', () => {
  // States
  const ranges = ref<Record<string, { min: string, max: string }>>({})

  // Getters
  function rangeFor (key: string): { min: string, max: string } | undefined {
    return ranges.value[key]
  }

  // Actions
  function setRange (key: string, range: { min: string, max: string }) {
    ranges.value = { ...ranges.value, [key]: { min: range.min, max: range.max } }
  }
  function clearRange (key: string) {
    if (!(key in ranges.value)) {
      return
    }
    const { [key]: _removed, ...rest } = ranges.value
    ranges.value = rest
  }

  return {
    rangeFor,
    setRange,
    clearRange,
  }
})
