// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useOperationInputStore } from '@/store/OperationInputStore'

describe('OperationInputStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  const key = '/operations/op#/inputVariables/0/value'
  const range = { min: '2026-05-05T00:00:00.000Z', max: '2026-05-09T00:00:00.000Z', incomplete: false }

  it('returns undefined for an unknown key', () => {
    const store = useOperationInputStore()
    expect(store.draftFor(key)).toBeUndefined()
  })

  it('stores and returns a draft by key', () => {
    const store = useOperationInputStore()
    store.setDraft(key, range)
    expect(store.draftFor(key)).toEqual(range)
  })

  it('keeps incomplete drafts together with their missing bounds', () => {
    const store = useOperationInputStore()
    store.setDraft(key, { min: null, max: null, incomplete: true })
    expect(store.draftFor(key)).toEqual({ min: null, max: null, incomplete: true })
  })

  it('keeps entries isolated per key', () => {
    const store = useOperationInputStore()
    store.setDraft(key, range)
    expect(store.draftFor('/operations/other#/inputVariables/0/value')).toBeUndefined()
  })

  it('clears a stored draft', () => {
    const store = useOperationInputStore()
    store.setDraft(key, range)
    store.clearDraft(key)
    expect(store.draftFor(key)).toBeUndefined()
  })

  it('clearDraft is a no-op for an unknown key', () => {
    const store = useOperationInputStore()
    store.setDraft(key, range)
    store.clearDraft('/operations/missing#/inputVariables/0/value')
    expect(store.draftFor(key)).toEqual(range)
  })

  it('rejects a stored draft when the argument definition fingerprint changed', () => {
    const store = useOperationInputStore()
    store.setDraft(key, { ...range, definitionId: 'prior-def', mode: 'valid' })
    expect(store.draftFor(key, 'prior-def')?.min).toBe(range.min)
    expect(store.draftFor(key, 'current-def')).toBeUndefined()
  })
})
