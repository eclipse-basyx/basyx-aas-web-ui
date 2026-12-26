<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-card color="rgba(0,0,0,0)" elevation="0">
      <!-- Title bar -->
      <v-card-title style="padding: 15px 16px 16px">
        <div class="d-flex align-center">
          <v-btn-toggle
            class="pa-0 ma-0"
            color="primary"
            density="compact"
            divided
            mandatory
            :model-value="componentToShow"
            style="height: 32px !important"
            variant="outlined"
            @update:model-value="selectView"
          >
            <v-btn class="ma-0" value="SMEView">
              <v-icon start>mdi-folder-edit-outline</v-icon>
              <span class="hidden-sm-and-down">Element Details</span>
            </v-btn>

            <!-- On a DPP metadata submodel, the DPP Viewer takes the place of the visualization -->
            <v-btn v-if="dppViewerLocation" class="ma-0" value="DPPViewer">
              <v-icon start>mdi-passport</v-icon>
              <span class="hidden-sm-and-down">Open DPP Viewer</span>
            </v-btn>

            <v-btn v-else class="ma-0" value="Visualization">
              <v-icon start>mdi-folder-star-outline</v-icon>
              <span class="hidden-sm-and-down">Visualization</span>
            </v-btn>

            <v-btn class="ma-0" value="JSONView">
              <v-icon start>mdi-code-block-braces</v-icon>
              <span class="hidden-sm-and-down">JSON</span>
            </v-btn>

            <v-btn class="ma-0" value="UMLView">
              <v-icon start>mdi-sitemap-outline</v-icon>
              <span class="hidden-sm-and-down">UML</span>
            </v-btn>
          </v-btn-toggle>
        </div>
      </v-card-title>

      <v-divider />

      <v-card-text style="overflow-y: auto; height: calc(100svh - 170px)">
        <template
          v-if="
            ((selectedAAS && Object.keys(selectedAAS).length > 0) ||
              ['SMViewer', 'SMEditor'].includes(route.name as string)) &&
              selectedNode &&
              Object.keys(selectedNode).length > 0
          "
        >
          <SubmodelElementView v-if="componentToShow === 'SMEView'" />
          <SubmodelElementVisualization v-else-if="componentToShow === 'Visualization'" />
          <SubmodelElementJSONView v-else-if="componentToShow === 'JSONView'" />
          <SubmodelElementUMLView v-else-if="componentToShow === 'UMLView'" />
        </template>

        <v-empty-state
          v-else-if="
            ['AASViewer', 'AASEditor', 'AASSubmodelViewer'].includes(route.name as string) &&
              (!selectedAAS || Object.keys(selectedAAS).length === 0)
          "
          class="text-divider"
          text="Select an AAS to view its Submodels and Submodel Elements"
          title="No selected AAS"
        />

        <v-empty-state
          v-else-if="!selectedNode || Object.keys(selectedNode).length === 0"
          class="text-divider"
          text="Select a Submodel / Submodel Element to view"
          title="No selected Submodel / Submodel Element"
        />
      </v-card-text>
    </v-card>
  </v-container>
</template>

<script lang="ts" setup>
  import { useRoute, useRouter } from 'vue-router'
  import { DPP_METADATA_SEMANTIC_ID, useDppViewerLink } from '@/composables/DppViewerLink'
  import { useAASStore } from '@/store/AASDataStore'
  import { checkSemanticId } from '@/utils/AAS/SemanticIdUtils'

  // Vue Router
  const route = useRoute()
  const router = useRouter()

  // Stores
  const aasStore = useAASStore()

  // Composables
  const dppViewerLink = useDppViewerLink()

  // Data
  const validViews = new Set(['SMEView', 'Visualization', 'JSONView', 'UMLView'])
  const componentToShow = ref(
    validViews.has(route.query.view as string) ? (route.query.view as string) : 'SMEView',
  )

  // Watch for external query param changes (e.g., browser back/forward)
  watch(
    () => route.query.view,
    newView => {
      if (newView && validViews.has(newView as string)) {
        componentToShow.value = newView as string
      }
    },
  )

  // Computed Properties
  const selectedAAS = computed(() => aasStore.getSelectedAAS)
  const selectedNode = computed(() => aasStore.getSelectedNode)
  const dppViewerLocation = computed(() =>
    checkSemanticId(selectedNode.value, DPP_METADATA_SEMANTIC_ID) ? dppViewerLink.value : undefined,
  )

  // Methods

  function selectView (value: string): void {
    // The DPP Viewer opens as its own page instead of a view here
    if (value === 'DPPViewer') {
      if (dppViewerLocation.value) {
        router.push(dppViewerLocation.value)
      }
      return
    }
    componentToShow.value = value
    updateQueryParam(value)
  }

  function updateQueryParam (value: string): void {
    router.replace({
      query: {
        ...route.query,
        view: value,
      },
    })
  }
</script>
