<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-list-item v-if="identificationObject && Object.keys(identificationObject).length > 0">
      <!-- Tooltip with ID and idShort -->
      <div>
        <div class="d-flex justify-space-between align-center ga-2">
          <v-tooltip activator="parent" transition="slide-x-transition">
            <div
              v-if="
                identificationObject?.id &&
                  !['SubmodelElementCollection', 'SubmodelElementList', 'Entity'].includes(
                    identificationObject.modelType
                  )
              "
              class="text-body-small"
            >
              <span class="font-weight-bold">{{ identificationTitle + ': ' }}</span>{{ identificationObject['id'] }}
            </div>

            <div
              v-if="
                identificationObject?.idShort &&
                  (!identificationObject?.modelType || identificationObject.modelType !== 'Asset')
              "
              class="text-body-small"
            >
              <span class="font-weight-bold">{{ idShortTitle + ': ' }}</span>{{ identificationObject['idShort'] }}
            </div>
          </v-tooltip>

          <template v-if="identificationObject.modelType !== 'ConceptDescription'">
            <v-list-item-title>
              <div class="text-primary text-body-large text-truncate">
                {{ nameToDisplay(identificationObject, 'en', defaultName) }}
              </div>
            </v-list-item-title>
            <!-- modelType -->
            <v-chip v-if="vChipContent" class="flex-shrink-0" color="primary" size="x-small">{{ vChipContent }}</v-chip>

            <v-chip
              v-else-if="identificationObject?.modelType && identificationObject.modelType.trim() !== ''"
              class="flex-shrink-0"
              color="primary"
              size="x-small"
            >
              {{ identificationObject.modelType }}
            </v-chip>
          </template>
        </div>
        <!-- ID -->
        <v-list-item
          v-if="
            identificationObject?.id &&
              !['SubmodelElementCollection', 'SubmodelElementList', 'Entity'].includes(
                identificationObject.modelType
              )
          "
          class="pa-0 mt-0"
          min-height="0"
        >
          <v-list-item-title>
            <div>
              {{ identificationTitle + ':' }}
            </div>
          </v-list-item-title>

          <v-list-item-subtitle>
            <CopyableValue :copy-title="identificationTitle" :value="identificationObject.id" />
          </v-list-item-subtitle>
        </v-list-item>
        <!-- idShort -->
        <v-list-item
          v-if="
            identificationObject?.idShort &&
              (!identificationObject?.modelType || identificationObject.modelType !== 'Asset')
          "
          class="pa-0 mt-0"
          min-height="0"
        >
          <v-list-item-title>
            <div>{{ idShortTitle + ':' }}</div>
          </v-list-item-title>

          <v-list-item-subtitle>
            <CopyableValue :copy-title="idShortTitle" :value="identificationObject.idShort" />
          </v-list-item-subtitle>
        </v-list-item>
      </div>
    </v-list-item>
  </v-container>
</template>

<script setup lang="ts">
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'

  // Composables
  const { nameToDisplay } = useReferableUtils()

  // Props
  defineProps({
    identificationObject: {
      type: Object as any,
      default: {} as any,
    },
    vChipContent: {
      type: String,
      default: '',
    },
    identificationTitle: {
      type: String,
      default: 'Identification (ID)',
    },
    idShortTitle: {
      type: String,
      default: 'ID short',
    },
    defaultName: {
      type: String,
      default: '',
    },
  })
</script>
