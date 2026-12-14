// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useGetPolicy } from '../../api/policy/useGetPolicy'
import { useAbacNavigation } from '../navigation/useAbacNavigation'

export function usePolicy () {
  const { selectedPolicyVersion } = useAbacNavigation()

  const { data: policy, ...rest } = useGetPolicy(selectedPolicyVersion)

  return { selectedPolicyVersion, policy, ...rest }
}
