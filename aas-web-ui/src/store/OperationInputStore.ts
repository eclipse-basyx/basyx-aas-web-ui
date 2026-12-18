// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { QuickRange, TimePoint } from '@/components/Plugins/Submodels/TimeSeries/fixedOffsetRange'
import { defineStore } from 'pinia'
import { useOperationResultStore } from '@/store/OperationResultStore'

export type TimespanDraftMode = 'valid' | 'cleared' | 'editing'

export type TimespanRollback = {
  start: string
  end: string
  offset: number
  preset: QuickRange
}

export type TimespanEditState = {
  start: TimePoint
  end: TimePoint
  offset: number
  preset: QuickRange
  startDateTouched: boolean
  endDateTouched: boolean
  startTimeTouched: boolean
  endTimeTouched: boolean
  rollback: TimespanRollback | null
}

export type TimespanDraft = {
  min: string | null
  max: string | null
  incomplete: boolean
  mode?: TimespanDraftMode
  definitionId?: string
  editState?: TimespanEditState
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
  const drafts = ref<Record<string, TimespanDraft>>({})

  // Reset alongside results, before a mounted Operation restores its input values.
  const results = useOperationResultStore()
  watch(() => results.sessionGeneration, () => {
    drafts.value = {}
  }, { flush: 'sync' })

  function draftFor (key: string, expectedDefinitionId?: string): TimespanDraft | undefined {
    const draft = drafts.value[key]
    if (!draft) {
      return undefined
    }
    if (expectedDefinitionId !== undefined && draft.definitionId !== undefined && draft.definitionId !== expectedDefinitionId) {
      return undefined
    }
    return draft
  }

  function setDraft (key: string, draft: TimespanDraft) {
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
