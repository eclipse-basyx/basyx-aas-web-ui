// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useMutation } from '@tanstack/vue-query'
import { useAbacContext } from '../useAbacContext'

export function useDeleteDefinition () {
  const { client, invalidate, remove, keys } = useAbacContext()

  return useMutation({
    mutationFn: client.deleteDefinition,
    onSuccess: (_, { versionId, kind, name }) => {
      invalidate(keys.definitions(versionId), keys.policies())
      remove(keys.definition(versionId, kind, name))
    },
  })
}
