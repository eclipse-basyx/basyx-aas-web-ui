// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { MaybeRefOrGetter } from 'vue'
import { useCatenaXEdcClient } from '@/composables/Client/CatenaXEdcClient'
import { useLoadGeneration } from '@/composables/LoadGeneration'

/**
 * Whether the EDC BFF lets the signed-in user create, update and delete assets, policies and contracts
 * through the given proxy (`managementWritesAllowed`), and send data to partner connectors (`dataPushAllowed`).
 * Both stay `false` while the status loads and when it can't be loaded, so the UI never offers a write the BFF refuses.
 * `statusLoaded` tells a refused write from a status that is still loading or failed, e.g. to explain why writes are missing.
 */
export function useEdcWritePermissions (proxyId: MaybeRefOrGetter<string>) {
  const { fetchStatus } = useCatenaXEdcClient()

  const managementWritesAllowed = ref(false)
  const dataPushAllowed = ref(false)
  const statusLoaded = ref(false)
  const statusLoad = useLoadGeneration() // Ignores the response for a proxy that is no longer selected

  watch(() => toValue(proxyId), async id => {
    const generation = statusLoad.start()
    managementWritesAllowed.value = false
    dataPushAllowed.value = false
    statusLoaded.value = false

    const status = await fetchStatus(id)
    if (statusLoad.isCurrent(generation)) {
      managementWritesAllowed.value = status?.managementWritesAllowed === true
      dataPushAllowed.value = status?.dataPushAllowed === true
      statusLoaded.value = status !== null
    }
    statusLoad.finish(generation)
  }, { immediate: true })

  return { managementWritesAllowed, dataPushAllowed, statusLoaded }
}
