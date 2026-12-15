// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { defineStore } from 'pinia'

export type TimespanDraft = { min: string | null, max: string | null, incomplete: boolean }

/**
 * Session-only store for transient Operation input selections.
 *
 * Operation input parameters (e.g. a `Timespan` range) only control a single invocation and are
 * intentionally NOT persisted to the repository. This store keeps each argument's current bounds
 * together with whether its picker draft is incomplete, so a refreshed Operation and the read-only
 * Range detail view agree with what was chosen. State is lost on reload by design.
 *
 * Entries are keyed by the operation-owned node path
 * (`${operationPath}#/inputVariables/<i>/value`), which both the Operation view and the detail
 * view derive identically.
 */
export const useOperationInputStore = defineStore('operationInputStore', () => {
  // States
  const drafts = ref<Record<string, TimespanDraft>>({})

  // Getters
  function draftFor (key: string): TimespanDraft | undefined {
    return drafts.value[key]
  }

  // Actions
  function setDraft (key: string, draft: TimespanDraft) {
    drafts.value = { ...drafts.value, [key]: { ...draft } }
  }
  function clearDraft (key: string) {
    if (!(key in drafts.value)) {
      return
    }
    const { [key]: _removed, ...rest } = drafts.value
    drafts.value = rest
  }

  return {
    draftFor,
    setDraft,
    clearDraft,
  }
})
