<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-list-item v-if="hasItems(valueList)">
    <v-list-item-title class="text-title-small">
      {{ title }}:
    </v-list-item-title>

    <div class="d-flex flex-column ga-2 pt-1 pb-2">

      <v-list-item-subtitle v-for="(item) in valueList" :key="item">
        <CopyableValue :copy-title="title" :value="item" />
      </v-list-item-subtitle>
    </div>

    <v-divider v-if="!hideDivider" />
  </v-list-item>

</template>

<script setup lang="ts">
  import { hasItems } from '@/utils/array'

  const { value, title } = defineProps<{ value?: null | string | string[], title: string, hideDivider?: boolean }>()

  // Normalize value list
  const valueList = computed<string[]>(() => {
    if (!value) return []

    if (Array.isArray(value)) return value

    return [value]
  })

</script>
