// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { DefinitionKind } from '../../types/definitions'
import type { MaybeRefOrGetter } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useAbacContext } from '../useAbacContext'

export function useGetDefinition<K extends DefinitionKind> (
  versionId: MaybeRefOrGetter<string | undefined>,
  kind: MaybeRefOrGetter<K | undefined>,
  name: MaybeRefOrGetter<string | undefined>,
) {
  const { client, keys, hasApiUrl } = useAbacContext()
  const idRef = computed(() => toValue(versionId))
  const kindRef = computed(() => toValue(kind))
  const nameRef = computed(() => toValue(name))

  return useQuery({
    queryKey: computed(() => keys.definition(idRef.value, kindRef.value, nameRef.value)),
    enabled: computed(() => idRef.value !== undefined && kindRef.value !== undefined && nameRef.value !== undefined && hasApiUrl.value),
    queryFn: () => client.getDefinition(idRef.value!, kindRef.value!, nameRef.value!),
  })
}
