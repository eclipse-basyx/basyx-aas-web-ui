// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useAbacContext } from '../useAbacContext'

export function useGetRule (
  versionId: MaybeRefOrGetter<string | undefined>,
  ruleIndex: MaybeRefOrGetter<string | undefined>,
) {
  const { client, keys, hasApiUrl } = useAbacContext()
  const idRef = computed(() => toValue(versionId))
  const indexRef = computed(() => toValue(ruleIndex))

  return useQuery({
    queryKey: computed(() => keys.rule(idRef.value, indexRef.value)),
    enabled: computed(() => idRef.value !== undefined && indexRef.value !== undefined && hasApiUrl.value),
    queryFn: () => client.getRule(idRef.value!, indexRef.value!),
  })
}
