<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0 ma-0" fluid :style="{ height: EDC_TAB_HEIGHT }">
    <v-layout :style="{ height: EDC_TAB_HEIGHT }">

      <EdcResourceListDrawer
        ref="listDrawer"
        :auto-load-paused="autoLoadPaused"
        :checked-count="checkedCount"
        icon="mdi-code-json"
        :is-selected="isSelected"
        :items="catalogList"
        label="Catalog Dataset"
        label-plural="Catalog Datasets"
        :list-loading="listLoading"
        :page-loading="pageLoading"
        :reload-disabled="!selectedBusinessPartner"
        reload-tooltip="Reload Catalog"
        @load-more="loadMore()"
        @reload="initialize()"
        @select="selectCatalogDataset"
      >
        <template #title>
          <v-select
            v-model="selectedBusinessPartner"
            class="mr-4"
            density="compact"
            hide-details
            :item-props="partner => ({ subtitle: partner.counterPartyId })"
            :item-title="partner => partner.name || partner.counterPartyId"
            :items="businessPartners"
            label="Select Business Partner"
            return-object
            variant="solo"
          />
        </template>

        <!-- Aligned with the Business Partner selection next to the reload button -->
        <template #filter>
          <div class="pl-12 pr-4 pb-3">
            <v-select
              v-model="selectedCatalogFilter"
              density="compact"
              hide-details
              :items="assetTypeFilterItems"
              label="Filter by Asset Type"
              variant="solo"
            />
          </div>
        </template>

        <!-- Without a name, the ID is the title instead of the subtitle -->
        <template #item-title="{ item }">{{ abbreviateAasTerms(edcCatalogDatasetName(item)) || edcResourceId(item) }}</template>

        <template #item-subtitle="{ item }">{{ edcCatalogDatasetName(item) ? edcResourceId(item) : '' }}</template>

        <template #item-tooltip="{ item }">
          <div v-if="edcPropertyText(item, 'displayName')" class="text-body-small mt-1">
            <span class="font-weight-bold">{{ 'Display Name: ' }}</span>
            {{ edcPropertyText(item, 'displayName') }}
          </div>

          <div v-if="edcPropertyText(item, 'name')" class="text-body-small mt-1">
            <span class="font-weight-bold">{{ 'Name: ' }}</span>
            {{ edcPropertyText(item, 'name') }}
          </div>

          <div v-if="edcPropertyText(item, 'description')" class="text-body-small mt-1">
            <span class="font-weight-bold">{{ 'Description: ' }}</span>
            {{ edcPropertyText(item, 'description') }}
          </div>
        </template>

        <!-- The list starts below the selections, so the empty states move up to the height of the ones on the right -->
        <template #empty>
          <v-empty-state
            v-if="selectedBusinessPartner && catalogRequestFailed"
            class="mt-n12"
            icon="mdi-database-alert-outline"
            text="The Catalog of the selected Business Partner could not be requested. Reload the Catalog to try again."
            title="Catalog Not Available"
          >
            <template #media>
              <v-icon size="64" />
            </template>
          </v-empty-state>

          <v-empty-state
            v-else-if="selectedBusinessPartner"
            class="mt-n12"
            icon="mdi-database-off-outline"
            text="The Catalog of the selected Business Partner contains no Datasets of the selected Asset Type"
            title="No Catalog Datasets"
          >
            <template #media>
              <v-icon size="64" />
            </template>
          </v-empty-state>

          <v-empty-state
            v-else
            class="mt-n12"
            icon="mdi-gesture-tap"
            text="Please select a Business Partner to load its Catalog"
            title="Select Business Partner"
          >
            <template #media>
              <v-icon size="64" />
            </template>
          </v-empty-state>
        </template>
      </EdcResourceListDrawer>

      <v-main>
        <CatalogDatasetDetails
          :business-partner="selectedBusinessPartner"
          :catalog-request-failed="catalogRequestFailed"
          :data-push-allowed="dataPushAllowed"
          :dataset="selectedCatalogDataset"
          :list-loading="listLoading"
          :proxy-id="edcProxyId"
          @send-data="sendDataDialog = true"
        />

        <!-- Opens once the Catalog Dataset is selected and the BFF allows pushing, which a dialog restored from the URL has to wait for -->
        <SendDataDialog
          :business-partner="selectedBusinessPartner"
          :catalog-dataset="selectedCatalogDataset"
          :model-value="sendDataDialog && dataPushAllowed && isPushAsset(selectedCatalogDataset)"
          :proxy-id="edcProxyId"
          @update:model-value="sendDataDialog = $event"
        />
      </v-main>

    </v-layout>
  </v-container>
</template>

<script lang="ts" setup>
  import type { CatenaXPartner } from '@/types/Infrastructure'
  import { useSelectedEdcConfig } from '@/composables/SelectedEdcConfig'
  import CatalogDatasetDetails from '@/pages/modules/EclipseDataspaceConnector/components/Catalog/CatalogDatasetDetails.vue'
  import SendDataDialog from '@/pages/modules/EclipseDataspaceConnector/components/Catalog/Dialogs/SendDataDialog.vue'
  import EdcResourceListDrawer from '@/pages/modules/EclipseDataspaceConnector/components/Shared/EdcResourceListDrawer.vue'
  import { abbreviateAasTerms, edcCatalogDatasetName, edcPropertyText } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetName'
  import { useEdcCatalogQuery } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcCatalogQuery'
  import { useEdcDialogRoute } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcDialogRoute'
  import { type EdcVirtualScroll, useEdcPagedList } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPagedList'
  import { edcBffFailureText, useEdcRequestFailureMessage } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcRequestFailure'
  import { edcResourceId, isSameEdcResource } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcResourceId'
  import { useEdcWritePermissions } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcWritePermissions'
  import { assetTypeFilterItems, type AssetTypeFilterValue, isPushAsset } from '@/pages/modules/EclipseDataspaceConnector/data/assetTypeFilters'
  import { EDC_TAB_HEIGHT } from '@/pages/modules/EclipseDataspaceConnector/data/heights'
  import { getCatenaXPartnerKey, normalizeCatenaXPartners } from '@/utils/CatenaXPartnerUtils'

  // Composables
  const { selectedEdcConfig, edcProxyId } = useSelectedEdcConfig()
  const { queryCatalogPage, findCatalogDataset } = useEdcCatalogQuery()
  const { showFailureMessage } = useEdcRequestFailureMessage()
  const { dialogOpen, dialogState } = useEdcDialogRoute()
  const { dataPushAllowed } = useEdcWritePermissions(edcProxyId)

  // Data
  const listDrawer = useTemplateRef<InstanceType<typeof EdcResourceListDrawer>>('listDrawer')

  const selectedBusinessPartner = ref<CatenaXPartner | null>(null)
  const selectedCatalogDataset = ref<any>(null) // `null` if none is selected
  const selectedCatalogFilter = ref<AssetTypeFilterValue>('all')
  // The open dialog is kept in the URL with the EDC and the selection it was opened for, e.g. to return to it after a login
  const sendDataDialog = dialogOpen('send-data', () => ({
    proxy: edcProxyId.value,
    partner: selectedBusinessPartner.value?.id,
    dataset: edcResourceId(selectedCatalogDataset.value),
  }))
  const sendDataProxyId = dialogState('proxy')
  const sendDataPartnerId = dialogState('partner')
  const sendDataDatasetId = dialogState('dataset')

  // Computed properties
  const virtualScrollRef = computed<EdcVirtualScroll | null>(() => listDrawer.value?.virtualScroll ?? null)
  const businessPartners = computed(() => normalizeCatenaXPartners(selectedEdcConfig.value?.partners ?? []))

  // Loaded pages of the catalog, in the order of the provider
  const {
    items: catalogList,
    listLoading,
    pageLoading,
    requestFailed: catalogRequestFailed,
    autoLoadPaused,
    checkedCount,
    reload: reloadCatalog,
    clear: clearCatalog,
    loadMore,
    scrollToItem: scrollToCatalogDataset,
  } = useEdcPagedList<any>({
    virtualScrollRef,
    queryPage: page => queryCatalogPage(edcProxyId.value, selectedBusinessPartner.value!, selectedCatalogFilter.value, page),
    onFailure: failure => showFailureMessage('Failed to request the catalog.', edcBffFailureText(failure)),
  })

  // Watchers
  watch(
    businessPartners,
    partners => {
      // The partner of the current config replaces the selected one with the same ID, e.g. after its address changed
      const selectedPartner = selectedBusinessPartner.value
      const currentPartner = selectedPartner ? partners.find(partner => partner.id === selectedPartner.id) : undefined
      if (selectedPartner && currentPartner) {
        if (!isSamePartnerConfig(currentPartner, selectedPartner)) {
          selectedBusinessPartner.value = currentPartner
        }
        return
      }

      // The Business Partner of a Send Data dialog restored from the URL takes precedence over the default one
      const defaultPartnerId = selectedEdcConfig.value?.defaultPartnerId?.trim() ?? ''
      const partnerId = (sendDataDialog.value ? sendDataPartnerId.value : null) ?? defaultPartnerId
      selectedBusinessPartner.value = partners.find(partner => partner.id === partnerId) ?? null
    },
    { immediate: true },
  )

  // Another EDC, e.g. after switching the infrastructure, has its own catalog, even for the same partner.
  // The selection and the open dialog belong to the previous EDC, its IDs must not reach the new one.
  watch(
    [edcProxyId, selectedBusinessPartner, selectedCatalogFilter],
    ([proxyId, partner], [previousProxyId]) => {
      if (proxyId !== previousProxyId) {
        sendDataDialog.value = false
        // A partner of the previous config waits for the watcher above to replace it, which runs this one again
        if (partner && !businessPartners.value.some(current => isSamePartnerConfig(current, partner))) return
      }
      initialize()
    },
  )

  onMounted(() => {
    initialize()
  })

  async function initialize (): Promise<void> {
    selectedCatalogDataset.value = null

    // Without an address, no list of a previous partner stays visible
    if (!selectedBusinessPartner.value?.counterPartyAddress) {
      clearCatalog()
      await restoreSendDataDialog()
      return
    }

    if (!(await reloadCatalog())) return // A newer request replaces this one
    scrollToCatalogDataset(isSelected)
    await restoreSendDataDialog()
  }

  // Selects the Catalog Dataset of a Send Data dialog restored from the URL, the dialog then opens.
  // Without it, e.g. if the Catalog could not be requested or the dialog was opened for another EDC, the dialog is closed.
  // The dataset may be beyond the loaded pages, then it is requested by its ID.
  async function restoreSendDataDialog (): Promise<void> {
    if (!sendDataDialog.value) return

    const partner = selectedBusinessPartner.value
    const datasetId = sendDataDatasetId.value
    let catalogDataset = null
    if (partner?.counterPartyAddress && datasetId && partner.id === sendDataPartnerId.value && edcProxyId.value === sendDataProxyId.value) {
      catalogDataset = catalogList.value.find(dataset => edcResourceId(dataset) === datasetId)
        ?? await findCatalogDataset(edcProxyId.value, partner, datasetId)
    }
    if (catalogDataset && isPushAsset(catalogDataset)) {
      selectedCatalogDataset.value = catalogDataset
      scrollToCatalogDataset(isSelected)
    } else {
      sendDataDialog.value = false
    }
  }

  function isSamePartnerConfig (partner: CatenaXPartner, other: CatenaXPartner): boolean {
    return partner.id === other.id
      && getCatenaXPartnerKey(partner) === getCatenaXPartnerKey(other)
      && partner.name === other.name
  }

  function selectCatalogDataset (dataset: any): void {
    selectedCatalogDataset.value = isSelected(dataset) ? null : dataset
  }

  function isSelected (dataset: any): boolean {
    return isSameEdcResource(dataset, selectedCatalogDataset.value)
  }

</script>
