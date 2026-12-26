<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-list class="bg-detailsCard" lines="one" nav>
      <IdentificationElement
        :identification-object="assetInfo"
        :identification-title="'Global Asset ID'"
        :v-chip-content="assetObject.assetKind"
      />

      <!-- Points to the DPP Viewer when the DPP API holds a DPP for the selected AAS -->
      <v-divider v-if="dppViewerLocation" />

      <v-alert
        v-if="dppViewerLocation"
        class="ma-2 pa-2"
        color="primary"
        variant="tonal"
      >
        <div class="d-flex align-center ga-2">
          <v-icon icon="mdi-passport" size="32" />
          <span class="text-body-small text-high-emphasis">Digital Product Passport available</span>

          <v-btn
            class="ml-auto flex-shrink-0 px-2"
            color="primary"
            density="compact"
            min-width="0"
            text="Open"
            :to="dppViewerLocation"
            variant="text"
          />
        </div>
      </v-alert>

      <v-divider v-if="assetInfo.id && assetInfo.id.trim() !== ''" />

      <InfoExpansionPanel
        v-if="assetInfo.id && assetInfo.id.trim() !== ''"
        background-color="detailsCard"
        icon="mdi-qrcode"
        title="Global Asset ID QR-Code"
      >
        <GlobalAssetQrCode class="pt-3" :content="assetInfo.id" :margin="3" :scale="4" />
      </InfoExpansionPanel>

      <v-divider
        v-if="
          assetObject.specificAssetIds &&
            Array.isArray(assetObject.specificAssetIds) &&
            assetObject.specificAssetIds.length > 0
        "
        class="mt-2"
      />
      <!-- Specific Asset IDs -->
      <SpecificAssetIds background-color="detailsCard" :specific-asset-ids="assetObject.specificAssetIds" />
      <v-divider v-if="thumbnailSrc" class="mt-2" />

      <v-img
        v-if="thumbnailSrc"
        class="mt-2 rounded"
        contain
        :max-height="thumbnailMaxHeight"
        max-width="100%"
        :src="thumbnailSrc"
      />

      <span
        v-if="thumbnailSrc && thumbnailCaption !== ''"
        class="font-weight-light opacity-60"
        style="font-size: 0.5rem"
      >
        {{ thumbnailCaption }}
      </span>
    </v-list>
  </v-container>
</template>

<script lang="ts" setup>
  import { useTechnicalData_v1_2Utils } from '@/composables/AAS/SubmodelTemplates/TechnicalData_v1_2Utils'
  import { useDppViewerLink } from '@/composables/DppViewerLink'
  import { useUrlUtils } from '@/composables/UrlUtils'
  import { useAASStore } from '@/store/AASDataStore'

  // Composables
  const { getProductImageUrlByAasId: getProductImageUrlByAasIdFromSmTechnicalData } = useTechnicalData_v1_2Utils()
  const { getBlobUrl } = useUrlUtils()
  const dppViewerLocation = useDppViewerLink()

  // Props
  const props = defineProps({
    assetObject: {
      type: Object as any,
      default: {} as any,
    },
  })

  // Stores
  const aasStore = useAASStore()

  // Data
  const thumbnailSrc = ref('' as string)
  const thumbnailMaxHeight = ref(0 as number)
  const thumbnailCaption = ref('' as string)

  // Computed
  const assetInfo = computed(() => {
    return {
      idShort: props.assetObject.assetType || 'Asset',
      id: props.assetObject.globalAssetId,
      modelType: 'Asset',
    }
  })
  const selectedAas = computed(() => aasStore.getSelectedAAS)
  const screenHeight = computed(() => {
    return document.documentElement.clientHeight
  })

  // Watcher
  watch(
    () => props.assetObject,
    () => {
      initialize()
    },
  )
  onMounted(() => {
    window.addEventListener('resize', handleResize)
    initialize()
    handleResize()
  })
  onBeforeUnmount(() => {
    window.removeEventListener('resize', handleResize)
  })

  async function initialize (): Promise<void> {
    if (!props.assetObject || Object.keys(props.assetObject).length === 0) {
      thumbnailSrc.value = ''
      thumbnailCaption.value = ''
      return
    }

    if (
      props.assetObject.defaultThumbnail
      && Object.keys(props.assetObject.defaultThumbnail).length > 0
      && props.assetObject.defaultThumbnail?.path
      && props.assetObject.defaultThumbnail?.path.trim() !== ''
    ) {
      thumbnailSrc.value = await getBlobUrl(
        props.assetObject.defaultThumbnail.path.trim(),
        props.assetObject.defaultThumbnail.isExternal,
      )
      thumbnailCaption.value = ''
    } else {
      const productImageUrlFromSmTechnicalData = await getProductImageUrlByAasIdFromSmTechnicalData(
        selectedAas.value.id,
      )
      if (productImageUrlFromSmTechnicalData && productImageUrlFromSmTechnicalData.url.trim() !== '') {
        thumbnailSrc.value = await getBlobUrl(
          productImageUrlFromSmTechnicalData.url.trim(),
          productImageUrlFromSmTechnicalData.isExternal,
        )
        thumbnailCaption.value = 'Product Image from SM TechnicalData'
      } else {
        thumbnailSrc.value = ''
        thumbnailCaption.value = ''
      }
    }
  }

  function handleResize (): void {
    calcThumbnailMaxHeight()
  }

  function calcThumbnailMaxHeight (): void {
    const toolbarHeight = document.querySelector('.v-toolbar')?.clientHeight as number
    const footerHeight = document.querySelector('.v-footer')?.clientHeight as number
    const closeSidebarHeight = document.querySelector('#closeAasList')?.clientHeight as number
    const titleAasListHeight = document.querySelector('#titleAasList')?.clientHeight as number
    const assetInformationIdentificationHeight = document.querySelector('#assetInformationIdentification')
      ?.clientHeight as number
    const availableHeight = (screenHeight.value
      - (toolbarHeight || 0)
      - (titleAasListHeight || 0)
      - (assetInformationIdentificationHeight || 0)
      - (closeSidebarHeight || 0)
      - (footerHeight || 0)) as number
    if (screenHeight.value < 600) {
      // xs display
      thumbnailMaxHeight.value = 1 * availableHeight
    } else if (screenHeight.value >= 600 && screenHeight.value < 1280) {
      // sm & md display
      thumbnailMaxHeight.value = 0.5 * availableHeight
    } else if (screenHeight.value >= 1280) {
      // lg & xl & xxl display
      thumbnailMaxHeight.value = 0.4 * availableHeight
    }
  }
</script>
