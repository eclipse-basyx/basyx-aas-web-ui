<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-list-item v-if="hasItems(valueList)" class="pa-0 mt-0" :lines="false" min-height="0">
    <v-list-item-title>
      {{ title }}:
    </v-list-item-title>

    <v-list-item-subtitle v-for="(item) in valueList" :key="item">
      <CopyableValue :copy-title="title" :value="item" />
    </v-list-item-subtitle>
  </v-list-item>

</template>

<script setup lang="ts">
  import { hasItems } from '@/utils/array'

  const { value, title } = defineProps<{ value?: null | string | string[], title: string }>()

  // Normalize value list
  const valueList = computed<string[]>(() => {
    if (!value) return []

    if (Array.isArray(value)) return value

    return [value]
  })

</script>
