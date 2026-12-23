<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-expansion-panels
      v-if="displayNameArray && Array.isArray(displayNameArray) && displayNameArray.length > 0"
      class="mb-n2"
    >
      <v-expansion-panel :color="backgroundColor" elevation="0" static tile>
        <v-expansion-panel-title class="px-2">
          <span :class="small ? 'text-body-small' : 'text-title-small '">
            {{ displayNameTitle }}
          </span>
        </v-expansion-panel-title>

        <v-expansion-panel-text :class="'bg-' + backgroundColor">
          <v-list-item class="pa-0">
            <!-- Tooltip with DisplayName -->
            <v-tooltip activator="parent" transition="slide-x-transition">
              <div v-for="(displayName, i) in displayNameArray" :key="i" class="text-body-small">
                <span class="font-weight-bold">{{ displayName.language + ': ' }}</span>{{ displayName.text }}
              </div>
            </v-tooltip>
            <!-- DisplayNames List (different Languages) -->
            <v-list-item-subtitle v-for="(displayName, i) in displayNameArray" :key="i">
              <div class="pt-2">
                <v-chip border class="mr-2" label size="x-small">{{
                  displayName.language ? displayName.language : 'no-lang'
                }}</v-chip>

                <span>{{ displayName.text }}</span>
              </div>
            </v-list-item-subtitle>
          </v-list-item>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </v-container>
</template>

<script setup lang="ts">
  // Props
  defineProps({
    displayNameArray: {
      type: Object as any,
      default: {} as any,
    },
    displayNameTitle: {
      type: String,
      default: 'Display Name',
    },
    small: {
      type: Boolean,
      default: false,
    },
    backgroundColor: {
      type: String,
      default: '',
    },
  })
</script>

<style lang="css" scoped>
    .v-expansion-panel-text :deep(.v-expansion-panel-text__wrapper) {
        padding-left: 8px !important;
        padding-right: 8px !important;
        padding-top: 0px !important;
        padding-bottom: 12px !important;
    }
</style>
