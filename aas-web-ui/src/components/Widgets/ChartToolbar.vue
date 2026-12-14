<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <!-- With a target (the TimeSeries card header) the tools move there; without one they stay above the chart. -->
  <Teleport defer :disabled="!target" :to="target || 'body'">
    <v-defaults-provider :defaults="{ VIcon: { size: 18 } }">
      <div class="chart-toolbar d-flex flex-wrap align-center ga-2" :class="{ 'justify-end mb-2': !target }">
        <slot />
      </div>
    </v-defaults-provider>
  </Teleport>
</template>

<script lang="ts" setup>
  defineProps<{
    // CSS selector of the element the tools are teleported into
    target?: string
  }>()
</script>

<style scoped>
  /* Buttons of 30 px plus the group border are as tall as the 32 px fields. */
  .chart-toolbar :deep(.v-btn) {
    --v-btn-height: 30px;
  }

  .chart-toolbar :deep(.v-field) {
    --v-input-control-height: 32px;
    --v-field-input-padding-top: 4px;
    --v-field-padding-bottom: 4px;
  }
</style>
