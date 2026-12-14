<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <DeleteEdcResourceDialog
    v-model="deleteDialog"
    :delete="deleteAssetAndContracts"
    label="Asset"
    :loading="referencingContractsLoading"
    :proxy-id="proxyId"
    :resource="asset"
    @deleted="emit('deleted')"
  >
    <v-alert
      v-if="referencingContractsFailed"
      border="start"
      class="mt-3"
      color="warning"
      variant="tonal"
    >
      The contracts referencing this asset could not be checked. They are checked again when the asset is deleted.
    </v-alert>

    <v-alert
      v-if="contractsToDelete.length > 0"
      border="start"
      class="mt-3"
      color="warning"
      variant="tonal"
    >
      <div class="font-weight-bold mb-1">
        {{ contractsToDelete.length > 1 ? 'The following contracts reference' : 'The following contract references' }} this asset and will be deleted after it:
      </div>

      <v-list
        class="bg-transparent pa-0"
        density="compact"
      >
        <v-list-item
          v-for="contract in contractsToDelete"
          :key="contract['@id']"
          class="pa-0"
        >
          <span class="font-weight-bold text-primary">{{ contract['@id'] }}</span>
        </v-list-item>
      </v-list>
    </v-alert>

    <v-alert
      v-if="contractsToUpdate.length > 0"
      border="start"
      class="mt-3"
      color="info"
      variant="tonal"
    >
      <div class="font-weight-bold mb-1">
        The asset will be removed from the following contract{{ contractsToUpdate.length > 1 ? 's' : '' }}, which also name other assets:
      </div>

      <v-list
        class="bg-transparent pa-0"
        density="compact"
      >
        <v-list-item
          v-for="{ contract, otherAssetIds } in contractsToUpdate"
          :key="contract['@id']"
          class="pa-0"
        >
          <span class="font-weight-bold text-primary">{{ contract['@id'] }}</span>
          <span> keeps {{ otherAssetIds.join(', ') }}</span>
        </v-list-item>
      </v-list>
    </v-alert>

    <div v-if="contractsToDelete.length > 0 || contractsToUpdate.length > 0" class="text-caption mt-2">
      The contracts are checked again when the asset is deleted, so changes made meanwhile are included.
    </div>
  </DeleteEdcResourceDialog>
</template>

<script lang="ts" setup>
  import { type CatenaXEdcResult, useCatenaXEdcClient } from '@/composables/Client/CatenaXEdcClient'
  import { DEFAULT_EDC_PROXY_ID } from '@/composables/SelectedEdcConfig'
  import DeleteEdcResourceDialog from '@/pages/modules/EclipseDataspaceConnector/components/Shared/DeleteEdcResourceDialog.vue'
  import {
    namesAnyAsset,
    otherNamedAssetIds,
    withoutAsset,
  } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetsSelector'
  import { queryAllEdcPages } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPaging'
  import {
    edcRequestFailureText,
    useEdcRequestFailureMessage,
  } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcRequestFailure'

  const props = withDefaults(defineProps<{
    asset: any
    proxyId?: string
  }>(), {
    proxyId: DEFAULT_EDC_PROXY_ID,
  })

  const emit = defineEmits<{
    (event: 'deleted'): void
  }>()

  const deleteDialog = defineModel<boolean>({ required: true })

  // Composables
  const { deleteAsset, queryContractDefinitions, updateContractDefinition, deleteContractDefinition } = useCatenaXEdcClient()
  const { showFailureMessage } = useEdcRequestFailureMessage()

  // Data
  const referencingContracts = ref<any[]>([])
  const referencingContractsLoading = ref(false)
  const referencingContractsFailed = ref(false)

  // Computed
  // A preview: deleting the asset loads the contracts again and changes those
  const contractChanges = computed(() => planContractChanges(referencingContracts.value, props.asset['@id']))
  const contractsToUpdate = computed(() => contractChanges.value.toUpdate)
  const contractsToDelete = computed(() => contractChanges.value.toDelete)

  // Watchers
  watch(
    () => deleteDialog.value,
    async value => {
      if (value) {
        await loadReferencingContracts()
      } else {
        referencingContracts.value = []
      }
    },
  )

  async function loadReferencingContracts (): Promise<void> {
    referencingContracts.value = []
    referencingContractsFailed.value = false
    if (!props.asset?.['@id']) return

    referencingContractsLoading.value = true
    const contracts = await queryReferencingContracts(props.proxyId, props.asset['@id'])
    referencingContractsLoading.value = false

    if (contracts === null) {
      referencingContractsFailed.value = true
      return
    }
    referencingContracts.value = contracts
  }

  /**
   * The contracts naming the asset in their assets selector, among all contracts, or null if they can't be loaded.
   * A contract with an empty selector selects all assets and is kept.
   */
  async function queryReferencingContracts (proxyId: string, assetId: string): Promise<any[] | null> {
    const result = await queryAllEdcPages(querySpec => queryContractDefinitions(proxyId, { querySpec }))
    if (!result.success) return null

    const assetIds = new Set<string | undefined>([assetId])
    return result.data.filter(contract => namesAnyAsset(contract, assetIds))
  }

  // A contract naming other assets too keeps offering them, see otherNamedAssetIds
  function planContractChanges (contracts: any[], assetId: string): { toUpdate: Array<{ contract: any, otherAssetIds: string[] }>, toDelete: any[] } {
    const withOtherAssets = contracts.map(contract => ({ contract, otherAssetIds: otherNamedAssetIds(contract, assetId) }))
    return {
      toUpdate: withOtherAssets.filter(({ otherAssetIds }) => otherAssetIds.length > 0),
      toDelete: withOtherAssets.filter(({ otherAssetIds }) => otherAssetIds.length === 0).map(({ contract }) => contract),
    }
  }

  async function deleteAssetAndContracts (proxyId: string, assetId: string): Promise<CatenaXEdcResult> {
    // Delete the asset first: the EDC keeps an asset of a contract agreement (409), and then all contracts are kept too
    const result = await deleteAsset(proxyId, assetId)
    if (!result.success) return result

    // Loaded again, not taken from the preview: a contract changed since the dialog opened would be overwritten
    // with its old version, and one created since then would be missed
    const contracts = await queryReferencingContracts(proxyId, assetId)
    if (contracts === null) {
      showFailureMessage('The Asset was deleted, but the Contracts referencing it could not be checked.', 'Reload the Contracts to find those still referencing it.', 'warning')
      return { success: true }
    }
    const { toDelete, toUpdate } = planContractChanges(contracts, assetId)

    // A contract left over still names the deleted asset, which no catalog offers anymore, so it is only reported.
    // A contract deleted meanwhile (404) is no longer left over.
    const leftOverContracts: Array<string> = []
    for (const contract of toDelete) {
      const contractResult = await deleteContractDefinition(proxyId, contract['@id'])
      if (!contractResult.success && contractResult.status !== 404) {
        leftOverContracts.push(`${contract['@id']}: ${edcRequestFailureText(contractResult, 'Contract', 'delete')}`)
      }
    }
    for (const { contract } of toUpdate) {
      const contractResult = await updateContractDefinition(proxyId, contract['@id'], withoutAsset(contract, assetId))
      if (!contractResult.success && contractResult.status !== 404) {
        leftOverContracts.push(`${contract['@id']}: ${edcRequestFailureText(contractResult, 'Contract', 'update')}`)
      }
    }
    if (leftOverContracts.length > 0) {
      showFailureMessage('The Asset was deleted, but the following Contracts still reference it.', leftOverContracts.join('\n'), 'warning')
    }
    return { success: true }
  }
</script>
