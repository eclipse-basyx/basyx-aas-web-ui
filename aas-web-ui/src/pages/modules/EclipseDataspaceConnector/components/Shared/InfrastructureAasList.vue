<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-card class="d-flex flex-column" color="card" elevation="0">
    <!-- Title bar -->
    <v-card-title class="px-0 py-2 d-flex align-center">
      <div class="flex-grow-1 pl-2">
        <QuerySearchField
          v-model="searchValue"
          :advanced-active="querySearch.activeMode.value === 'advanced'"
          :advanced-dialog-open="advancedQueryDialog"
          :infrastructure-template="infrastructureTemplate"
          label="Search AAS"
          :loading="querySearch.loading.value"
          :server-search="queryAvailable"
          :target="queryTarget"
          @advanced="openSearchDialog"
          @clear="clearQuerySearch"
          @submit="submitSearch"
        />
      </div>

      <v-tooltip location="bottom">
        <template #activator="{ props: activatorProps }">
          <v-btn
            class="ma-0"
            :disabled="!infrastructure"
            icon="mdi-reload"
            :loading="listLoading"
            variant="plain"
            v-bind="activatorProps"
            @click="clearQuerySearch"
          />
        </template>

        <span>Reload AAS List</span>
      </v-tooltip>
    </v-card-title>

    <v-divider />

    <v-progress-linear
      v-if="(visiblePageLoading || querySearch.loading.value) && !listLoading"
      color="primary"
      height="2"
      indeterminate
    />

    <!-- AAS List (fills the remaining height, only the virtual scroll scrolls) -->
    <v-list
      bg-color="card"
      class="pa-0 d-flex flex-column flex-grow-1"
      nav
    >
      <template v-if="listLoading">
        <v-list-item
          v-for="i in 6"
          :key="i"
          class="px-0 py-3"
          density="compact"
          :height="48"
          nav
        >
          <v-list-item-title>
            <v-skeleton-loader type="list-item" :width="300" />
          </v-list-item-title>

          <template #append>
            <v-skeleton-loader type="list-item" :width="50" />
          </template>
        </v-list-item>
      </template>

      <v-empty-state
        v-else-if="!infrastructure"
        icon="mdi-server-network"
        text="Select an infrastructure to load its AAS"
        title="Select AAS Infrastructure"
      >
        <template #media>
          <v-icon size="64" />
        </template>
      </v-empty-state>

      <v-empty-state
        v-else-if="loadFailure"
        icon="mdi-database-alert-outline"
        :text="loadFailureMessage.text"
        :title="loadFailureMessage.title"
      >
        <template #media>
          <v-icon size="64" />
        </template>
      </v-empty-state>

      <v-empty-state
        v-else-if="repositoryEmpty"
        class="text-divider"
        text="The AAS Repository does not contain any AAS"
        title="No existing AAS"
      />

      <template v-else>
        <!-- Selected AAS above a divider, stays in place while the list scrolls; its empty scrollbar keeps it as wide as the list items -->
        <template v-if="pinnedAas">
          <div class="bg-detailsCard flex-shrink-0 pb-2" :class="{ 'overflow-y-scroll': listHasScrollbar }">
            <AASListItem
              :key="pinnedAas.id"
              :data-aas-id="pinnedAas.id"
              data-aas-pinned
              fade-selection
              :item="pinnedAas"
              pinned
              selected
              @select="selectAas(pinnedAas)"
            />
          </div>

          <v-divider />
        </template>

        <v-empty-state
          v-if="querySearch.activeMode.value && allLoadedAas.length === 0"
          class="text-divider flex-grow-1"
          min-height="0"
          text="No Asset Administration Shells match the active query"
          title="No matching AAS"
        />

        <v-virtual-scroll
          v-else
          ref="virtualScrollRef"
          class="pb-2 bg-card"
          :item-height="itemHeight"
          :items="aasList"
        >
          <template #default="{ item }">
            <!-- Single AAS -->
            <AASListItem
              v-if="item && Object.keys(item).length > 0"
              :data-aas-id="item.id"
              :item="item"
              :selected="isSelected(item)"
              @select="selectAas(item)"
            />
          </template>
        </v-virtual-scroll>

        <AASListFooter
          :page-loading="visiblePageLoading"
          :query-failed="!!querySearch.activeMode.value && querySearch.failed.value"
          :search-limited="isSearchLimited"
          @retry="retryQueryPage"
        />
      </template>
    </v-list>

    <AdvancedQueryDialog
      v-if="queryAvailable"
      v-model="advancedQueryDialog"
      :endpoint="aasRepoUrl"
      :infrastructure-template="infrastructureTemplate"
      :loading="querySearch.loading.value"
      :mobile="false"
      :query="advancedQueryDraft"
      :target="queryTarget"
      title="Advanced AAS query"
      @execute="executeAdvancedQuery"
      @reset="resetAdvancedQueryDraft"
      @update:query="advancedQueryDraft = $event"
    />
  </v-card>
</template>

<script lang="ts" setup>
  import type { AasUnavailableReason } from '@/pages/modules/EclipseDataspaceConnector/components/Shared/SelectAasEmptyState.vue'
  import type { InfrastructureConfig } from '@/types/Infrastructure'
  import type { QueryLanguageQuery, QueryTarget } from '@/types/QueryLanguage'
  import { useAASListSearch } from '@/composables/AAS/AASListSearch'
  import { useAASRepositoryClient } from '@/composables/Client/AASRepositoryClient'
  import { useQueryLanguageClient } from '@/composables/Client/QueryLanguageClient'
  import { infrastructureLoadFailureMessage } from '@/pages/modules/EclipseDataspaceConnector/composables/InfrastructureLoadFailure'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { getActiveComponentUrlForTemplate } from '@/utils/InfrastructureUtils'
  import { supportsQueryProfile } from '@/utils/QueryLanguageUtils'

  const props = defineProps<{
    infrastructure: InfrastructureConfig | null
  }>()

  const selectedAas = defineModel<any>({ default: null })
  const unavailable = defineModel<AasUnavailableReason | null>('unavailable', { default: null }) // Why no AAS can be selected

  // Stores
  const infrastructureStore = useInfrastructureStore()

  // Composables
  const { fetchAasListPage, fetchAasRepositoryDescription, getAasEndpointById } = useAASRepositoryClient()
  const { queryPage } = useQueryLanguageClient()

  const queryTarget: QueryTarget = 'aas-repository' // AAS are always read from the AAS Repository

  // Data
  const queryAvailable = ref(false) // Whether the AAS Repository supports the AAS Query Language
  const loadFailure = ref<{ status?: number } | null>(null) // Failure of the first page, which leaves the list without AAS

  const {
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
    listLoading,
    parsedSearch,
    isSearchLimited,
    visiblePageLoading,
    invalidatePaginationGeneration,
    resetList,
    loadFirstPage,
    executeSearchExpression,
    runAdvancedQuery,
    clearQueryResults,
    searchQueryDraft,
    resetAdvancedQueryDraft,
    retryQueryPage,
    isSelected,
  } = useAASListSearch({
    fetchPage: async ({ limit, cursor }) => {
      const infrastructure = props.infrastructure
      const page = await fetchAasListPage({ limit, cursor, infrastructure: infrastructure ?? undefined })
      if (!cursor && infrastructure?.id === props.infrastructure?.id) {
        loadFailure.value = page.failure ?? null
      }
      // The app only marks a rejected token of its selected infrastructure, so the login button offers a new login
      if (infrastructure && page.failure?.status === 401 && infrastructure.id !== infrastructureStore.getSelectedInfrastructureId) {
        infrastructureStore.setAuthenticationStatusForInfrastructure(infrastructure.id, false)
      }
      return page
    },
    fetchQueryPage: (query, options) =>
      queryPage<any>(aasRepoUrl.value, queryTarget, query, { ...options, infrastructure: props.infrastructure ?? undefined }),
    queryTarget,
    queryAvailable,
    infrastructureTemplate: () => infrastructureTemplate.value,
    selectedAas,
    listItemFields: item => ({
      aas: item,
      endpoints: [{ protocolInformation: { href: getAasEndpointById(item.id, props.infrastructure ?? undefined) }, interface: 'AAS-3.0' }],
    }),
  })

  // Computed Properties
  const aasRepoUrl = computed(() => props.infrastructure ? getActiveComponentUrlForTemplate(props.infrastructure, 'AASRepo') : '')
  const infrastructureTemplate = computed(() => props.infrastructure?.template ?? 'full')
  // The repository answered without any AAS, not just a search without matches
  const repositoryEmpty = computed(() =>
    !!props.infrastructure
    && !listLoading.value
    && !loadFailure.value
    && !querySearch.activeMode.value
    && !hasMorePages.value
    && allLoadedAas.value.length === 0,
  )
  const loadFailureMessage = computed(() => {
    const auth = props.infrastructure?.auth
    return infrastructureLoadFailureMessage(props.infrastructure, loadFailure.value?.status, 'AAS', {
      authentication: auth?.securityType === 'OAuth2'
        ? `Log in to ${props.infrastructure?.name} to load its AAS.`
        : (auth && auth.securityType !== 'No Authentication'
          ? `The AAS Repository rejected the preconfigured ${auth.securityType}.`
          : 'The AAS Repository requires authentication, but none is configured for this infrastructure.'),
      denied: 'You are not allowed to read the AAS of this infrastructure.',
      unavailable: 'The AAS could not be loaded. Reload the AAS List to try again.',
    })
  })

  // Watchers
  watchEffect(() => {
    unavailable.value = loadFailure.value ? 'failed' : (repositoryEmpty.value ? 'empty' : null)
  })

  watch(
    () => props.infrastructure?.id,
    () => {
      selectedAas.value = null
      initialize()
    },
    { immediate: true },
  )

  // Methods
  async function initialize (): Promise<void> {
    queryAvailable.value = false
    advancedQueryDraft.value = ''

    const infrastructure = props.infrastructure
    if (infrastructure) {
      void fetchAasRepositoryDescription(infrastructure).then(description => {
        if (props.infrastructure?.id === infrastructure.id) {
          queryAvailable.value = supportsQueryProfile(description, queryTarget)
        }
      })
    }

    await clearQuerySearch()
  }

  async function loadCompleteAasList (): Promise<void> {
    loadFailure.value = null
    invalidatePaginationGeneration()
    resetList(true)
    if (!props.infrastructure) return

    await loadFirstPage()
  }

  async function submitSearch (): Promise<void> {
    if (parsedSearch.value.incompleteField) return
    if (searchValue.value.trim() === '') {
      await clearQuerySearch()
      return
    }

    await executeSearchExpression()
  }

  async function clearQuerySearch (): Promise<void> {
    searchValue.value = ''
    clearQueryResults()
    await loadCompleteAasList()
  }

  function openSearchDialog (): void {
    if (advancedQueryDraft.value.trim() === '') {
      advancedQueryDraft.value = searchQueryDraft()
    }
    advancedQueryDialog.value = true
  }

  async function executeAdvancedQuery (query: QueryLanguageQuery): Promise<void> {
    if (await runAdvancedQuery(query)) {
      advancedQueryDialog.value = false
    }
  }

  function selectAas (aas: any): void {
    selectedAas.value = isSelected(aas) ? null : aas
  }
</script>
