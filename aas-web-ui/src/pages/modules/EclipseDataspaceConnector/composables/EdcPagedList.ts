// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXEdcFailure } from '@/composables/Client/CatenaXEdcClient'
import type { EdcListPage, EdcPageResult } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPaging'
import type { ComponentPublicInstance, Ref } from 'vue'
import { useAASListPagination } from '@/composables/AAS/AASListPagination'
import { useLoadGeneration } from '@/composables/LoadGeneration'

export const EDC_LIST_ITEM_HEIGHT = 56
const prefetchThresholdInRows = 8
// Pages in a row without an item before the list stops loading by itself, e.g. of a filter evaluated in the browser
// without matches: 3 pages of a filter request up to 15,000 resources, which a provider evaluates against its policies
const maxPagesWithoutItems = 3

// The `v-virtual-scroll` of the list, it scrolls to an item by its index
export interface EdcVirtualScroll extends ComponentPublicInstance {
  scrollToIndex: (index: number) => void
}

/**
 * A list of EDC resources or catalog datasets in a `v-virtual-scroll`, loading the next page when scrolling near its end.
 * The cursor of a page is the offset of the next one. A page that leaves the end of the list in sight, e.g. one with few
 * items of a filter evaluated in the browser, loads the next one without scrolling. After a few pages in a row without
 * an item, it waits for `loadMore` instead (`autoLoadPaused`), and `checkedCount` tells how many resources it checked.
 */
export function useEdcPagedList<T> (options: {
  virtualScrollRef: Ref<EdcVirtualScroll | null>
  queryPage: (page: Omit<EdcListPage, 'search'>) => Promise<EdcPageResult<T>>
  onFailure: (failure: CatenaXEdcFailure) => void
}) {
  const items = ref([]) as Ref<T[]>
  const requestFailed = ref(false)
  const checkedCount = ref(0) // Resources requested so far, also those a filter evaluated in the browser left out
  const pagesWithoutItems = ref(0) // In a row, since the last item, reload or `loadMore`
  let pageAbort = new AbortController() // Stops the requests of the current pages, e.g. after a reload
  const reloadGeneration = useLoadGeneration() // A reload replaced by a newer one or by `clear` reports that it is outdated

  const {
    hasMorePages,
    isLoadingInitialPage,
    pageLoading,
    paginationGeneration,
    initialize,
    fetchNextPage,
    getVirtualScrollContainer,
    bindVirtualScrollListener,
    invalidatePaginationGeneration,
    resetPaginationState,
    unbindVirtualScrollListener,
  } = useAASListPagination<T>({
    virtualScrollRef: options.virtualScrollRef,
    itemHeight: EDC_LIST_ITEM_HEIGHT,
    minPageLimit: 50,
    maxPageLimit: 200,
    pageSizeMultiplier: 3,
    prefetchThresholdInRows,
    scrollLoadDebounceMs: 200,
    minPageLoadIntervalMs: 350,
    fetchPage: async ({ limit, cursor }) => {
      const generation = paginationGeneration.value
      const offset = Number(cursor ?? 0)
      const result = await options.queryPage({ offset, limit, signal: pageAbort.signal })
      // A reload or `clear` replaced this list in the meantime: neither its pages nor its failure count
      if (generation !== paginationGeneration.value) {
        return { items: [], hasMore: false }
      }
      if (!result.success) {
        requestFailed.value = true
        options.onFailure(result)
        return { items: [], hasMore: false }
      }

      const hasMore = result.hasMore ?? result.data.length >= limit
      const nextOffset = result.nextOffset ?? offset + result.data.length
      checkedCount.value = nextOffset
      pagesWithoutItems.value = result.data.length > 0 ? 0 : pagesWithoutItems.value + 1
      return { items: result.data, hasMore, nextCursor: String(nextOffset) }
    },
    onPageItems: pageItems => {
      items.value.push(...pageItems)
    },
  })

  let scrollIntervalId: ReturnType<typeof setInterval> | undefined

  const autoLoadPaused = computed(() => hasMorePages.value && pagesWithoutItems.value >= maxPagesWithoutItems)

  // After each page, once the list shows its items
  watch([isLoadingInitialPage, pageLoading], () => loadNextPageIfInSight(), { flush: 'post' })

  function stopScrolling (): void {
    clearInterval(scrollIntervalId)
    scrollIntervalId = undefined
  }

  onBeforeUnmount(() => {
    pageAbort.abort()
    unbindVirtualScrollListener()
    stopScrolling()
  })

  /**
   * Whether the end of the list is in sight, so the user can't scroll to load the next page.
   * Without items the list shows its empty state instead of the virtual scroll. A list not laid out yet has no height.
   * The height of the items is computed, as the virtual scroll sets it only after measuring the first rendered ones.
   */
  function isEndInSight (): boolean {
    const container = getVirtualScrollContainer()
    if (!container) {
      return items.value.length === 0
    }
    if (container.clientHeight === 0) {
      return false
    }
    const remainingHeight = items.value.length * EDC_LIST_ITEM_HEIGHT - container.scrollTop - container.clientHeight
    return remainingHeight <= EDC_LIST_ITEM_HEIGHT * prefetchThresholdInRows
  }

  function loadNextPageIfInSight (): void {
    // The virtual scroll appears with the first items, which may be on a later page
    bindVirtualScrollListener()
    if (hasMorePages.value && !autoLoadPaused.value && !isLoadingInitialPage.value && !pageLoading.value && isEndInSight()) {
      void fetchNextPage()
    }
  }

  /**
   * Loads the first page again. Resolves to `false` if a newer reload or `clear` replaced this one.
   */
  async function reload (): Promise<boolean> {
    const generation = reloadGeneration.start()
    resetList()
    await initialize()
    reloadGeneration.finish(generation)
    return reloadGeneration.isCurrent(generation)
  }

  /**
   * Empties the list and drops the pages still loading, e.g. when no list can be requested.
   */
  function clear (): void {
    reloadGeneration.invalidate()
    invalidatePaginationGeneration()
    resetPaginationState(false) // No page follows, also not one in sight of the empty list
    resetList()
  }

  /**
   * Loads the next page of a list that stopped loading by itself, and goes on by itself for a few pages without items.
   */
  function loadMore (): void {
    pagesWithoutItems.value = 0
    void fetchNextPage()
  }

  // The pages still loading of the previous list send no further requests
  function resetList (): void {
    pageAbort.abort()
    pageAbort = new AbortController()
    items.value = []
    requestFailed.value = false
    checkedCount.value = 0
    pagesWithoutItems.value = 0
  }

  /**
   * Scrolls to the first loaded item that `isTarget` matches, as soon as the list shows its items.
   * Does nothing if no loaded item matches.
   */
  function scrollToItem (isTarget: (item: T) => boolean): void {
    const index = items.value.findIndex(item => isTarget(item))
    if (index === -1) {
      return
    }

    stopScrolling()
    scrollIntervalId = setInterval(() => {
      const virtualScroll = options.virtualScrollRef.value
      const container = virtualScroll?.$el?.querySelector?.('.v-virtual-scroll__container')
      if (virtualScroll && container && container.children.length > 0) {
        virtualScroll.scrollToIndex(index)
        stopScrolling()
      }
    }, 50)
  }

  return {
    items,
    listLoading: isLoadingInitialPage,
    pageLoading,
    requestFailed,
    autoLoadPaused,
    checkedCount,
    reload,
    clear,
    loadMore,
    scrollToItem,
  }
}
