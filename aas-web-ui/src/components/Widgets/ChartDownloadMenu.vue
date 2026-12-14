<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-menu location="bottom end">
    <template #activator="{ props: menuProps }">
      <v-tooltip location="top" text="Download">
        <template #activator="{ props: tooltipProps }">
          <v-btn v-bind="mergeProps(menuProps, tooltipProps)" aria-label="Download" icon="mdi-download" />
        </template>
      </v-tooltip>
    </template>

    <!-- Same look as the tree view's context menu -->
    <v-sheet border>
      <v-list class="py-0" density="compact" slim>
        <v-list-item
          v-for="option in options"
          :key="option.format"
          @click="emit('download', option.format)"
        >
          <template #prepend>
            <v-icon :icon="option.icon" size="x-small" />
          </template>

          <v-list-item-subtitle>{{ option.title }}</v-list-item-subtitle>
        </v-list-item>
      </v-list>
    </v-sheet>
  </v-menu>
</template>

<script lang="ts" setup>
  import type { ChartDownloadFormat } from '@/composables/ECharts'
  import { mergeProps } from 'vue'

  const emit = defineEmits<{
    download: [format: ChartDownloadFormat]
  }>()

  const options: Array<{ format: ChartDownloadFormat, title: string, icon: string }> = [
    { format: 'csv', title: 'Download CSV', icon: 'mdi-file-delimited-outline' },
    { format: 'png', title: 'Download PNG', icon: 'mdi-file-image-outline' },
    { format: 'svg', title: 'Download SVG', icon: 'mdi-svg' },
  ]
</script>
