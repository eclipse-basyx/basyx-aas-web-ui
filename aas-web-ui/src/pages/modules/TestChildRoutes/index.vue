<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-md-12">
    <v-empty-state
      icon="mdi-folder-open-outline"
      text="This is a test module to showcase child routes with their own requirements."
      :title="moduleName + ' Module'"
    >
      <template #media>
        <v-icon size="64" />
      </template>

      <template #actions>
        <v-btn
          v-for="childLink in childLinks"
          :key="childLink.title"
          color="primary"
          :disabled="!childLink.routeLocation"
          :to="childLink.routeLocation"
          variant="tonal"
        >{{ childLink.title }}</v-btn>
      </template>
    </v-empty-state>

    <router-view />
  </v-container>
</template>

<script lang="ts" setup>
  import { useModuleHandling } from '@/composables/ModuleHandling'

  defineOptions({
    inheritAttrs: false,
    needsInfrastructureEndpoints: ['AASRepo'],
  })

  // Composables
  const { getModuleRouteLocation } = useModuleHandling()

  const moduleName = ref('TestChildRoutes')

  // Computed Properties
  const childLinks = computed(() => [
    { title: 'Inherited', routeLocation: getModuleRouteLocation('TestChildRoutes__Inherited') },
    { title: 'Full only', routeLocation: getModuleRouteLocation('TestChildRoutes__FullOnly') },
  ])
</script>
