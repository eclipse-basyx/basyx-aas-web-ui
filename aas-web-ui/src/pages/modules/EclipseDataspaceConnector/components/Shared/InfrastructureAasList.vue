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
        <v-empty-state
          v-if="querySearch.activeMode.value && aasList.length === 0"
          class="text-divider"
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
            <v-list-item
              v-if="item && Object.keys(item).length > 0"
              :active="isSelected(item)"
              base-color="listItem"
              :border="isSelected(item) ? 'primary sm' : 'listItem sm'"
              class="mt-2 mx-2"
              color="primarySurface"
              :style="{
                'border-color': isSelected(item)
                  ? `${primaryColor} !important`
                  : `${listItemColor} !important`,
              }"
              variant="tonal"
              @click="selectAas(item)"
            >
              <!-- Tooltip with idShort and id -->
              <v-tooltip activator="parent" transition="slide-x-transition">
                <!-- AAS ID -->
                <div v-if="item.id" class="text-body-small">
                  <span class="font-weight-bold">{{ 'ID: ' }}</span>
                  {{ item.id }}
                </div>
                <!-- AAS idShort -->
                <div v-if="item.idShort" class="text-body-small">
                  <span class="font-weight-bold"> {{ 'idShort: ' }}</span>
                  {{ item.idShort }}
                </div>

                <v-divider v-if="item.administration?.version" class="my-1" />
                <!-- AAS administrative information -->
                <div v-if="item.administration?.version" class="text-body-small">
                  <span class="font-weight-bold">{{ 'Version: ' }}</span>
                  {{ versionRevisionToDisplay(item.administration.version, item.administration.revision) }}
                </div>
              </v-tooltip>

              <v-list-item-title class="text-primary">
                {{ nameToDisplay(item) }}
              </v-list-item-title>

              <v-list-item-subtitle class="text-listItemText">{{ item.id }}</v-list-item-subtitle>
            </v-list-item>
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
  import { useTheme } from 'vuetify'
  import { useAASListSearch } from '@/composables/AAS/AASListSearch'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
  import { useAASRepositoryClient } from '@/composables/Client/AASRepositoryClient'
  import { useQueryLanguageClient } from '@/composables/Client/QueryLanguageClient'
  import { infrastructureLoadFailureMessage } from '@/pages/modules/EclipseDataspaceConnector/composables/InfrastructureLoadFailure'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { versionRevisionToDisplay } from '@/utils/AAS/SemanticIdUtils'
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
  const { nameToDisplay } = useReferableUtils()

  // Vuetify
  const theme = useTheme()

  const queryTarget: QueryTarget = 'aas-repository' // AAS are always read from the AAS Repository

  // Data
  const queryAvailable = ref(false) // Whether the AAS Repository supports the AAS Query Language
  const loadFailure = ref<{ status?: number } | null>(null) // Failure of the first page, which leaves the list without AAS

  const {
    itemHeight,
    virtualScrollRef,
    aasList,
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
  const primaryColor = computed(() => theme.current.value.colors.primary)
  const listItemColor = computed(() => theme.current.value.colors.listItem)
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
