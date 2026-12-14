// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import UsagePolicy from '@/pages/modules/EclipseDataspaceConnector/data/templates/template_policy_usage.json'

/**
 * Returns the Catena-X usage policy template with the given usage purposes, e.g. `['cx.pcf.base:1']`,
 * so the templates of the use cases differ only in their purposes and a change of the Catena-X context touches one template.
 */
export function usagePolicyTemplate (purposes: string[]): unknown {
  const policy = structuredClone(UsagePolicy)
  for (const permission of policy.policy.permission) {
    for (const constraint of permission.constraint) {
      constraint.and = constraint.and.map(operand => operand.leftOperand === 'UsagePurpose'
        ? { ...operand, rightOperand: purposes }
        : operand)
    }
  }
  return policy
}
