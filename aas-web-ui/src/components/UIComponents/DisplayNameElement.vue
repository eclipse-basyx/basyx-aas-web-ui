<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <InfoExpansionPanel
      v-if="displayNameArray && Array.isArray(displayNameArray) && displayNameArray.length > 0"
      :background-color="backgroundColor"
      :count="displayNameArray.length"
      :small="small"
      :title="displayNameTitle"
    >
      <v-list-item class="pa-0" min-height="0">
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
    </InfoExpansionPanel>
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
