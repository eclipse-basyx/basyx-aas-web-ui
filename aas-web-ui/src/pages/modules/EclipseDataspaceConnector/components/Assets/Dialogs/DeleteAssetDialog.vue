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
      The contracts referencing this asset could not be checked. They are not deleted and would reference a missing asset.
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
  // A contract naming other assets too keeps offering them, see otherNamedAssetIds
  const contractsToUpdate = computed(() => referencingContracts.value
    .map(contract => ({ contract, otherAssetIds: otherNamedAssetIds(contract, props.asset['@id']) }))
    .filter(({ otherAssetIds }) => otherAssetIds.length > 0))
  const contractsToDelete = computed(() => referencingContracts.value
    .filter(contract => otherNamedAssetIds(contract, props.asset['@id']).length === 0))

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

  /**
   * Looks up the contracts naming the asset in their assets selector, among all contracts.
   * A contract with an empty selector selects all assets and is kept.
   */
  async function loadReferencingContracts (): Promise<void> {
    referencingContracts.value = []
    referencingContractsFailed.value = false
    if (!props.asset?.['@id']) return

    referencingContractsLoading.value = true
    const result = await queryAllEdcPages(querySpec => queryContractDefinitions(props.proxyId, { querySpec }))
    referencingContractsLoading.value = false

    if (!result.success) {
      referencingContractsFailed.value = true
      return
    }
    const assetIds = new Set<string | undefined>([props.asset['@id']])
    referencingContracts.value = result.data.filter(contract => namesAnyAsset(contract, assetIds))
  }

  async function deleteAssetAndContracts (proxyId: string, assetId: string): Promise<CatenaXEdcResult> {
    // Delete the asset first: the EDC keeps an asset of a contract agreement (409), and then all contracts are kept too
    const result = await deleteAsset(proxyId, assetId)
    if (!result.success) return result

    // A contract left over still names the deleted asset, which no catalog offers anymore, so it is only reported.
    // A contract deleted meanwhile (404) is no longer left over.
    const leftOverContracts: Array<string> = []
    for (const contract of contractsToDelete.value) {
      const contractResult = await deleteContractDefinition(proxyId, contract['@id'])
      if (!contractResult.success && contractResult.status !== 404) {
        leftOverContracts.push(`${contract['@id']}: ${edcRequestFailureText(contractResult, 'Contract', 'delete')}`)
      }
    }
    for (const { contract } of contractsToUpdate.value) {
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
