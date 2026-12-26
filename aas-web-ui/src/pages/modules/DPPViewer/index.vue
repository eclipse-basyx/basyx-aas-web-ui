<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <!-- From md up the page fits the window: the header stays, only the section content scrolls -->
  <v-container class="pa-3 pa-md-4" :style="mdAndUp ? { height: 'calc(100vh - 106px)' } : undefined">
    <div class="mx-auto d-flex flex-column" :class="{ 'h-100': mdAndUp }" style="max-width: 1280px">
      <v-card border class="pa-4 mb-4 flex-shrink-0" rounded="lg">
        <v-card-title class="d-flex align-center ga-2 text-h5">
          Digital Product Passport

          <v-chip
            v-if="granularity"
            class="ml-auto flex-shrink-0"
            color="primary"
            size="small"
            :text="granularity"
          />
        </v-card-title>

        <v-card-text>
          <v-skeleton-loader v-if="isLoading" type="list-item-two-line@4" />

          <v-alert
            v-else-if="!dpp"
            icon="mdi-alert-outline"
            text="The DPP API holds no Digital Product Passport for the selected AAS."
            type="warning"
            variant="tonal"
          />

          <v-row v-else align="center" class="ma-0" justify="space-between">
            <v-col class="pa-2" cols="12" md="9">
              <v-row dense>
                <v-col v-for="field in metadataFields" :key="field.label" cols="12" sm="6">
                  <div class="text-body-small opacity-60">{{ field.label }}</div>

                  <v-chip
                    v-if="field.field === 'dppStatus'"
                    class="mt-1"
                    :color="getDppStatusColor(field.value)"
                    size="small"
                    :text="field.value"
                  />

                  <div v-else class="text-body-medium text-break">{{ field.value }}</div>
                </v-col>
              </v-row>
            </v-col>

            <v-col class="pa-2 d-flex justify-center justify-md-end" cols="12" md="3">
              <v-sheet border class="pa-2" min-width="132" rounded="lg">
                <GlobalAssetQrCode
                  v-if="productId"
                  :content="productId"
                  :margin="2"
                  :scale="4"
                  style="width: 116px; height: 116px"
                />

                <v-icon v-else class="ma-8" color="medium-emphasis" size="36">mdi-qrcode-off</v-icon>
              </v-sheet>
            </v-col>
          </v-row>
        </v-card-text>
      </v-card>

      <!-- One tab per content section, i.e. per field the DPP Metadata does not specify; on the side from md up.
           The tabs sit flush in the card, so its rounded corner clips the first tab. -->
      <v-card
        v-if="activeSection"
        border
        class="d-flex flex-column flex-md-row overflow-hidden"
        rounded="lg"
        style="min-height: 0"
      >
        <v-tabs
          v-model="activeSectionId"
          :class="mdAndUp ? 'flex-shrink-0 border-e' : 'border-b'"
          color="primary"
          :direction="mdAndUp ? 'vertical' : 'horizontal'"
          :hide-slider="mdAndUp"
          show-arrows
        >
          <v-tab
            v-for="section in sections"
            :key="section.id"
            :class="{ 'justify-start': mdAndUp }"
            :text="section.label"
            :value="section.id"
            :variant="mdAndUp && section.id === activeSection.id ? 'tonal' : 'text'"
          />
        </v-tabs>

        <DppSection
          :key="activeSection.id"
          class="flex-1-1"
          :section="activeSection"
          :style="{ minWidth: 0, overflowY: mdAndUp ? 'auto' : undefined }"
        />
      </v-card>
    </div>
  </v-container>
</template>

<script lang="ts" setup>
  import { useDisplay } from 'vuetify'
  import { useDppApiClient } from '@/composables/Client/DppApiClient'
  import DppSection from '@/pages/modules/DPPViewer/DppSection.vue'
  import { getDppMetadataFields, getDppSections, getDppStatusColor } from '@/pages/modules/DPPViewer/dppSections'
  import { useAASStore } from '@/store/AASDataStore'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'

  defineOptions({
    inheritAttrs: false,
    moduleTitle: 'DPP Viewer',
    isDesktopModule: true,
    isMobileModule: true,
    needsInfrastructureEndpoints: ['DppApi'],
    supportedInfrastructureTemplates: ['full'],
    preserveRouteQuery: true,
    isOnlyVisibleWithSelectedAas: true,
  })

  const aasStore = useAASStore()
  const infrastructureStore = useInfrastructureStore()
  const { fetchDpp } = useDppApiClient()
  const { mdAndUp } = useDisplay()

  const dpp = ref<Record<string, unknown>>()
  const isLoading = ref(false)
  const activeSectionId = ref<string>()
  let generation = 0

  const selectedAas = computed(() => aasStore.getSelectedAAS)
  const metadataFields = computed(() => (dpp.value ? getDppMetadataFields(dpp.value) : []))
  const sections = computed(() => (dpp.value ? getDppSections(dpp.value) : []))
  const activeSection = computed(() =>
    sections.value.find(section => section.id === activeSectionId.value) ?? sections.value[0],
  )
  const granularity = computed(() => (typeof dpp.value?.granularity === 'string' ? dpp.value.granularity.trim() : ''))
  const productId = computed(() =>
    typeof dpp.value?.uniqueProductIdentifier === 'string' ? dpp.value.uniqueProductIdentifier.trim() : '',
  )

  watch(
    [
      () => selectedAas.value?.id,
      () => selectedAas.value?.assetInformation?.globalAssetId,
      () => infrastructureStore.getDppApiURL,
    ],
    loadDpp,
    { immediate: true },
  )

  async function loadDpp (): Promise<void> {
    const current = ++generation
    dpp.value = undefined
    activeSectionId.value = undefined
    const aasId = selectedAas.value?.id
    if (typeof aasId !== 'string' || aasId.trim() === '') {
      isLoading.value = false
      return
    }

    isLoading.value = true
    const result = await fetchDpp(aasId, selectedAas.value?.assetInformation?.globalAssetId)
    // A late answer for a previously selected AAS is dropped
    if (current === generation) {
      dpp.value = result
      isLoading.value = false
    }
  }
</script>
