// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useAASHandling } from '@/composables/AAS/AASHandling'
import { type FetchSmByIdOptions, useSMHandling } from '@/composables/AAS/SMHandling'
import { extractId } from '@/utils/AAS/ReferenceUtil'

export type SubmodelSelectionItem = {
  smId: string
  smIdShort: string
  submodel: any
}

export function useSubmodelSelectionLoader () {
  const { getSubmodelRefsById } = useAASHandling()
  const { fetchSmById } = useSMHandling()

  const submodelIds = ref<SubmodelSelectionItem[]>([])
  const selected = ref<string[]>([])
  const submodelsLoading = ref(false)
  // Incremented on every reset so a stale load cannot write into a newer one
  let loadId = 0

  function resetSubmodels (): void {
    loadId++
    submodelIds.value = []
    selected.value = []
    submodelsLoading.value = false
  }

  async function loadSubmodels (aasId: string, fetchOptions: FetchSmByIdOptions = {}): Promise<void> {
    resetSubmodels()
    const currentLoadId = loadId
    submodelsLoading.value = true
    try {
      const submodelRefs = await getSubmodelRefsById(aasId)

      for (const submodelRef of submodelRefs) {
        const submodelId = extractId(submodelRef, 'Submodel')
        if (!submodelId) {
          continue
        }

        // TODO: Optimize by only using the metadata endpoint once it is implemented in BaSyx Go
        const submodel = await fetchSmById(submodelId, fetchOptions)
        if (currentLoadId !== loadId) {
          return
        }
        const smIdShort = typeof submodel?.idShort === 'string' ? submodel.idShort : submodelId
        submodelIds.value.push({ smId: submodelId, smIdShort, submodel })
        selected.value.push(submodelId)
      }
    } finally {
      if (currentLoadId === loadId) {
        submodelsLoading.value = false
      }
    }
  }

  return { submodelIds, selected, submodelsLoading, loadSubmodels, resetSubmodels }
}
