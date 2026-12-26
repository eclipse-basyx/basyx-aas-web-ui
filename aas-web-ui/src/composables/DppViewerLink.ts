// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { ComputedRef } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { useAASHandling } from '@/composables/AAS/AASHandling'
import { useDppApiClient } from '@/composables/Client/DppApiClient'
import { useModuleHandling } from '@/composables/ModuleHandling'
import { createSharedComposable } from '@/composables/SharedComposable'
import { useAASStore } from '@/store/AASDataStore'
import { useInfrastructureStore } from '@/store/InfrastructureStore'

export const DPP_METADATA_SEMANTIC_ID = 'https://admin-shell.io/idta/cds/dppMetadata/1'

/**
 * The route location of the DPP Viewer module for the selected AAS, or undefined unless the module is available,
 * the AAS has a DPP metadata submodel and the DPP API holds a DPP for it.
 */
function createDppViewerLink (): ComputedRef<RouteLocationRaw | undefined> {
  const { getModuleRouteLocation } = useModuleHandling()
  const { getSmIdOfAasIdBySemanticId } = useAASHandling()
  const { hasDpp } = useDppApiClient()
  const aasStore = useAASStore()
  const infrastructureStore = useInfrastructureStore()

  const hasDppForAas = ref(false)
  const aas = computed(() => aasStore.getSelectedAAS)
  const moduleLocation = computed(() => getModuleRouteLocation('DPPViewer'))
  let generation = 0

  watch(
    [
      () => aas.value?.id,
      () => aas.value?.assetInformation?.globalAssetId,
      () => moduleLocation.value !== undefined,
      () => infrastructureStore.getSelectedInfrastructureId,
      () => infrastructureStore.getDppApiURL,
    ],
    async ([aasId, globalAssetId, isModuleAvailable]) => {
      const current = ++generation
      hasDppForAas.value = false
      if (!isModuleAvailable || typeof aasId !== 'string' || aasId.trim() === '') {
        return
      }

      const smId = await getSmIdOfAasIdBySemanticId(aasId, DPP_METADATA_SEMANTIC_ID)
      if (current !== generation || smId === '') {
        return
      }

      const found = await hasDpp(aasId, globalAssetId)
      if (current === generation) {
        hasDppForAas.value = found
      }
    },
    { immediate: true },
  )

  return computed(() => hasDppForAas.value ? moduleLocation.value : undefined)
}

// Shared, so the AAS details and the main menu check each selected AAS only once
export const useDppViewerLink = createSharedComposable(createDppViewerLink)
