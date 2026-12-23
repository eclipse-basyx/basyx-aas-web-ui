<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-list-item v-if="searchLimited" class="px-4 py-1" density="compact">
    <v-list-item-subtitle class="text-listItemText">
      Searching loaded shells only. Scroll down to load more.
    </v-list-item-subtitle>
  </v-list-item>

  <v-list-item v-if="pageLoading" class="px-4 py-0" density="compact">
    <template #prepend>
      <v-progress-circular class="mr-2" indeterminate size="16" width="2" />
    </template>

    <v-list-item-subtitle class="text-listItemText ml-1">Loading more shells...</v-list-item-subtitle>
  </v-list-item>

  <v-list-item v-if="queryFailed" class="justify-center px-4 py-1" density="compact">
    <v-btn prepend-icon="mdi-reload" size="small" variant="tonal" @click="emit('retry')">
      Retry query
    </v-btn>
  </v-list-item>
</template>

<script lang="ts" setup>
  // Status rows below an AAS list: local search, next page loading, failed query page
  defineProps<{
    searchLimited: boolean // Only the loaded AAS are searched
    pageLoading: boolean
    queryFailed: boolean
  }>()

  const emit = defineEmits<{
    retry: [] // Load the failed query page again
  }>()
</script>
