<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <InfoExpansionPanel
      v-if="qualifierArray && Array.isArray(qualifierArray) && qualifierArray.length > 0"
      :background-color="backgroundColor"
      :count="qualifierArray.length"
      :small="small"
      :title="qualifierTitle"
    >
      <template v-for="(qualifier, index) in qualifierArray" :key="index">
        <div class="d-flex align-start">
          <div class="flex-grow-1" style="min-width: 0">
            <!-- Qualifier SemanticId -->
            <SemanticId
              v-if="qualifier.semanticId?.keys?.length > 0"
              class="ml-n2"
              :semantic-id-object="qualifier.semanticId"
              :semantic-title="'Semantic ID'"
            />
            <!-- Qualifier Type -->
            <div v-if="qualifier.type && !isEmptyString(qualifier.type)" class="pt-2">
              <span class="text-title-small mr-2">{{ 'Type:' }}</span>

              <v-chip border label size="x-small">{{ qualifier.type }}</v-chip>
            </div>
            <!-- Qualifier Value Type -->
            <div v-if="qualifier.valueType && !isEmptyString(qualifier.valueType)" class="pt-2">
              <span class="text-title-small mr-2">{{ 'Value Type:' }}</span>

              <v-chip border label size="x-small">{{ qualifier.valueType }}</v-chip>
            </div>
            <!-- Qualifier Value -->
            <div v-if="qualifier.value && !isEmptyString(qualifier.value)" class="pt-2">
              <span class="text-title-small mr-2">{{ 'Value:' }}</span>

              <span class="text-body-small text-medium-emphasis text-break">{{ qualifier.value }}</span>
            </div>
          </div>
          <!-- Qualifier Kind -->
          <v-chip
            v-if="qualifier.kind && !isEmptyString(qualifier.kind)"
            class="flex-shrink-0 ml-3 mt-2"
            color="primary"
            size="x-small"
          >
            {{ qualifier.kind }}
          </v-chip>
        </div>

        <v-divider v-if="index < qualifierArray.length - 1" class="my-2" opacity="0.05" />
      </template>
    </InfoExpansionPanel>
  </v-container>
</template>

<script setup lang="ts">
  import { isEmptyString } from '@/utils/StringUtils'

  // Props
  defineProps({
    qualifierArray: {
      type: Object as any,
      default: {} as any,
    },
    qualifierTitle: {
      type: String,
      default: 'Qualifiers',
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
