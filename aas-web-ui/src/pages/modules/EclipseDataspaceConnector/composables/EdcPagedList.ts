import type { CatenaXEdcFailure } from '@/composables/Client/CatenaXEdcClient'
import type { EdcListPage, EdcPageResult } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPaging'
import type { ComponentPublicInstance, Ref } from 'vue'
import { useAASListPagination } from '@/composables/AAS/AASListPagination'
import { useLoadGeneration } from '@/composables/LoadGeneration'

export const EDC_LIST_ITEM_HEIGHT = 56
const prefetchThresholdInRows = 8

// The `v-virtual-scroll` of the list, it scrolls to an item by its index
export interface EdcVirtualScroll extends ComponentPublicInstance {
  scrollToIndex: (index: number) => void
}

/**
 * A list of EDC resources or catalog datasets in a `v-virtual-scroll`, loading the next page when scrolling near its end.
 * The cursor of a page is the offset of the next one. A page that leaves the end of the list in sight, e.g. one with few
 * items of a filter evaluated in the browser, loads the next one without scrolling.
 */
export function useEdcPagedList<T> (options: {
  virtualScrollRef: Ref<EdcVirtualScroll | null>
  queryPage: (page: Omit<EdcListPage, 'search'>) => Promise<EdcPageResult<T>>
  onFailure: (failure: CatenaXEdcFailure) => void
}) {
  const items = ref([]) as Ref<T[]>
  const requestFailed = ref(false)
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
      const result = await options.queryPage({ offset, limit })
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
      return { items: result.data, hasMore, nextCursor: String(result.nextOffset ?? offset + result.data.length) }
    },
    onPageItems: pageItems => {
      items.value.push(...pageItems)
    },
  })

  let scrollIntervalId: ReturnType<typeof setInterval> | undefined

  // After each page, once the list shows its items
  watch([isLoadingInitialPage, pageLoading], () => loadNextPageIfInSight(), { flush: 'post' })

  function stopScrolling (): void {
    clearInterval(scrollIntervalId)
    scrollIntervalId = undefined
  }

  // A list on a tab that was hidden while it loaded
  onActivated(() => loadNextPageIfInSight())

  onBeforeUnmount(() => {
    unbindVirtualScrollListener()
    stopScrolling()
  })

  /**
   * Whether the end of the list is in sight, so the user can't scroll to load the next page.
   * Without items the list shows its empty state instead of the virtual scroll. A hidden list has no height.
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
    if (hasMorePages.value && !isLoadingInitialPage.value && !pageLoading.value && isEndInSight()) {
      void fetchNextPage()
    }
  }

  /**
   * Loads the first page again. Resolves to `false` if a newer reload or `clear` replaced this one.
   */
  async function reload (): Promise<boolean> {
    const generation = reloadGeneration.start()
    items.value = []
    requestFailed.value = false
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
    items.value = []
    requestFailed.value = false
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

  return { items, listLoading: isLoadingInitialPage, pageLoading, requestFailed, reload, clear, scrollToItem }
}
