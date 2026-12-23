<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <CopyableValue class="d-block pt-2" :copy-title="copyTitle" :value="referenceKey.value">
    <template #prepend>
      <v-chip border class="mr-2" label size="x-small">{{ referenceKey.type }}</v-chip>
    </template>
  </CopyableValue>
</template>

<script setup lang="ts">
  // Props
  defineProps({
    referenceKey: {
      type: Object as any,
      default: {} as any,
    },
    copyTitle: {
      type: String,
      default: '',
    },
  })
</script>
