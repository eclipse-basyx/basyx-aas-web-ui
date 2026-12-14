// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useMutation } from '@tanstack/vue-query'
import { useAbacContext } from '../useAbacContext'

export function useDeleteRule () {
  const { client, invalidate, remove, keys } = useAbacContext()

  return useMutation({
    mutationFn: client.deleteRule,
    onSuccess: (_, { versionId, ruleIndex }) => {
      invalidate(keys.rules(versionId), keys.policies())
      remove(keys.rule(versionId, ruleIndex))
    },
  })
}
