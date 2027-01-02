// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { expect, it } from 'vitest'
import { fundedFeatures } from '@/utils/FundedFeatures'

it('is named in the funding notice', () => {
  expect(fundedFeatures).toContain('Railway Fire Protection visualization')
})
