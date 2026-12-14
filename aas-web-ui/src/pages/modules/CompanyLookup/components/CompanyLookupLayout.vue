<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <div class="h-100 w-100 d-flex flex-column">
    <div v-if="!isDetailsOnly" class="flex-shrink-0 d-flex align-center px-4 py-2 border-b">
      <v-btn
        v-if="isMobile"
        class="mr-2"
        icon="mdi-menu"
        size="small"
        variant="text"
        @click="drawer = !drawer"
      />

      <v-btn
        v-else
        class="mr-2"
        :icon="listCollapsed ? 'mdi-chevron-double-right' : 'mdi-chevron-double-left'"
        size="small"
        variant="text"
        @click="listCollapsed = !listCollapsed"
      >
        <v-icon>{{ listCollapsed ? 'mdi-chevron-double-right' : 'mdi-chevron-double-left' }}</v-icon>

        <v-tooltip activator="parent" location="bottom">
          {{ listCollapsed ? t('layout.expandList') : t('layout.collapseList') }}
        </v-tooltip>
      </v-btn>

      <span class="text-h6">{{ t('layout.title') }}</span>

      <v-spacer />

      <CompanyLookupConfigurator />
    </div>

    <div class="d-flex flex-grow-1 overflow-hidden">
      <v-navigation-drawer
        v-if="isMobile && !isDetailsOnly"
        v-model="drawer"
        temporary
        width="320"
      >
        <CompaniesList @select="onSelect" />
      </v-navigation-drawer>

      <div v-if="!isMobile && !isDetailsOnly && !listCollapsed" class="list">
        <CompaniesList @select="onSelect" />
      </div>

      <div class="flex-grow-1 overflow-y-auto">
        <CompanyDetail :details-only="isDetailsOnly" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useRoute } from 'vue-router'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { hasContent } from '@/utils/StringUtils'
  import { VIEW } from '../constants/view'
  import { useCompanyLookupI18n } from '../i18n/useCompanyLookupI18n'
  import CompaniesList from './CompaniesList.vue'
  import CompanyLookupConfigurator from './CompanyLookupConfigurator.vue'
  import CompanyDetail from './detail/CompanyDetail.vue'

  const { t } = useCompanyLookupI18n()
  const route = useRoute()
  const navigationStore = useNavigationStore()

  const drawer = ref(false)
  const listCollapsed = ref(route.query.view === VIEW.DETAILSONLY)

  const isMobile = computed(() => navigationStore.getIsMobile)
  const isDetailsOnly = computed(() => route.query.view === VIEW.DETAILSONLY)

  // Auto-close mobile drawer when leaving mobile
  watch(isMobile, val => {
    if (!val) drawer.value = false
  })

  watch(isDetailsOnly, val => {
    if (val) {
      drawer.value = false
      listCollapsed.value = true
    } else {
      listCollapsed.value = false
    }
  })

  function onSelect (id?: string): void {
    if (isMobile.value && hasContent(id)) drawer.value = false
  }
</script>

<style scoped>
.list {
  width: 340px;
  max-width: 40%;
  height: 100%;
  overflow-y: auto;
  flex-shrink: 0;
  border-right: 1px solid rgba(var(--v-border-color), 0.12);
}
.border-b {
  border-bottom: 1px solid rgba(var(--v-border-color), 0.12);
}
</style>
