<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-list-item
      v-if="semanticIdObject && Object.keys(semanticIdObject).length > 0"
      :class="semanticTitle && semanticTitle.trim().length > 0 && !small ? '' : 'pa-0'"
    >
      <!-- Tooltip with SemanticId -->
      <v-tooltip activator="parent" transition="slide-x-transition">
        <div v-for="(semanticId, i) in semanticIdObject.keys" :key="i" class="text-body-small">
          <span class="font-weight-bold">{{ '(' + semanticId.type + ') ' }}</span>{{ semanticId.value }}
        </div>
      </v-tooltip>
      <!-- SemanticIId Title -->
      <template v-if="semanticTitle && semanticTitle.trim().length > 0" #title>
        <div class="mt-1" :class="small ? 'text-body-small' : 'text-title-small '">{{ semanticTitle + ':' }}</div>
      </template>
      <!-- SemanticId List -->
      <v-list-item-subtitle v-for="(semanticId, i) in semanticIdObject.keys" :key="i">
        <div class="pt-2">
          <v-chip border class="mr-2" label size="x-small">{{ semanticId.type }}</v-chip>
          <span>{{ semanticId.value }}</span>
        </div>
      </v-list-item-subtitle>
    </v-list-item>
  </v-container>
</template>

<script setup lang="ts">
  // Props
  defineProps({
    semanticIdObject: {
      type: Object as any,
      default: {} as any,
    },
    semanticTitle: {
      type: String,
      default: 'Semantic ID',
    },
    small: {
      type: Boolean,
      default: false,
    },
  })
</script>
