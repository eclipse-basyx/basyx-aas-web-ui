// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useMutation } from '@tanstack/vue-query'
import { useAbacContext } from '../useAbacContext'

export function useDuplicateRule () {
  const { client, invalidate, keys } = useAbacContext()

  return useMutation({
    mutationFn: client.duplicateRule,
    onSuccess: (_, { versionId }) => invalidate(keys.rules(versionId), keys.policies()),
  })
}
