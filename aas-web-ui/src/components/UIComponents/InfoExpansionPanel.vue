<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-expansion-panels v-model="openPanel" class="mb-n2">
    <v-expansion-panel
      :color="backgroundColor"
      elevation="0"
      static
      tile
      value="panel"
    >
      <v-expansion-panel-title class="px-2 py-2">
        <v-icon v-if="icon" class="mr-2" :icon="icon" size="small" />

        <span :class="small ? 'text-body-small' : 'text-title-small'">
          {{ count > 0 ? `${title} (${count})` : title }}
        </span>
      </v-expansion-panel-title>

      <v-expansion-panel-text :class="'bg-' + backgroundColor">
        <slot />
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
</template>

<script setup lang="ts">
  // Props
  const props = defineProps({
    title: {
      type: String,
      default: '',
    },
    icon: {
      type: String,
      default: '',
    },
    small: {
      type: Boolean,
      default: false,
    },
    backgroundColor: {
      type: String,
      default: '',
    },
    expanded: {
      type: Boolean,
      default: false,
    },
    count: {
      type: Number,
      default: 0,
    },
  })

  // Data
  const openPanel = ref<string | undefined>(props.expanded ? 'panel' : undefined)
</script>

<style lang="css" scoped>
    .v-expansion-panel-text :deep(.v-expansion-panel-text__wrapper) {
        padding-left: 8px !important;
        padding-right: 8px !important;
        padding-top: 0px !important;
        padding-bottom: 12px !important;
    }

    /* Mouse users get denser headers; touch keeps the 48px tap target */
    @media (pointer: fine) {
        .v-expansion-panel-title {
            min-height: 40px;
        }
    }
</style>
