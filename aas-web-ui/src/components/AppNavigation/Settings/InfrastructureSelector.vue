<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="px-2 pt-2 pb-0" fluid :lang="locale">
    <v-list-subheader class="mb-3">{{ t('navigation.infrastructure.title') }}</v-list-subheader>

    <v-select
      v-model="selectedInfraId"
      density="compact"
      hide-details
      item-title="name"
      item-value="id"
      :items="infrastructureItems"
      :label="t('navigation.infrastructure.select')"
      :menu-props="{ contentProps: { lang: locale } }"
      variant="outlined"
      @update:model-value="onInfrastructureChange"
    >
      <template #prepend-inner>
        <v-icon :color="connectionStatus.color" :icon="connectionStatus.icon" size="x-small" />
      </template>

      <template v-if="endpointConfigAvailable" #append>
        <v-btn
          :aria-label="t('navigation.infrastructure.manage')"
          icon="mdi-cog"
          size="small"
          variant="text"
          @click="openManageDialog"
        >
          <v-icon>mdi-cog</v-icon>

          <v-tooltip
            activator="parent"
            :content-props="{ lang: locale }"
            location="bottom"
            :text="t('navigation.infrastructure.manage')"
          />
        </v-btn>
      </template>
    </v-select>
  </v-container>
</template>

<script lang="ts" setup>
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import { useEnvStore } from '@/store/EnvironmentStore'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { getActiveComponentKeys } from '@/utils/InfrastructureUtils'

  // Stores
  const infrastructureStore = useInfrastructureStore()
  const envStore = useEnvStore()
  const navigationStore = useNavigationStore()

  const { locale, t } = useI18n({ useScope: 'global' })
  const router = useRouter()

  // Emit
  const emit = defineEmits<{
    'open-manage': []
  }>()

  // Computed Properties
  const infrastructures = computed(() => infrastructureStore.getInfrastructures)
  const basyxComponents = computed(() => infrastructureStore.getBasyxComponents)
  const selectedInfrastructure = computed(() => infrastructureStore.getSelectedInfrastructure)
  const endpointConfigAvailable = computed(() => envStore.getEndpointConfigAvailable)

  // Local State
  const selectedInfraId = ref<string | null>(infrastructureStore.getSelectedInfrastructureId)

  // Computed infrastructure items for dropdown
  const infrastructureItems = computed(() =>
    infrastructures.value.map(infra => ({
      id: infra.id,
      name: infra.name + (infra.isDefault ? ` (${t('navigation.infrastructure.default')})` : ''),
    })),
  )

  // Compute connection status based on connected components
  const connectionStatus = computed(() => {
    const activeKeys = getActiveComponentKeys(selectedInfrastructure.value)
    const components = activeKeys.map(key => basyxComponents.value[key])
    const connectedCount = components.filter(comp => comp.connected === true).length
    const hasFailures = components.some(comp => comp.connected === false)
    const hasUnknown = components.some(comp => comp.connected === null)

    if (connectedCount === components.length) {
      return { icon: 'mdi-check-circle', color: 'success' }
    } else if (hasFailures) {
      return { icon: 'mdi-alert-circle', color: 'error' }
    } else if (hasUnknown) {
      return { icon: 'mdi-help-circle', color: 'grey' }
    } else if (connectedCount > 0) {
      return { icon: 'mdi-alert-circle', color: 'warning' }
    }
    return { icon: 'mdi-help-circle', color: 'grey' }
  })

  // Watch for external changes to selected infrastructure
  watch(
    () => infrastructureStore.getSelectedInfrastructureId,
    newId => {
      selectedInfraId.value = newId
    },
  )

  // Methods
  async function onInfrastructureChange (infrastructureId: string): Promise<void> {
    // Clear the selected AAS and submodel while their infrastructure is still active.
    // Selecting an infrastructure reloads data immediately, so doing this afterwards
    // can request the previous AAS descriptor from the newly selected infrastructure.
    navigationStore.dispatchRouteTransition('infrastructure-switch')
    try {
      await router.replace({
        query: {},
      })
      navigationStore.dispatchUrlQuery({})
    } finally {
      navigationStore.dispatchRouteTransition(null)
    }

    // dispatchSelectInfrastructure handles connection checking and data reload internally
    await infrastructureStore.dispatchSelectInfrastructure(infrastructureId)
  }

  function openManageDialog (): void {
    emit('open-manage')
  }
</script>
