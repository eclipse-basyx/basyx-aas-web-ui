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

    <v-list density="compact">
      <v-list-item
        v-for="option in options"
        :key="option.format"
        :prepend-icon="option.icon"
        :title="option.title"
        @click="emit('download', option.format)"
      />
    </v-list>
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
