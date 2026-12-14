// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useMutation } from '@tanstack/vue-query'
import { useAbacContext } from '../useAbacContext'

export function useValidatePolicy () {
  const { client } = useAbacContext()

  return useMutation({ mutationFn: client.validateVersion })
}
