<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <EdcResourceTab
    ref="resourceTab"
    :create-actions="createActions"
    icon="mdi-code-json"
    label="Asset"
    label-plural="Assets"
    :query-page="(proxyId, page) => queryAssetsOfTypePage(proxyId, selectedAssetTypeFilter, page)"
    :update="updateAsset"
  >
    <template #filter>
      <v-select
        v-model="selectedAssetTypeFilter"
        density="compact"
        hide-details
        :items="assetTypeFilterItems"
        label="Filter by Asset Type"
        variant="outlined"
      />
    </template>

    <!-- Without a name, the ID is the title instead of the subtitle -->
    <template #item-title="{ item }">
      {{ abbreviateAasTerms(edcAssetName(item)) || item['@id'] }}
    </template>

    <template #item-subtitle="{ item }">
      {{ edcAssetName(item) ? item['@id'] : '' }}
    </template>

    <template #dialogs="{ proxyId, onCreated }">
      <CreateAssetDialog
        v-model="createAssetDialog"
        :proxy-id="proxyId"
        @assets-created="assetId => onCreated(assetId, { keepSelection: true })"
      />

      <CreateAssetDialog
        v-model="createAssetFromTemplateDialog"
        from-template
        :proxy-id="proxyId"
        @assets-created="assetId => onCreated(assetId, { keepSelection: true })"
      />

      <CreateAssetFromInfrastructureDialog
        v-model="createAssetFromInfrastructureDialog"
        :proxy-id="proxyId"
        @assets-created="onCreated"
      />
    </template>

    <!-- Deletes the contracts referencing the asset as well -->
    <template #delete-dialog="{ dialog, proxyId, onDeleted }">
      <DeleteAssetDialog
        v-model="dialog.open"
        :asset="dialog.resource"
        :proxy-id="proxyId"
        @deleted="onDeleted"
      />
    </template>
  </EdcResourceTab>
</template>

<script lang="ts" setup>
  import { useCatenaXEdcClient } from '@/composables/Client/CatenaXEdcClient'
  import CreateAssetDialog from '@/pages/modules/EclipseDataspaceConnector/components/Assets/Dialogs/CreateAssetDialog.vue'
  import CreateAssetFromInfrastructureDialog from '@/pages/modules/EclipseDataspaceConnector/components/Assets/Dialogs/CreateAssetFromInfrastructureDialog.vue'
  import DeleteAssetDialog from '@/pages/modules/EclipseDataspaceConnector/components/Assets/Dialogs/DeleteAssetDialog.vue'
  import EdcResourceTab from '@/pages/modules/EclipseDataspaceConnector/components/Shared/EdcResourceTab.vue'
  import { abbreviateAasTerms, edcAssetName } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetName'
  import { useEdcAssetTypeQuery } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetTypeQuery'
  import { useEdcDialogRoute } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcDialogRoute'
  import { assetTypeFilterItems, type AssetTypeFilterValue } from '@/pages/modules/EclipseDataspaceConnector/data/assetTypeFilters'

  // Composables
  const { updateAsset } = useCatenaXEdcClient()
  const { queryAssetsOfTypePage } = useEdcAssetTypeQuery()
  const { dialogOpen } = useEdcDialogRoute()

  // Data
  const resourceTab = useTemplateRef<InstanceType<typeof EdcResourceTab>>('resourceTab')
  const selectedAssetTypeFilter = ref<AssetTypeFilterValue>('all')
  // The open dialog is kept in the URL, e.g. to return to it after a login
  const createAssetDialog = dialogOpen('create-asset')
  const createAssetFromTemplateDialog = dialogOpen('create-asset-from-template')
  const createAssetFromInfrastructureDialog = dialogOpen('create-asset-from-infrastructure')

  const createActions = [
    { title: 'Create Asset', tooltip: 'Create a new asset', onClick: () => (createAssetDialog.value = true) },
    { title: 'Create Asset from Template', tooltip: 'Create a new asset from Template', onClick: () => (createAssetFromTemplateDialog.value = true) },
    { title: 'Create Asset from AAS Infrastructure', tooltip: 'Create a new asset from an AAS of a preconfigured infrastructure', onClick: () => (createAssetFromInfrastructureDialog.value = true) },
  ]

  // Watchers
  watch(selectedAssetTypeFilter, () => {
    resourceTab.value?.loadResources()
  })
</script>
