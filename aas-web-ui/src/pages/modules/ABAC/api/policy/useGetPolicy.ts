// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useAbacContext } from '../useAbacContext'

export function useGetPolicy (versionId: MaybeRefOrGetter<string | undefined>) {
  const { client, keys, hasApiUrl } = useAbacContext()
  const id = computed(() => toValue(versionId))

  return useQuery({
    queryKey: computed(() => keys.policy(id.value)),
    enabled: computed(() => id.value !== undefined && hasApiUrl.value),
    queryFn: () => client.getPolicyVersion(id.value!),
  })
}
