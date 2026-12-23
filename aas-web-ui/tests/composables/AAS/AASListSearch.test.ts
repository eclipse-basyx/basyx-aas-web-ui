// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { UseAASListSearchOptions } from '@/composables/AAS/AASListSearch'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { useAASListSearch } from '@/composables/AAS/AASListSearch'

vi.mock('@/composables/AAS/ReferableUtils', () => ({
  useReferableUtils: () => ({
    nameToDisplay: (referable: any) => referable?.idShort || '',
    descriptionToDisplay: () => '',
  }),
}))

function aas (id: string): any {
  return { id, idShort: id.split(':').at(-1) }
}

function setup (overrides: Partial<UseAASListSearchOptions> = {}) {
  const selectedAas = ref<any>(null)
  const queryAvailable = ref(false)
  const options: UseAASListSearchOptions = {
    fetchPage: vi.fn(async () => ({ items: [aas('urn:aas:beta'), aas('urn:aas:alpha')], hasMore: false })),
    fetchQueryPage: vi.fn(async () => ({ items: [aas('urn:aas:gamma')], hasMore: false, success: true })),
    queryTarget: 'aas-repository',
    queryAvailable,
    infrastructureTemplate: 'full',
    selectedAas,
    ...overrides,
  }
  let list!: ReturnType<typeof useAASListSearch>
  const wrapper = mount(defineComponent({
    setup () {
      list = useAASListSearch(options)
      return () => null
    },
  }))
  return { list, options, selectedAas, queryAvailable, wrapper }
}

function ids (items: any[]): string[] {
  return items.map(item => item.id)
}

describe('useAASListSearch', () => {
  it('loads the AAS sorted by ID, with the additional list item fields', async () => {
    const { list } = setup({ listItemFields: item => ({ aas: item }) })

    await list.loadFirstPage()

    expect(ids(list.aasList.value)).toEqual(['urn:aas:alpha', 'urn:aas:beta'])
    expect(list.aasList.value[0].aas).toEqual(aas('urn:aas:alpha'))
    expect(list.aasList.value[0].idShortLower).toBe('alpha')
  })

  it('filters the loaded AAS without query support and pins the selected AAS', async () => {
    const { list, options, selectedAas } = setup()
    await list.loadFirstPage()
    selectedAas.value = list.aasList.value[1]
    await nextTick()

    expect(await list.executeSearchExpression('alpha')).toBe(true)

    expect(list.searchValue.value).toBe('alpha')
    expect(ids(list.aasList.value)).toEqual(['urn:aas:beta', 'urn:aas:alpha'])
    expect(list.isSelected(list.aasList.value[0])).toBe(true)
    expect(options.fetchQueryPage).not.toHaveBeenCalled()
  })

  it('pins the selected AAS itself over its loaded item by default', async () => {
    const { list, selectedAas } = setup()
    const selected = { ...aas('urn:aas:beta'), idShort: 'previous' }
    selectedAas.value = selected
    await nextTick()

    await list.loadFirstPage()

    expect(ids(list.aasList.value)).toEqual(['urn:aas:beta', 'urn:aas:alpha'])
    expect(list.aasList.value[0]).toStrictEqual(selected)
  })

  it('pins the item pinnedItem returns for the selected AAS and its loaded item', async () => {
    const { list, selectedAas } = setup({ pinnedItem: (selected, loadedItem) => loadedItem ?? { ...selected, pinned: true } })
    selectedAas.value = aas('urn:aas:elsewhere')
    await nextTick()

    await list.loadFirstPage()

    expect(ids(list.aasList.value)).toEqual(['urn:aas:elsewhere', 'urn:aas:alpha', 'urn:aas:beta'])
    expect(list.aasList.value[0].pinned).toBe(true)

    selectedAas.value = aas('urn:aas:beta')
    await nextTick()

    expect(list.aasList.value[0]).toBe(list.allLoadedAas.value[1])
  })

  it('runs the search as query with query support and shows its results', async () => {
    const { list, options, queryAvailable } = setup()
    queryAvailable.value = true
    await list.loadFirstPage()

    expect(await list.executeSearchExpression('gamma')).toBe(true)

    expect(options.fetchQueryPage).toHaveBeenCalledOnce()
    expect(list.querySearch.activeMode.value).toBe('quick')
    expect(ids(list.aasList.value)).toEqual(['urn:aas:gamma'])

    list.clearQueryResults()
    expect(list.querySearch.activeMode.value).toBeUndefined()
  })

  it('clears the search after an advanced query', async () => {
    const { list } = setup()
    list.searchValue.value = 'alpha'

    expect(await list.runAdvancedQuery({ $condition: { $boolean: true } } as any)).toBe(true)

    expect(list.searchValue.value).toBe('')
    expect(list.querySearch.activeMode.value).toBe('advanced')
    expect(ids(list.aasList.value)).toEqual(['urn:aas:gamma'])
  })

  it('drafts the current search as query, or an example query without a search', () => {
    const { list } = setup()

    const example = list.searchQueryDraft()
    list.searchValue.value = 'alpha'
    const draft = list.searchQueryDraft()

    expect(draft).not.toBe(example)
    expect(draft).toContain('alpha')
    list.resetAdvancedQueryDraft()
    expect(list.advancedQueryDraft.value).toBe(example)
  })

  it('stops the query search on unmount', async () => {
    const { list, wrapper } = setup()
    const invalidate = vi.spyOn(list.querySearch, 'invalidate')

    wrapper.unmount()
    await flushPromises()

    expect(invalidate).toHaveBeenCalledOnce()
  })

  it('stops the pending scroll to the selected AAS on unmount', async () => {
    const { list, selectedAas, wrapper } = setup()
    await list.loadFirstPage()
    vi.useFakeTimers()
    try {
      // No virtual scroll is rendered, so the scroll waits for it
      selectedAas.value = list.aasList.value[0]
      await nextTick()
      expect(vi.getTimerCount()).toBe(1)

      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('starts no scroll to the selected AAS when the first page arrives after unmount', async () => {
    let resolvePage!: (page: { items: any[], hasMore: boolean }) => void
    const { list, selectedAas, wrapper } = setup({
      fetchPage: vi.fn(() => new Promise<{ items: any[], hasMore: boolean }>(resolve => {
        resolvePage = resolve
      })),
    })
    selectedAas.value = aas('urn:aas:alpha')
    await nextTick()
    vi.useFakeTimers()
    try {
      const loading = list.loadFirstPage()
      wrapper.unmount()

      resolvePage({ items: [aas('urn:aas:alpha')], hasMore: false })
      await loading

      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('starts no scroll to the selected AAS after unmount', async () => {
    const { list, selectedAas, wrapper } = setup()
    await list.loadFirstPage()
    selectedAas.value = list.aasList.value[0]
    await nextTick()
    wrapper.unmount()
    vi.useFakeTimers()
    try {
      list.scrollToSelectedAas()

      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
