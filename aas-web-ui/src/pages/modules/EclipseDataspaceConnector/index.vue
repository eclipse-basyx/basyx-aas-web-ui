<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0 ma-0 h-100" fluid>

    <div class="d-flex align-center">
      <div class="pl-4 d-flex align-center">
        <v-icon class="mr-2" icon="custom:edcIcon" size="18" />
        <span class="text-body-medium">Eclipse Dataspace Connector</span>
      </div>

      <v-tabs
        v-model="tabs"
        align-tabs="center"
        class="flex-grow-1"
        color="primary"
        @update:model-value="onTabChange"
      >
        <template
          v-for="tabItem in tabItems"
          :key="tabItem.id"
        >
          <v-tab
            :prepend-icon="tabItem.icon"
            :text="tabItem.name"
            :value="tabItem.id"
          />
        </template>
      </v-tabs>
    </div>

    <v-divider />

    <!-- One router view for all tabs: a view per tab would render the current tab several times -->
    <div :style="{ 'height': EDC_TAB_HEIGHT}">
      <router-view v-if="infrastructureSupported" />
    </div>

  </v-container>
</template>

<script lang="ts" setup>
  import { type LocationQueryRaw, useRoute, useRouter } from 'vue-router'
  import { EDC_TAB_HEIGHT } from '@/pages/modules/EclipseDataspaceConnector/data/heights'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { supportsInfrastructure } from '@/utils/InfrastructureUtils'
  import routes from './routes'

  defineOptions({
    inheritAttrs: false,
    moduleTitle: 'Eclipse Dataspace Connector',
    isDesktopModule: true,
    isMobileModule: false,
    supportedInfrastructureTemplates: ['catena-x'],
    supportedCatenaXAccessModes: ['edc'],
    preserveRouteQuery: true,
  })

  // Vue Router
  const route = useRoute()
  const router = useRouter()

  // Stores
  const infrastructureStore = useInfrastructureStore()

  // Data
  const tabs = ref(tabFromPath(route.path) || 'assets')

  const tabItems = computed(() => (routes.children ?? []).map(route => ({
    id: route.path,
    name: (route.meta?.title as string) || route.name || route.path,
    icon: route.meta?.icon as string,
  })))

  const infrastructureSupported = computed(() =>
    supportsInfrastructure(route.meta, infrastructureStore.getSelectedInfrastructure),
  )

  // Watcher
  // The router checks the infrastructure only on navigation, not when it is switched or edited while the module is open.
  // The tabs unmount at once, so they send no request to the default EDC proxy.
  watch(infrastructureSupported, supported => {
    if (!supported) void router.replace({ name: 'AASViewer' })
  })

  watch(
    () => route.path,
    path => {
      const currentTab = tabFromPath(path)
      if (currentTab) tabs.value = currentTab
    },
  )

  // Methods
  // The last path segment names the tab, e.g. `assets` in `/modules/eclipsedataspaceconnector/assets`
  function tabFromPath (path: string): string | undefined {
    return path.split('/').findLast(Boolean)
  }

  async function onTabChange (tab: string): Promise<void> {
    const query = { ...route.query } as LocationQueryRaw
    const path = `/modules/eclipsedataspaceconnector/${tab}`

    await router.push({ path, query })
    return
  }

</script>
