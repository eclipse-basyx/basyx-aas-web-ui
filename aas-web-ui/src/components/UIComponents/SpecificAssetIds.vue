<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <InfoExpansionPanel
      v-if="specificAssetIds && Array.isArray(specificAssetIds) && specificAssetIds.length > 0"
      :background-color="backgroundColor"
      expanded
      title="Specific Asset IDs"
    >
      <div v-for="(specificAssetId, index) in specificAssetIds" :key="index">
        <v-list-item-title class="pt-2">
          <v-hover v-slot="{ isHovering, props }">
            <div
              v-bind="props"
              class="text-body-small"
              :class="isHovering ? 'cursor-pointer' : ''"
              @click="
                copyToClipboard(specificAssetId.value, specificAssetId.name, getCopyIconAsRef())
              "
            >
              <span class="text-title-small">{{ specificAssetId.name + ': ' }}</span>

              <v-icon
                v-if="isHovering"
                class="mr-1"
                color="subtitleText"
                size="x-small"
              >mdi-clipboard-file-outline</v-icon>

              <span>{{ specificAssetId.value }}</span>
            </div>
          </v-hover>
        </v-list-item-title>

        <SemanticId
          v-if="
            Array.isArray(specificAssetId?.semanticId?.keys) &&
              specificAssetId.semanticId.keys.length > 0
          "
          :semantic-id-object="specificAssetId.semanticId"
          :semantic-title="specificAssetId.semanticId.keys.length > 0 ? 'Semantic IDs' : 'Semantic ID:'"
          :small="true"
        />

        <v-divider v-if="index < specificAssetIds.length - 1" class="mt-2" opacity="0.05" />
      </div>
    </InfoExpansionPanel>
  </v-container>
</template>

<script setup lang="ts">
  import type { Ref } from 'vue'
  import { useClipboardUtil } from '@/composables/ClipboardUtil'

  // Composables
  const { copyToClipboard } = useClipboardUtil()

  // Props
  defineProps({
    specificAssetIds: {
      type: Array<any>,
      default: [] as Array<any>,
    },
    backgroundColor: {
      type: String,
      default: '',
    },
  })

  // Data
  const copyIcon = ref<string>('mdi-clipboard-file-outline')
  function getCopyIconAsRef (): Ref {
    return copyIcon
  }
</script>
