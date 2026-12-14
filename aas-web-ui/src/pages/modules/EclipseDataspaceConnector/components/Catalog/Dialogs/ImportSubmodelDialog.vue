<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-dialog v-model="importDialog" :width="800">
    <v-sheet border rounded="lg">
      <v-card-title class="bg-cardHeader">
        Import Submodel
      </v-card-title>

      <v-divider />

      <v-card-text>
        <v-alert border="start" class="mb-4" variant="tonal">
          <span>Import the Submodel </span>

          <template v-if="submodel?.idShort">
            <span class="text-primary font-weight-bold">{{ submodel.idShort }}</span>
            <span> ({{ submodel.id }})</span>
          </template>

          <span v-else class="text-primary font-weight-bold">{{ submodel?.id }}</span>
          <span> into the selected infrastructure.</span>
        </v-alert>

        <v-select
          v-model="selectedInfrastructureId"
          density="compact"
          hide-details
          item-title="name"
          item-value="id"
          :items="importInfrastructures"
          label="Select Infrastructure"
          no-data-text="No infrastructure with a Submodel Repository or AAS Environment configured"
          prepend-inner-icon="mdi-server-network"
          variant="outlined"
        >
          <template #item="{ props: itemProps, item }">
            <v-list-item v-bind="itemProps" :subtitle="getActiveComponentUrlForTemplate(item, 'SubmodelRepo')" />
          </template>
        </v-select>
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />

        <v-btn
          rounded="lg"
          text="Cancel"
          @click="importDialog = false"
        />

        <v-btn
          class="text-buttonText"
          color="primary"
          :disabled="!submodel || !selectedInfrastructure"
          :loading="importing"
          prepend-icon="mdi-import"
          rounded="lg"
          text="Import"
          variant="flat"
          @click="importSubmodel()"
        />
      </v-card-actions>
    </v-sheet>
  </v-dialog>
</template>

<script lang="ts" setup>
  import type { RequestResult } from '@/composables/RequestHandling'
  import type { InfrastructureConfig } from '@/types/Infrastructure'
  import type { types as aasTypes } from '@aas-core-works/aas-core3.1-typescript'
  import { useSMRepositoryClient } from '@/composables/Client/SMRepositoryClient'
  import { useEdcRequestFailureMessage } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcRequestFailure'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { getActiveComponentUrlForTemplate, isSubmodelImportInfrastructure } from '@/utils/InfrastructureUtils'

  const props = defineProps<{
    submodel: aasTypes.Submodel | null // Fetched Submodel to import
  }>()

  const importDialog = defineModel<boolean>({ required: true })

  // Stores
  const infrastructureStore = useInfrastructureStore()
  const navigationStore = useNavigationStore()

  // Composables
  const { postSubmodelToInfrastructure } = useSMRepositoryClient()
  const { showFailureMessage } = useEdcRequestFailureMessage()

  // Data
  const selectedInfrastructureId = ref<string | null>(null)
  const importing = ref(false)

  // Computed Properties
  const importInfrastructures = computed(() =>
    infrastructureStore.getInfrastructures.filter(infrastructure => isSubmodelImportInfrastructure(infrastructure)),
  )
  const selectedInfrastructure = computed(() =>
    importInfrastructures.value.find(infrastructure => infrastructure.id === selectedInfrastructureId.value) ?? null,
  )

  // Watchers
  watch(
    () => importDialog.value,
    value => {
      if (value) {
        selectedInfrastructureId.value = null
      }
    },
  )

  // Methods
  async function importSubmodel (): Promise<void> {
    const infrastructure = selectedInfrastructure.value
    if (!props.submodel || !infrastructure) return

    importing.value = true
    const result = await postSubmodelToInfrastructure(props.submodel, infrastructure)
    importing.value = false
    if (!result.success) {
      // The request handling shows no message, as the import target isn't the selected infrastructure
      if (!result.aborted) {
        showFailureMessage(`Failed to import the Submodel into ${infrastructure.name}.`, importFailureText(result, infrastructure))
      }
      return
    }

    navigationStore.dispatchSnackbar({
      status: true,
      timeout: 4000,
      color: 'success',
      btnColor: 'buttonText',
      text: `Successfully imported the Submodel into ${infrastructure.name}.`,
    })
    importDialog.value = false
  }

  function importFailureText (result: RequestResult, infrastructure: InfrastructureConfig): string {
    if (result.status === 409) {
      return `A Submodel with this ID already exists in ${infrastructure.name}.`
    }
    if (result.status === 401) {
      return `Log in to ${infrastructure.name} and try again.`
    }
    if (result.status === 403) {
      return `You have no permission to create Submodels in ${infrastructure.name}.`
    }
    if (result.failureKind === 'configuration') {
      return `${infrastructure.name} has no Submodel Repository URL.`
    }
    if (!result.status) {
      // No response, the details are only the error of the browser, e.g. `Failed to fetch`
      return 'The Submodel Repository could not be reached.'
    }
    return result.details || `The Submodel Repository responded with HTTP ${result.status}.`
  }
</script>
