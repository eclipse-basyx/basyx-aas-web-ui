<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <InfoExpansionPanel
      v-if="specificAssetIds && Array.isArray(specificAssetIds) && specificAssetIds.length > 0"
      :background-color="backgroundColor"
      :count="specificAssetIds.length"
      expanded
      title="Specific Asset IDs"
    >
      <div v-for="(specificAssetId, index) in specificAssetIds" :key="index">
        <v-list-item class="pa-0 pt-2" min-height="0">
          <v-list-item-title>
            <span class="mr-1">{{ specificAssetId.name + ':' }}</span>

            <CopyableValue
              class="text-body-small"
              :copy-title="specificAssetId.name"
              :value="specificAssetId.value"
            />
          </v-list-item-title>
        </v-list-item>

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
</script>
