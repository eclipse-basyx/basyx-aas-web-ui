// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useGetDefinition } from '../../api/definition/useGetDefinition'
import { useGetDefinitions } from '../../api/definition/useGetDefinitions'
import { useAbacNavigation } from '../navigation/useAbacNavigation'

export function useDefinitions () {
  const { selectedPolicyVersion, selectedDefinitionKind, selectedDefinitionName } = useAbacNavigation()

  const { data: definitions, ...rest } = useGetDefinitions(selectedPolicyVersion)

  const { data: selectedDefinition, isLoading: isSelectedDefinitionLoading, isError: isSelectedDefinitionError }
    = useGetDefinition(selectedPolicyVersion, selectedDefinitionKind, selectedDefinitionName)

  return {
    selectedDefinitionName,
    selectedDefinitionKind,
    definitions,
    ...rest,
    selectedDefinition,
    isSelectedDefinitionLoading,
    isSelectedDefinitionError,
  }
}
