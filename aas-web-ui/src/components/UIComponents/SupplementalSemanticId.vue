<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <InfoExpansionPanel
      v-if="
        supplementalSemanticIdsArray &&
          Array.isArray(supplementalSemanticIdsArray) &&
          supplementalSemanticIdsArray.length > 0
      "
      :background-color="backgroundColor"
      :count="supplementalSemanticIdsArray.length"
      :small="small"
      :title="supplementalSemanticIdsTitle"
    >
      <!-- SupplementalSemanticIds List -->
      <template
        v-for="(supplementalSemanticId, supplementalSemanticIdIndex) in supplementalSemanticIdsArray"
        :key="supplementalSemanticIdIndex"
      >
        <SemanticId
          v-if="
            supplementalSemanticId &&
              supplementalSemanticId.keys &&
              supplementalSemanticId.keys.length > 0
          "
          :semantic-id-object="supplementalSemanticId"
          :semantic-title="''"
          :small="false"
        />

        <v-divider
          v-if="supplementalSemanticIdIndex < supplementalSemanticIdsArray.length - 1"
          class="my-2"
          opacity="0.05"
        />
      </template>
    </InfoExpansionPanel>
  </v-container>
</template>

<script setup lang="ts">
  // Props
  defineProps({
    supplementalSemanticIdsArray: {
      type: Array<any>,
      default: [] as Array<any>,
    },
    supplementalSemanticIdsTitle: {
      type: String,
      default: 'Supplemental Semantic ID',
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
