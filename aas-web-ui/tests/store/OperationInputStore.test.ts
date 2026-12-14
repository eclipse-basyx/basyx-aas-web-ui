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
  const range = { min: '2026-05-05T00:00:00.000Z', max: '2026-05-09T00:00:00.000Z' }

  it('returns undefined for an unknown key', () => {
    const store = useOperationInputStore()
    expect(store.rangeFor(key)).toBeUndefined()
  })

  it('stores and returns a range by key', () => {
    const store = useOperationInputStore()
    store.setRange(key, range)
    expect(store.rangeFor(key)).toEqual(range)
  })

  it('keeps entries isolated per key', () => {
    const store = useOperationInputStore()
    store.setRange(key, range)
    expect(store.rangeFor('/operations/other#/inputVariables/0/value')).toBeUndefined()
  })

  it('clears a stored range', () => {
    const store = useOperationInputStore()
    store.setRange(key, range)
    store.clearRange(key)
    expect(store.rangeFor(key)).toBeUndefined()
  })

  it('clearRange is a no-op for an unknown key', () => {
    const store = useOperationInputStore()
    store.setRange(key, range)
    store.clearRange('/operations/missing#/inputVariables/0/value')
    expect(store.rangeFor(key)).toEqual(range)
  })
})
