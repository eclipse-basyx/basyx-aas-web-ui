// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { UseAASListPaginationOptions } from '@/composables/AAS/AASListPagination'
import type { InfrastructureTemplate } from '@/types/Infrastructure'
import type { QueryLanguageQuery, QueryPage, QueryTarget } from '@/types/QueryLanguage'
import type { ComponentPublicInstance, MaybeRefOrGetter, Ref } from 'vue'
import { appendOrMergeSortedAasById, compareAasById } from '@/composables/AAS/AASListAccumulation'
import { useAASListPagination } from '@/composables/AAS/AASListPagination'
import { useAASListSelectionMove } from '@/composables/AAS/AASListSelectionMove'
import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
import { useQuerySearch } from '@/composables/QueryLanguage/QuerySearch'
import { useQuerySearchScroll } from '@/composables/QueryLanguage/QuerySearchScroll'
import { buildStructuredSearchQuery, createQueryExample, parseQuerySearchExpression } from '@/utils/QueryLanguageUtils'

export interface UseAASListSearchOptions {
  fetchPage: UseAASListPaginationOptions<any>['fetchPage'] // Loads a page of the complete AAS list
  fetchQueryPage: (query: QueryLanguageQuery, options: { limit: number, cursor?: string }) => Promise<QueryPage<any>>
  queryTarget: MaybeRefOrGetter<QueryTarget>
  queryAvailable: MaybeRefOrGetter<boolean> // Whether the search runs as AAS Query Language query on the server
  infrastructureTemplate: MaybeRefOrGetter<InfrastructureTemplate>
  selectedAas: MaybeRefOrGetter<any>
  listItemFields?: (item: any) => Record<string, unknown> // Additional fields of a list item
  pinnedItem?: (selectedAas: any, loadedItem: any) => any // Shown for the selected AAS, the selected AAS itself by default
}

/**
 * Search, AAS Query Language query and paging of an AAS list, shown in a v-virtual-scroll bound to `virtualScrollRef`.
 * Keeps the selected AAS as `pinnedAas` out of `aasList`, also while a filter or query hides it,
 * so the list shows it in a fixed row above the virtual scroll.
 */
export function useAASListSearch (options: UseAASListSearchOptions) {
  const itemHeight = 56
  const minPageLimit = 100
  const prefetchThresholdInRows = 8

  const { nameToDisplay, descriptionToDisplay } = useReferableUtils()

  const aasList = ref([] as Array<any>) as Ref<Array<any>> // Currently displayed AAS, without the selected AAS
  const pinnedAas = ref<any>() // The selected AAS, shown above the list
  const allLoadedAas = ref([] as Array<any>) as Ref<Array<any>> // All loaded AAS
  const loadedIds = new Set<string>()
  const searchValue = ref('')
  const advancedQueryDialog = ref(false)
  const advancedQueryDraft = ref('')
  const virtualScrollRef: Ref<ComponentPublicInstance | null> = ref(null)

  const {
    hasMorePages,
    activeSource,
    isLoadingInitialPage,
    pageLoading,
    getVirtualScrollContainer,
    bindVirtualScrollListener,
    unbindVirtualScrollListener,
    invalidatePaginationGeneration,
    resetPaginationState,
    initialize: initializePagination,
  } = useAASListPagination({
    virtualScrollRef,
    itemHeight,
    minPageLimit,
    maxPageLimit: 300,
    pageSizeMultiplier: 3,
    prefetchThresholdInRows,
    scrollLoadDebounceMs: 200,
    minPageLoadIntervalMs: 350,
    fetchPage: options.fetchPage,
    onPageItems: items => {
      const incomingItems = items
        .toSorted(compareAasById)
        .filter((item: any) => {
          if (!item?.id || loadedIds.has(item.id)) {
            return false
          }
          loadedIds.add(item.id)
          return true
        })
        .map((item: any) => preprocessListItem(item))

      if (incomingItems.length > 0) {
        allLoadedAas.value = appendOrMergeSortedAasById(allLoadedAas.value, incomingItems)
        applyCurrentFilter()
      }
    },
  })

  const querySearch = useQuerySearch<any>({
    debounceMs: 300,
    pageLimit: minPageLimit,
    getKey: item => item?.id ?? JSON.stringify(item),
    fetchPage: options.fetchQueryPage,
  })

  const { activateQueryResults, unbindQueryScrollListener, retryQueryPage } = useQuerySearchScroll({
    querySearch,
    getScrollContainer: getVirtualScrollContainer,
    prefetchDistance: itemHeight * prefetchThresholdInRows,
    stopPagination: () => {
      invalidatePaginationGeneration()
      unbindVirtualScrollListener()
    },
    syncItems: syncQueryItems,
  })

  useAASListSelectionMove(
    () => (virtualScrollRef.value?.$el as HTMLElement | undefined)?.closest?.('.v-list'),
    () => toValue(options.selectedAas)?.id,
  )

  // The fixed row shows an empty scrollbar only while the list shows one, so both keep the same width
  const listHasScrollbar = ref(false)
  const scrollbarObserver = typeof ResizeObserver === 'undefined'
    ? undefined
    : new ResizeObserver(() => {
        const container = getVirtualScrollContainer()
        listHasScrollbar.value = !!container && container.scrollHeight > container.clientHeight
      })
  watch(virtualScrollRef, () => {
    scrollbarObserver?.disconnect()
    listHasScrollbar.value = false
    const container = getVirtualScrollContainer()
    if (container) {
      scrollbarObserver?.observe(container) // List height
      if (container.firstElementChild) {
        scrollbarObserver?.observe(container.firstElementChild, { box: 'border-box' }) // Content height, kept in padding
      }
    }
  }, { flush: 'post' })
  onScopeDispose(() => scrollbarObserver?.disconnect())

  // Computed Properties
  const listLoading = computed(() => isLoadingInitialPage.value)
  const parsedSearch = computed(() => parseQuerySearchExpression(
    toValue(options.queryTarget),
    searchValue.value,
    toValue(options.infrastructureTemplate),
  ))
  const isSearchLimited = computed(() => !toValue(options.queryAvailable) && searchValue.value.trim() !== '' && hasMorePages.value)
  const visiblePageLoading = computed(() => querySearch.loadingMore.value || pageLoading.value)

  // Watchers
  watch(
    () => toValue(options.selectedAas),
    () => applyCurrentFilter(),
    { deep: true },
  )

  watch(
    () => listLoading.value,
    loading => {
      if (loading) {
        unbindVirtualScrollListener()
        return
      }

      void nextTick(() => {
        if (!querySearch.activeMode.value) {
          bindVirtualScrollListener()
        }
      })
    },
  )

  // Lifecycle Hooks
  onBeforeUnmount(() => {
    invalidatePaginationGeneration()
    unbindVirtualScrollListener()
    unbindQueryScrollListener()
    querySearch.invalidate()
  })

  // Methods
  function preprocessListItem (item: any): any {
    return {
      ...item,
      ...options.listItemFields?.(item),
      idLower: item?.id?.toLowerCase() || '',
      idShortLower: item?.idShort?.toLowerCase() || '',
      nameLower: nameToDisplay(item).toLowerCase(),
      descLower: descriptionToDisplay(item).toLowerCase(),
    }
  }

  function applyCurrentFilter (): void {
    const trimmedSearch = querySearch.activeMode.value ? '' : searchValue.value.trim().toLowerCase()
    const filteredItems = trimmedSearch === ''
      ? allLoadedAas.value
      : allLoadedAas.value.filter(
          aas =>
            aas.idLower.includes(trimmedSearch)
            || aas.idShortLower.includes(trimmedSearch)
            || aas.nameLower.includes(trimmedSearch)
            || aas.descLower.includes(trimmedSearch),
        )

    pinnedAas.value = pinnedSelectedItem()
    const selectedId = pinnedAas.value?.id
    aasList.value = selectedId ? filteredItems.filter(aas => aas?.id !== selectedId) : filteredItems
  }

  function pinnedSelectedItem (): any | undefined {
    const selectedAas = toValue(options.selectedAas)
    if (!selectedAas?.id) {
      return undefined
    }

    const loadedItem = allLoadedAas.value.find(item => item?.id === selectedAas.id)
    return options.pinnedItem ? options.pinnedItem(selectedAas, loadedItem) : selectedAas
  }

  // Empties the list; with enablePagination false, no page is loaded on scroll until the next loadFirstPage
  function resetList (enablePagination = true): void {
    aasList.value = []
    pinnedAas.value = undefined
    allLoadedAas.value = []
    loadedIds.clear()
    resetPaginationState(enablePagination)
  }

  async function loadFirstPage (): Promise<void> {
    await initializePagination()
  }

  // Filters the loaded AAS, or runs the search as query if the server supports the AAS Query Language
  async function executeSearchExpression (expression = searchValue.value): Promise<boolean> {
    if (!toValue(options.queryAvailable)) {
      searchValue.value = expression
      applyCurrentFilter()
      return true
    }

    const queryTarget = toValue(options.queryTarget)
    const infrastructureTemplate = toValue(options.infrastructureTemplate)
    const search = parseQuerySearchExpression(queryTarget, expression, infrastructureTemplate)
    if (search.incompleteField) {
      return false
    }

    const query = buildStructuredSearchQuery(queryTarget, search.text, search.filters, 'all', infrastructureTemplate)
    if (!query) {
      return false
    }

    const success = await querySearch.execute(query, search.filters.length > 0 ? 'filters' : 'quick')
    if (!success) {
      return false
    }

    activateQueryResults()
    return true
  }

  async function runAdvancedQuery (query: QueryLanguageQuery): Promise<boolean> {
    const success = await querySearch.execute(query, 'advanced')
    if (!success) {
      return false
    }

    searchValue.value = ''
    activateQueryResults()
    return true
  }

  function clearQueryResults (): void {
    querySearch.clear()
    unbindQueryScrollListener()
  }

  // The current search as query for the advanced query dialog, or an example query without a search
  function searchQueryDraft (): string {
    const queryTarget = toValue(options.queryTarget)
    const structuredQuery = buildStructuredSearchQuery(
      queryTarget,
      parsedSearch.value.text,
      parsedSearch.value.filters,
      'all',
      toValue(options.infrastructureTemplate),
    )
    return structuredQuery ? JSON.stringify(structuredQuery, null, 2) : createQueryExample(queryTarget)
  }

  function resetAdvancedQueryDraft (): void {
    advancedQueryDraft.value = createQueryExample(toValue(options.queryTarget))
  }

  function syncQueryItems (): void {
    loadedIds.clear()
    for (const item of querySearch.items.value) {
      if (item?.id) {
        loadedIds.add(item.id)
      }
    }
    allLoadedAas.value = querySearch.items.value
      .map(item => preprocessListItem(item))
      .toSorted(compareAasById)
    applyCurrentFilter()
  }

  function isSelected (aas: any): boolean {
    const selectedId = toValue(options.selectedAas)?.id
    return !!selectedId && selectedId === aas?.id
  }

  return {
    itemHeight,
    virtualScrollRef,
    aasList,
    pinnedAas,
    listHasScrollbar,
    allLoadedAas,
    searchValue,
    advancedQueryDialog,
    advancedQueryDraft,
    querySearch,
    hasMorePages,
    activeSource,
    listLoading,
    parsedSearch,
    isSearchLimited,
    visiblePageLoading,
    getVirtualScrollContainer,
    bindVirtualScrollListener,
    unbindVirtualScrollListener,
    invalidatePaginationGeneration,
    preprocessListItem,
    resetList,
    loadFirstPage,
    executeSearchExpression,
    runAdvancedQuery,
    clearQueryResults,
    searchQueryDraft,
    resetAdvancedQueryDraft,
    retryQueryPage,
    isSelected,
  }
}
