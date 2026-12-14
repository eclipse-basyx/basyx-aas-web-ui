<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-app>
    <AppNavigation />
    <BackendSetupNotice />

    <v-main style="padding-top: 33px">
      <!-- App Content (eg. AASViewer, AASEditor, etc.) -->
      <router-view v-slot="{ Component }">
        <component :is="Component" />
      </router-view>
    </v-main>
  </v-app>
</template>

<script lang="ts" setup>
  import { VUE_QUERY_CLIENT } from '@tanstack/vue-query'
  import { useRouter } from 'vue-router'
  import { queryClient } from '@/configs/query'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'
  import { useNavigationStore } from '@/store/NavigationStore'

  // Vue Router
  const router = useRouter()

  // Stores
  const infrastructureStore = useInfrastructureStore()
  const navigationStore = useNavigationStore()

  // Data
  const mediaQueryList = window.matchMedia('(max-width: 600px)')
  const matchesMobile = ref(mediaQueryList.matches)
  let tokenRefreshInterval: ReturnType<typeof setInterval> | null = null

  onMounted(() => {
    // Listen for viewport changes (mobile/desktop)
    mediaQueryList.addEventListener('change', handleMediaChange)

    // Start token refresh background timer (every 20 seconds)
    tokenRefreshInterval = setInterval(async () => {
      await refreshTokens()
    }, 20_000)

    // Initial token refresh check
    refreshTokens()
  })

  onBeforeUnmount(() => {
    mediaQueryList.removeEventListener('change', handleMediaChange)

    // Clear token refresh interval
    if (tokenRefreshInterval) {
      clearInterval(tokenRefreshInterval)
      tokenRefreshInterval = null
    }
  })

  /**
   * Refresh tokens for all infrastructures and notify only for the selected one.
   */
  async function refreshTokens (): Promise<void> {
    const selectedInfraId = infrastructureStore.getSelectedInfrastructureId
    const infrastructures = infrastructureStore.getInfrastructures
    const refreshTargets = infrastructures.filter(infra => Boolean(infra.token?.accessToken))

    if (refreshTargets.length === 0) {
      return
    }

    const failureGroups = await Promise.all(
      refreshTargets.map(infra => infrastructureStore.refreshInfrastructureTokens(infra.id)),
    )
    const failures = failureGroups.flat()

    if (!selectedInfraId) {
      return
    }

    const selectedFailures = failures.filter(failure => failure.infraId === selectedInfraId)

    // Handle refresh failures by notifying user
    if (selectedFailures.length > 0) {
      const failureMessages = selectedFailures.map(f => `${f.infraName}: ${f.error}`).join('\n')

      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 10_000,
        color: 'warning',
        btnColor: 'buttonText',
        text: `Token refresh failed. Please re-authenticate.`,
        extendedError: failureMessages,
      })
    }
  }

  /**
   * Handle viewport changes (mobile/desktop switch).
   * Reloads the current route to adapt the layout.
   */
  function handleMediaChange (event: MediaQueryListEvent): void {
    if (matchesMobile.value !== event.matches) {
      router.go(0) // Reloads current route
    }
  }

  // Provide query client
  // Note: TanStack hooks resolve the client via VUE_QUERY_CLIENT.
  provide(VUE_QUERY_CLIENT, queryClient)
</script>
