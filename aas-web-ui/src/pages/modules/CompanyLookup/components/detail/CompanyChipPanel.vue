<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <InfoExpansionPanel v-if="hasItems(values)" :count="values?.length" :title="title">
    <div class="d-flex flex-wrap ga-2 pt-2">
      <v-chip
        v-for="item in values"
        :key="item"
        border
        class="h-auto opacity-60 text-wrap text-break"
        label
        size="x-small"
        style="min-height: var(--v-chip-height)"
      >
        <CopyableValue :copy-title="title" :value="item" />
      </v-chip>
    </div>
  </InfoExpansionPanel>
</template>

<script setup lang="ts">
  import { hasItems } from '@/utils/array'

  defineProps<{ title: string, values?: string[] | null }>()
</script>
