<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <dl class="labeled-list">
    <template v-for="item in items" :key="item.label">
      <dt class="text-medium-emphasis">{{ item.label }}:</dt>
      <dd class="text-break">{{ item.value }}</dd>
    </template>
  </dl>
</template>

<script lang="ts" setup>
  defineProps<{
    items: Array<{ label: string, value: string }>
  }>()
</script>

<style scoped>
.labeled-list {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 16px;
}

.labeled-list dd {
  margin: 0;
}
</style>
