// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { DisplayOffset, RangePoint } from '@/components/SubmodelElements/DateTimeRange/dateTimeRange'
import type { QuickRange } from '@/components/SubmodelElements/DateTimeRange/fixedOffsetRange'
import { defineStore } from 'pinia'
import { useOperationResultStore } from '@/store/OperationResultStore'

export type DateTimeRangeDraftMode = 'valid' | 'cleared' | 'editing'

export type DateTimeRangeRollback = {
  start: string
  end: string
  offset: DisplayOffset
  preset: QuickRange
}

export type DateTimeRangeEditState = {
  start: RangePoint
  end: RangePoint
  offset: DisplayOffset
  preset: QuickRange
  rollback: DateTimeRangeRollback | null
}

export type DateTimeRangeDraft = {
  min: string | null
  max: string | null
  incomplete: boolean
  mode?: DateTimeRangeDraftMode
  definitionId?: string
  editState?: DateTimeRangeEditState
}

/**
 * Session-only store for transient Operation input selections.
 *
 * Operation input parameters (e.g. a `Timespan` range) only control a single invocation and are
 * intentionally NOT persisted to the repository. This store keeps each argument's bounds, validity
 * mode, in-progress edit state (for Auto Sync survival) and definition fingerprint so reordered or
 * redefined arguments never inherit another argument's draft. State is lost on reload by design.
 */
export const useOperationInputStore = defineStore('operationInputStore', () => {
  const drafts = ref<Record<string, DateTimeRangeDraft>>({})

  // Reset alongside results, before a mounted Operation restores its input values.
  const results = useOperationResultStore()
  watch(() => results.sessionGeneration, () => {
    drafts.value = {}
  }, { flush: 'sync' })

  function draftFor (key: string, expectedDefinitionId?: string): DateTimeRangeDraft | undefined {
    const draft = drafts.value[key]
    if (!draft) {
      return undefined
    }
    if (expectedDefinitionId !== undefined && draft.definitionId !== undefined && draft.definitionId !== expectedDefinitionId) {
      return undefined
    }
    return draft
  }

  function setDraft (key: string, draft: DateTimeRangeDraft) {
    drafts.value = {
      ...drafts.value,
      [key]: {
        ...draft,
        editState: draft.editState
          ? {
              ...draft.editState,
              start: { ...draft.editState.start },
              end: { ...draft.editState.end },
              rollback: draft.editState.rollback ? { ...draft.editState.rollback } : null,
            }
          : undefined,
      },
    }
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
