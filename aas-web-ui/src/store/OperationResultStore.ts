// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { InfrastructureConfig } from '@/types/Infrastructure'
import type { OperationInvocationResult, OperationResultDefinition, OperationResultElement } from '@/types/OperationResult'
import type { OperationPersistenceBoundary } from '@/types/OperationTree'
import { defineStore } from 'pinia'
import { useInfrastructureStore } from '@/store/InfrastructureStore'
import { canonicalTreeElementJson, resolveOperationLocator } from '@/utils/AAS/OperationTreeUtils'

type Snapshot = {
  definition: OperationResultDefinition
  result: OperationInvocationResult
  completedAt: string
}

function decodeJwtAccountKey (token?: string): string | undefined {
  if (!token) {
    return undefined
  }
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[1]) {
    return undefined
  }
  try {
    const normalized = parts[1].replaceAll('-', '+').replaceAll('_', '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    const payload = JSON.parse(atob(padded)) as Record<string, unknown>
    const claims = [payload.iss, payload.sub, payload.preferred_username, payload.email, payload.azp]
      .filter((value): value is string => typeof value === 'string' && value.length > 0)
    return claims.length > 0 ? claims.join('|') : undefined
  } catch {
    return undefined
  }
}

function buildCredentialKey (infrastructure: InfrastructureConfig): string {
  const auth = infrastructure.auth
  switch (auth?.securityType) {
    case 'Basic Authentication': {
      return JSON.stringify([auth.basicAuth?.username ?? '', Boolean(auth.basicAuth?.password)])
    }
    case 'Bearer Token': {
      return auth.bearerToken?.token ?? ''
    }
    case 'Custom Header': {
      return JSON.stringify([auth.customHeader?.name ?? '', auth.customHeader?.value ?? ''])
    }
    case 'OAuth2': {
      const token = infrastructure.token
      const account = decodeJwtAccountKey(token?.idToken)
        ?? decodeJwtAccountKey(token?.accessToken)
        ?? token?.accessToken
        ?? ''
      return JSON.stringify([
        auth.oauth2?.host ?? '',
        auth.oauth2?.clientId ?? '',
        auth.oauth2?.authFlow ?? '',
        Boolean(token?.accessToken),
        account,
      ])
    }
    default: {
      return ''
    }
  }
}

function buildSessionKey (
  infrastructureId: string | null | undefined,
  infrastructure: InfrastructureConfig | null | undefined,
): string {
  const id = infrastructureId ?? infrastructure?.id ?? ''
  const securityType = infrastructure?.auth?.securityType ?? 'No Authentication'
  if (!infrastructure || securityType === 'No Authentication') {
    return id
  }
  return JSON.stringify([
    id,
    securityType,
    infrastructure.isAuthenticated ?? null,
    buildCredentialKey(infrastructure),
  ])
}

// Deliberately in-memory only: operation results are not repository updates.
export const useOperationResultStore = defineStore('operationResults', () => {
  const infrastructureStore = useInfrastructureStore()
  const snapshots = ref<Record<string, Snapshot>>({})
  const sessionGeneration = ref(0)
  const sessionKey = computed(() => buildSessionKey(
    infrastructureStore.getSelectedInfrastructureId,
    infrastructureStore.getSelectedInfrastructure,
  ))

  watch(sessionKey, (_next, previous) => {
    if (!previous) {
      return
    }
    // Mounted operations synchronously restore their definition when the generation changes.
    snapshots.value = {}
    sessionGeneration.value += 1
  }, { flush: 'sync' })

  function remember (
    path: string,
    definition: OperationResultDefinition,
    result: OperationInvocationResult,
    expectedSessionGeneration?: number,
  ): void {
    if (!path || (expectedSessionGeneration !== undefined && expectedSessionGeneration !== sessionGeneration.value)) {
      return
    }
    snapshots.value[path] = {
      definition: JSON.parse(canonicalTreeElementJson(definition)),
      result: structuredClone(toRaw(result)),
      completedAt: new Date().toISOString(),
    }
  }

  function forget (path: string): void {
    delete snapshots.value[path]
  }

  function forOperation (path: string, definition: OperationResultDefinition): Snapshot | undefined {
    const snapshot = snapshots.value[path]
    if (!snapshot || canonicalTreeElementJson(definition) !== canonicalTreeElementJson(snapshot.definition)) {
      return
    }
    return snapshot
  }

  function forNode (boundary: OperationPersistenceBoundary, node: unknown): { element: OperationResultElement, completedAt: string } | undefined {
    const snapshot = snapshots.value[boundary.operationPath]
    const [direction, index, valueSegment, ...childLocator] = boundary.locator
    if (!snapshot || !['outputVariables', 'inoutputVariables'].includes(String(direction)) || typeof index !== 'number' || valueSegment !== 'value') {
      return
    }
    const definitionNode = resolveOperationLocator(snapshot.definition, boundary.locator)
    // A changed node or owning Operation must not be confused with an earlier invocation.
    if (!definitionNode || canonicalTreeElementJson(node) !== canonicalTreeElementJson(definitionNode)
      || (boundary.operationJson !== undefined && boundary.operationJson !== canonicalTreeElementJson(snapshot.definition))) {
      return
    }
    const definedVariable = (direction === 'outputVariables' ? snapshot.definition.outputVariables : snapshot.definition.inoutputVariables)?.[index]?.value
    const argumentName = direction === 'outputVariables' ? 'outputArguments' : 'inoutputArguments'
    const argumentsArray = snapshot.result[argumentName]
    if (!Array.isArray(argumentsArray)) {
      return
    }
    // Match names rather than assuming the server returns variables in definition order.
    const matches = argumentsArray.filter(argument => argument?.value?.idShort === definedVariable?.idShort)
    if (matches.length !== 1) {
      return
    }
    let element = matches[0].value
    let defined = definedVariable
    // Walk both trees: collections identify children by name, lists by position.
    for (let offset = 0; offset < childLocator.length; offset += 2) {
      const [segment, childIndex] = childLocator.slice(offset, offset + 2)
      if (segment !== 'value' || typeof childIndex !== 'number'
        || !Array.isArray(defined?.value) || !Array.isArray(element?.value)) {
        return
      }
      const child = defined.value[childIndex] as OperationResultElement | undefined
      if (!child) {
        return
      }
      if (defined.modelType === 'SubmodelElementCollection') {
        const candidates = (element.value as OperationResultElement[]).filter(item => item.idShort === child.idShort)
        const definitions = (defined.value as OperationResultElement[]).filter(item => item.idShort === child.idShort)
        if (!child.idShort || candidates.length !== 1 || definitions.length !== 1) {
          return
        }
        element = candidates[0]
      } else if (defined.modelType === 'SubmodelElementList') {
        element = element.value[childIndex] as OperationResultElement
      } else {
        return
      }
      defined = child
    }
    if (!element) {
      return
    }
    return { element, completedAt: snapshot.completedAt }
  }

  return { sessionGeneration: computed(() => sessionGeneration.value), remember, forget, forOperation, forNode }
})
