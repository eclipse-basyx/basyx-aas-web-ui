// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXEdcFailure } from '@/composables/Client/CatenaXEdcClient'
import type { EdcVirtualScroll } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPagedList'
import type { EdcListPage, EdcPageResult } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPaging'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { useEdcPagedList } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPagedList'

type Deferred = {
  promise: Promise<EdcPageResult<string>>
  resolve: (result: EdcPageResult<string>) => void
}

function deferred (): Deferred {
  let resolve!: (result: EdcPageResult<string>) => void
  const promise = new Promise<EdcPageResult<string>>(r => {
    resolve = r
  })
  return { promise, resolve }
}

const timeout: CatenaXEdcFailure = { success: false, status: 504, details: 'Gateway Timeout' }

// The scroll container of a `v-virtual-scroll` with the given visible height, jsdom has no layout
function virtualScrollOf (clientHeight: number): EdcVirtualScroll {
  const element = document.createElement('div')
  element.classList.add('v-virtual-scroll')
  Object.defineProperty(element, 'clientHeight', { value: clientHeight })
  return { $el: element } as unknown as EdcVirtualScroll
}

function mountPagedList (virtualScroll: EdcVirtualScroll | null = null) {
  const requests: Deferred[] = []
  const queryPage = vi.fn((_page: Omit<EdcListPage, 'search'>) => {
    const request = deferred()
    requests.push(request)
    return request.promise
  })
  const onFailure = vi.fn()

  let list!: ReturnType<typeof useEdcPagedList<string>>
  mount(defineComponent({
    setup () {
      list = useEdcPagedList<string>({ virtualScrollRef: ref(virtualScroll), queryPage, onFailure })
      return () => null
    },
  }))

  return { list, requests, queryPage, onFailure }
}

describe('useEdcPagedList', () => {
  it('ignores the failure of a reload that a newer one replaced after it finished', async () => {
    const { list, requests, onFailure } = mountPagedList()

    const outdatedReload = list.reload()
    const currentReload = list.reload()
    requests[1]!.resolve({ success: true, data: ['new'], hasMore: false })
    expect(await currentReload).toBe(true)

    requests[0]!.resolve(timeout)
    expect(await outdatedReload).toBe(false)
    await flushPromises()

    expect(onFailure).not.toHaveBeenCalled()
    expect(list.requestFailed.value).toBe(false)
    expect(list.items.value).toEqual(['new'])
  })

  it('ignores the failure of a replaced reload while the newer one is still loading', async () => {
    const { list, requests, onFailure } = mountPagedList()

    const outdatedReload = list.reload()
    const currentReload = list.reload()
    requests[0]!.resolve(timeout)
    expect(await outdatedReload).toBe(false)

    requests[1]!.resolve({ success: true, data: ['new'], hasMore: false })
    expect(await currentReload).toBe(true)

    expect(onFailure).not.toHaveBeenCalled()
    expect(list.requestFailed.value).toBe(false)
    expect(list.items.value).toEqual(['new'])
  })

  it('ignores the failure of a reload that `clear` replaced', async () => {
    const { list, requests, onFailure } = mountPagedList()

    const outdatedReload = list.reload()
    list.clear()
    requests[0]!.resolve(timeout)
    expect(await outdatedReload).toBe(false)

    expect(onFailure).not.toHaveBeenCalled()
    expect(list.requestFailed.value).toBe(false)
    expect(list.items.value).toEqual([])
  })

  it('reports the failure of the current reload', async () => {
    const { list, requests, onFailure } = mountPagedList()

    const reload = list.reload()
    requests[0]!.resolve(timeout)
    expect(await reload).toBe(true)

    expect(onFailure).toHaveBeenCalledWith(timeout)
    expect(list.requestFailed.value).toBe(true)
  })

  it('continues after the requested resources and loads on while the empty list shows no item', async () => {
    const { list, requests, queryPage } = mountPagedList()

    const reload = list.reload()
    requests[0]!.resolve({ success: true, data: [], hasMore: true, nextOffset: 500 })
    await reload
    await flushPromises()

    expect(queryPage).toHaveBeenCalledTimes(2)
    expect(queryPage).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 500 }))
    expect(list.pageLoading.value).toBe(true)

    requests[1]!.resolve({ success: true, data: ['push-1'], hasMore: false, nextOffset: 1000 })
    await flushPromises()

    expect(list.items.value).toEqual(['push-1'])
    expect(list.pageLoading.value).toBe(false)
    expect(queryPage).toHaveBeenCalledTimes(2)
  })

  it('loads the next page while the end of the list is in sight, but not when it fills the list', async () => {
    // 10 items of 56px leave the end in sight of a 700px list, 20 more move it out of sight
    const { list, requests, queryPage } = mountPagedList(virtualScrollOf(700))

    const reload = list.reload()
    requests[0]!.resolve({ success: true, data: Array.from({ length: 10 }, (_, index) => `a-${index}`), hasMore: true, nextOffset: 500 })
    await reload
    await flushPromises()

    expect(queryPage).toHaveBeenCalledTimes(2)
    expect(queryPage).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 500 }))

    requests[1]!.resolve({ success: true, data: Array.from({ length: 20 }, (_, index) => `b-${index}`), hasMore: true, nextOffset: 1000 })
    await flushPromises()

    expect(list.items.value).toHaveLength(30)
    expect(queryPage).toHaveBeenCalledTimes(2)
  })

  it('stops loading by itself after a few pages without an item, and loads on with `loadMore`', async () => {
    const { list, requests, queryPage } = mountPagedList()

    const reload = list.reload()
    requests[0]!.resolve({ success: true, data: [], hasMore: true, nextOffset: 5000 })
    await reload
    await flushPromises()
    requests[1]!.resolve({ success: true, data: [], hasMore: true, nextOffset: 10_000 })
    await flushPromises()
    requests[2]!.resolve({ success: true, data: [], hasMore: true, nextOffset: 15_000 })
    await flushPromises()

    expect(queryPage).toHaveBeenCalledTimes(3)
    expect(list.autoLoadPaused.value).toBe(true)
    expect(list.checkedCount.value).toBe(15_000)

    list.loadMore()
    await flushPromises()

    expect(queryPage).toHaveBeenCalledTimes(4)
    expect(queryPage).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 15_000 }))
    expect(list.autoLoadPaused.value).toBe(false)

    requests[3]!.resolve({ success: true, data: ['push-1'], hasMore: true, nextOffset: 20_000 })
    await flushPromises()

    expect(list.items.value).toEqual(['push-1'])
    expect(list.autoLoadPaused.value).toBe(false)
  })

  it('stops the requests of the previous list at a reload or `clear`', async () => {
    const { list, queryPage } = mountPagedList()

    void list.reload()
    const firstSignal = queryPage.mock.calls[0]![0].signal!
    void list.reload()
    const secondSignal = queryPage.mock.calls[1]![0].signal!

    expect(firstSignal.aborted).toBe(true)
    expect(secondSignal.aborted).toBe(false)

    list.clear()

    expect(secondSignal.aborted).toBe(true)
  })

  it('loads no page of the list that `clear` emptied', async () => {
    const { list, requests, queryPage } = mountPagedList()

    const reload = list.reload()
    requests[0]!.resolve({ success: true, data: [], hasMore: true })
    await reload
    await flushPromises()
    list.clear()
    requests[1]!.resolve({ success: true, data: ['old'], hasMore: true })
    await flushPromises()

    expect(queryPage).toHaveBeenCalledTimes(2)
    expect(list.items.value).toEqual([])
    expect(list.pageLoading.value).toBe(false)
  })
})
