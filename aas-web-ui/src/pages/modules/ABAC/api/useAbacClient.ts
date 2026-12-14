// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { AbacClientOptions, AbacResponse } from '../types/api'
import type { Definition, DefinitionCreate, DefinitionDelete, DefinitionKind, DefinitionPatch, DefinitionReplace, DefinitionsMap } from '../types/definitions'
import type { ActivePolicy, PolicyImport, PolicyValidationResult, PolicyVersion } from '../types/policy'
import type { Rule, RuleCreate, RuleDelete, RuleDuplicate, RuleMove, RulePatch, RuleReplace, RuleToggle } from '../types/rules'
import { useRequestHandling } from '@/composables/RequestHandling'
import { hasContent } from '@/utils/StringUtils'
import { ABAC_MUTATION_SUPPRESSED_STATUSES, ABAC_ROUTE_PATHS, CONTEXT, RULE_SUB_PATHS, VERSION_SUB_PATHS } from '../constants/api'
import { useAbacConfigStore } from '../stores/useAbacConfigStore'
import { buildRuleActionPath, buildVersionPath, createAbacApiError, jsonHeaders, toJson } from '../utils/api'

export function useAbacClient ({ suppressMessages = true }: AbacClientOptions = {}) {
  const { getRequest } = useRequestHandling()
  // Mutations return their failure payload to the caller for error display.
  const {
    postRequest,
    putRequest,
    patchRequest,
    deleteRequest,
  } = useRequestHandling({ suppressStatuses: ABAC_MUTATION_SUPPRESSED_STATUSES })

  const configStore = useAbacConfigStore()
  const apiUrl = computed(() => configStore.apiUrl)

  async function withApiUrl<T> (
    fn: (url: string) => Promise<AbacResponse<T>>,
    body?: unknown,
  ): Promise<T> {
    const url = apiUrl.value
    if (!hasContent(url)) {
      throw new Error('ABAC API URL is not configured')
    }
    try {
      const response = await fn(url)

      if (!response.success) {
        throw createAbacApiError(response.data, response.status, body)
      }

      if (response.data === undefined || response.data === null) {
        throw new Error(`ABAC request returned no data (status ${response.status ?? 'unknown'})`)
      }

      return response.data
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[AbacClient]', error)
      }
      throw error
    }
  }

  // #region Policy

  async function getActivePolicy (): Promise<ActivePolicy> {
    return withApiUrl(url =>
      getRequest(
        `${url}/${ABAC_ROUTE_PATHS.ACTIVE_POLICY}`,
        CONTEXT.GET_ACTIVE_POLICY,
        suppressMessages,
      ),
    )
  }

  async function getActivePolicyRules (): Promise<Rule[]> {
    return withApiUrl(url =>
      getRequest(
        `${url}/${ABAC_ROUTE_PATHS.ACTIVE_POLICY_RULES}`,
        CONTEXT.GET_ACTIVE_POLICY_RULES,
        suppressMessages,
      ),
    )
  }

  async function getPolicyVersions (): Promise<PolicyVersion[]> {
    return withApiUrl(url =>
      getRequest(
        `${url}/${ABAC_ROUTE_PATHS.POLICY_VERSIONS}`,
        CONTEXT.GET_POLICY_VERSIONS,
        suppressMessages,
      ),
    )
  }

  async function getPolicyVersion (versionId: string): Promise<PolicyVersion> {
    return withApiUrl(url =>
      getRequest(
        buildVersionPath(url, versionId),
        CONTEXT.GET_POLICY_VERSION,
        suppressMessages,
      ),
    )
  }

  async function importPolicy (payload: PolicyImport): Promise<PolicyVersion> {
    return withApiUrl(url =>
      postRequest(
        `${url}/${ABAC_ROUTE_PATHS.POLICY_VERSIONS}`,
        toJson(payload),
        jsonHeaders(),
        CONTEXT.IMPORT_POLICY,
        suppressMessages,
      ),
    payload.policy,
    )
  }

  async function cloneVersion (versionId: string): Promise<PolicyVersion> {
    return withApiUrl(url =>
      postRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.CLONE),
        undefined,
        new Headers(),
        CONTEXT.CLONE_VERSION,
        suppressMessages,
      ),
    )
  }

  async function validateVersion (versionId: string): Promise<PolicyValidationResult> {
    return withApiUrl(url =>
      postRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.VALIDATE),
        undefined,
        new Headers(),
        CONTEXT.VALIDATE_VERSION,
        suppressMessages,
      ),
    )
  }

  async function activateVersion (versionId: string): Promise<PolicyVersion> {
    return withApiUrl(url =>
      postRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.ACTIVATE),
        undefined,
        new Headers(),
        CONTEXT.ACTIVATE_VERSION,
        suppressMessages,
      ),
    )
  }

  async function rejectVersion (versionId: string): Promise<PolicyVersion> {
    return withApiUrl(url =>
      postRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.REJECT),
        undefined,
        new Headers(),
        CONTEXT.REJECT_VERSION,
        suppressMessages,
      ),
    )
  }

  // #endregion
  // -----------------------------------------------------------------------

  // -----------------------------------------------------------------------
  // #region Rule

  async function getRules (versionId: string): Promise<Rule[]> {
    return withApiUrl(url =>
      getRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.RULES),
        CONTEXT.GET_RULES,
        suppressMessages,
      ),
    )
  }

  async function getRule (versionId: string, ruleIndex: string): Promise<Rule> {
    return withApiUrl(url =>
      getRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.RULES, ruleIndex),
        CONTEXT.GET_RULES,
        suppressMessages,
      ),
    )
  }

  async function createRule ({ versionId, payload }: RuleCreate): Promise<PolicyVersion> {
    return withApiUrl(url =>
      postRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.RULES),
        toJson(payload),
        jsonHeaders(),
        CONTEXT.CREATE_RULE,
        suppressMessages,
      ),
    payload.rule,
    )
  }

  async function replaceRule ({ versionId, ruleIndex, payload }: RuleReplace): Promise<PolicyVersion> {
    return withApiUrl(url =>
      putRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.RULES, String(ruleIndex)),
        toJson(payload),
        jsonHeaders(),
        CONTEXT.REPLACE_RULE,
        suppressMessages,
      ),
    payload,
    )
  }

  async function patchRule ({ versionId, ruleIndex, payload }: RulePatch): Promise<PolicyVersion> {
    return withApiUrl(url =>
      patchRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.RULES, String(ruleIndex)),
        toJson(payload),
        jsonHeaders(),
        CONTEXT.PATCH_RULE,
        suppressMessages,
      ),
    payload,
    )
  }

  async function deleteRule ({ versionId, ruleIndex }: RuleDelete): Promise<PolicyVersion> {
    return withApiUrl(url =>
      deleteRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.RULES, String(ruleIndex)),
        new Headers(),
        CONTEXT.DELETE_RULE,
        suppressMessages,
      ),
    )
  }

  async function duplicateRule ({ versionId, ruleIndex }: RuleDuplicate): Promise<PolicyVersion> {
    return withApiUrl(url =>
      postRequest(
        buildRuleActionPath(url, versionId, String(ruleIndex), RULE_SUB_PATHS.DUPLICATE),
        undefined,
        new Headers(),
        CONTEXT.DUPLICATE_RULE,
        suppressMessages,
      ),
    )
  }

  async function moveRule ({ versionId, ruleIndex, payload }: RuleMove): Promise<PolicyVersion> {
    return withApiUrl(url =>
      postRequest(
        buildRuleActionPath(url, versionId, String(ruleIndex), RULE_SUB_PATHS.MOVE),
        toJson(payload),
        jsonHeaders(),
        CONTEXT.MOVE_RULE,
        suppressMessages,
      ),
    )
  }

  async function toggleRule ({ versionId, ruleIndex, payload }: RuleToggle): Promise<PolicyVersion> {
    return withApiUrl(url =>
      putRequest(
        buildRuleActionPath(url, versionId, String(ruleIndex), RULE_SUB_PATHS.ENABLED),
        toJson(payload),
        jsonHeaders(),
        CONTEXT.TOGGLE_RULE,
        suppressMessages,
      ),
    )
  }

  // #endregion
  // -----------------------------------------------------------------------

  // -----------------------------------------------------------------------
  // #region Definition

  async function getDefinitions (versionId: string): Promise<DefinitionsMap> {
    return withApiUrl(url =>
      getRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.DEFINITIONS),
        CONTEXT.GET_DEFINITIONS,
        suppressMessages,
      ),
    )
  }

  async function getDefinition (versionId: string, kind: DefinitionKind, name: string): Promise<Definition> {
    return withApiUrl(url =>
      getRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.DEFINITIONS, kind, encodeURIComponent(name)),
        CONTEXT.GET_DEFINITIONS,
        suppressMessages,
      ),
    )
  }

  async function createDefinition ({ versionId, kind, payload }: DefinitionCreate): Promise<PolicyVersion> {
    return withApiUrl(url =>
      postRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.DEFINITIONS, kind),
        toJson(payload),
        jsonHeaders(),
        CONTEXT.CREATE_DEFINITION,
        suppressMessages,
      ),
    payload,
    )
  }

  async function replaceDefinition ({ versionId, kind, name, payload }: DefinitionReplace): Promise<PolicyVersion> {
    return withApiUrl(url =>
      putRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.DEFINITIONS, kind, encodeURIComponent(name)),
        toJson(payload),
        jsonHeaders(),
        CONTEXT.REPLACE_DEFINITION,
        suppressMessages,
      ),
    payload,
    )
  }

  async function patchDefinition ({ versionId, kind, name, patch }: DefinitionPatch): Promise<PolicyVersion> {
    return withApiUrl(url =>
      patchRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.DEFINITIONS, kind, encodeURIComponent(name)),
        toJson(patch),
        jsonHeaders(),
        CONTEXT.PATCH_DEFINITION,
        suppressMessages,
      ),
    patch,
    )
  }

  async function deleteDefinition ({ versionId, kind, name }: DefinitionDelete): Promise<PolicyVersion> {
    return withApiUrl(url =>
      deleteRequest(
        buildVersionPath(url, versionId, VERSION_SUB_PATHS.DEFINITIONS, kind, encodeURIComponent(name)),
        new Headers(),
        CONTEXT.DELETE_DEFINITION,
        suppressMessages,
      ),
    )
  }

  // #endregion
  // -----------------------------------------------------------------------

  return {
    // Policy
    getActivePolicy,
    getActivePolicyRules,
    getPolicyVersions,
    getPolicyVersion,
    importPolicy,
    cloneVersion,
    validateVersion,
    activateVersion,
    rejectVersion,
    // Rule
    getRules,
    getRule,
    createRule,
    replaceRule,
    patchRule,
    deleteRule,
    duplicateRule,
    moveRule,
    toggleRule,
    // Definition
    getDefinitions,
    getDefinition,
    createDefinition,
    replaceDefinition,
    patchDefinition,
    deleteDefinition,
  }
}
