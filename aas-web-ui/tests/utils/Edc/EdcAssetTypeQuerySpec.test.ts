// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { assetTypeQuerySpec } from '@/utils/Edc/EdcAssetTypeQuerySpec'

describe('assetTypeQuerySpec', () => {
  it('filters by the Catena-X taxonomy type', () => {
    expect(assetTypeQuerySpec('SubmodelBundle')).toEqual({
      filterExpression: [{
        '@type': 'Criterion',
        // eslint-disable-next-line unicorn/prefer-https -- The Dublin Core namespace is an exact identifier required by CX-0002.
        'operandLeft': `'http://purl.org/dc/terms/type'.'@id'`,
        'operator': '=',
        'operandRight': 'https://w3id.org/catenax/taxonomy#SubmodelBundle',
      }],
    })
  })
})
