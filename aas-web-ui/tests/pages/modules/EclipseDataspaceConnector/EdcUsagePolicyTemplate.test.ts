// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { usagePolicyTemplate } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcUsagePolicyTemplate'
import UsagePolicy from '@/pages/modules/EclipseDataspaceConnector/data/templates/template_policy_usage.json'

function constraintsOf (template: unknown) {
  return (template as typeof UsagePolicy).policy.permission[0]!.constraint[0]!.and
}

describe('EdcUsagePolicyTemplate', () => {
  it('sets the usage purposes and keeps the other constraints', () => {
    expect(constraintsOf(usagePolicyTemplate(['cx.pcf.base:1']))).toEqual([
      { leftOperand: 'FrameworkAgreement', operator: 'eq', rightOperand: 'DataExchangeGovernance:1.0' },
      { leftOperand: 'Membership', operator: 'eq', rightOperand: 'active' },
      { leftOperand: 'UsagePurpose', operator: 'isAnyOf', rightOperand: ['cx.pcf.base:1'] },
    ])
  })

  it('keeps the rest of the usage policy template', () => {
    const template = usagePolicyTemplate(['cx.circular.dpp:1']) as typeof UsagePolicy

    expect({ ...template, policy: { ...template.policy, permission: [] } })
      .toEqual({ ...UsagePolicy, policy: { ...UsagePolicy.policy, permission: [] } })
  })

  it('leaves the usage policy template unchanged', () => {
    const purposes = [...constraintsOf(UsagePolicy)[2]!.rightOperand]

    usagePolicyTemplate(['cx.core.digitalTwinRegistry:1'])

    expect(constraintsOf(UsagePolicy)[2]!.rightOperand).toEqual(purposes)
  })
})
