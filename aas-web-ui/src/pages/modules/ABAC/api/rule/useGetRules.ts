// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useAbacContext } from '../useAbacContext'

export function useGetRules (versionId: MaybeRefOrGetter<string | undefined>) {
  const { client, keys, hasApiUrl } = useAbacContext()
  const idRef = computed(() => toValue(versionId))

  return useQuery({
    queryKey: computed(() => keys.rules(idRef.value)),
    enabled: computed(() => idRef.value !== undefined && hasApiUrl.value),
    queryFn: () => client.getRules(idRef.value!),
  })
}
