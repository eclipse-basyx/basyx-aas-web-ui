<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-card border class="rfp-details" :rounded="isMobile ? undefined : 'lg'">
    <v-card-title class="d-flex align-center ga-2 bg-cardHeader">
      <span class="text-wrap text-break">{{ requirementsSet.name }}</span>
      <RailwayFireProtectionHazardBadge :code="meta.code" />
      <v-spacer />

      <v-btn
        aria-label="Close"
        icon="mdi-close"
        size="small"
        variant="text"
        @click="emit('close')"
      />
    </v-card-title>

    <v-divider />

    <v-card-text class="d-flex flex-column ga-5">
      <!-- Requirement and hazard level -->
      <v-row density="comfortable">
        <v-col cols="12" sm="7" tag="section">
          <div class="text-label-large mb-1">Requirement</div>
          <div class="text-body-large">{{ requirementsSet.requirement || 'No requirement description' }}</div>
        </v-col>

        <v-col cols="12" sm="5" tag="section">
          <div class="text-label-large mb-1">Hazard level</div>

          <div class="d-flex align-center ga-2">
            <v-icon :color="meta.color" :icon="meta.icon" size="small" />
            <span class="text-body-large">{{ hazardLevelDisplayText(requirementsSet.hazardLevel) }}</span>
          </div>

          <div
            v-if="meta.code !== 'unknown' && requirementsSet.hazardLevel.raw && requirementsSet.hazardLevel.raw !== meta.label"
            class="text-body-small text-medium-emphasis mt-1"
          >
            Value in submodel: {{ requirementsSet.hazardLevel.raw }}
          </div>
        </v-col>
      </v-row>

      <!-- Reports -->
      <section>
        <div class="text-title-medium mb-3">
          {{ requirementsSet.reportLinks.length === 1 ? 'Report' : `Reports (${requirementsSet.reportLinks.length})` }}
        </div>

        <div v-if="requirementsSet.reportLinks.length > 0" class="d-flex flex-column ga-4">
          <template v-for="link in requirementsSet.reportLinks" :key="link.key">
            <RailwayFireProtectionReport
              v-if="link.reportIndex !== null && reports[link.reportIndex]"
              :repair-note="link.status === 'repaired' ? link.note : ''"
              :report="reports[link.reportIndex]"
            />

            <v-alert
              v-else-if="link.status === 'external'"
              density="compact"
              icon="mdi-open-in-new"
              title="External report"
              type="info"
              variant="tonal"
            >
              <a
                v-if="isWebLink(link.url)"
                class="text-body-medium text-break"
                :href="link.url"
                rel="noopener noreferrer"
                target="_blank"
              >{{ link.url }}</a>

              <span v-else class="text-body-medium text-break">{{ link.url }}</span>
            </v-alert>

            <v-alert
              v-else
              density="compact"
              icon="mdi-link-variant-off"
              title="Report reference could not be resolved"
              type="warning"
              variant="tonal"
            >
              <div v-if="link.note" class="text-body-small">{{ link.note }}</div>

              <div v-if="link.keys" class="text-body-small text-break mt-1">
                Reference: <code>{{ link.keys }}</code>
              </div>
            </v-alert>
          </template>
        </div>

        <v-alert
          v-else
          density="compact"
          text="This requirement set does not reference any report."
          type="info"
          variant="tonal"
        />
      </section>
    </v-card-text>
  </v-card>
</template>

<script lang="ts" setup>
  import type { FireReport, RequirementsSet } from '../types'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { hazardLevelDisplayText, hazardLevelMeta } from '../utils/hazardLevel'
  import { isWebLink } from '../utils/presentation'

  defineOptions({
    name: 'RailwayFireProtectionDetails',
  })

  // Props
  const props = defineProps<{
    requirementsSet: RequirementsSet
    reports: FireReport[]
  }>()

  // Emits
  const emit = defineEmits<{
    close: []
  }>()

  // Stores
  const navigationStore = useNavigationStore()

  // Computed properties
  const isMobile = computed(() => navigationStore.getIsMobile)

  const meta = computed(() => hazardLevelMeta(props.requirementsSet.hazardLevel.code))
</script>
