// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { EDC_ASSET_ID_OPERAND, edcQuerySpec } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPaging'
import { assetTypeFilterPreset } from '@/pages/modules/EclipseDataspaceConnector/data/assetTypeFilters'
import { buildCatalogRequestBody, buildQuerySpecRequestBody } from '../../../../server/edc-bff/edcRequests'
import { createProxyConfig } from '../../../helpers/edcBff'

// The EDC BFF only accepts the query specs it knows: these tests keep it in step with the specs the module builds.
describe('EDC BFF and the query specs of the module', () => {
  const assetTypeFilter = assetTypeFilterPreset('digitalTwinRegistry')?.querySpec

  it.each([
    ['assets', edcQuerySpec({ filter: assetTypeFilter, search: 'dtr', idOperand: EDC_ASSET_ID_OPERAND }, 50, 25)],
    ['assets', edcQuerySpec({ filter: assetTypeFilter, idOperand: EDC_ASSET_ID_OPERAND }, 0, 500)],
    ['contractdefinitions', edcQuerySpec({ search: 'contract' }, 0, 25)],
    ['policydefinitions', edcQuerySpec({ search: 'policy' }, 0, 25)],
  ] as const)('passes the %s query specs of the UI on unchanged', (resource, querySpec) => {
    expect(buildQuerySpecRequestBody(resource, { querySpec })).toEqual(querySpec)
  })

  it('passes the catalog query specs of the UI on, without @context and sorting', () => {
    const { '@context': _context, sortField: _sortField, sortOrder: _sortOrder, ...catalogQuerySpec }
      = edcQuerySpec({ filter: assetTypeFilter, search: 'dtr' }, 50, 25)

    expect(buildCatalogRequestBody(createProxyConfig(), {
      counterPartyId: 'TEST_COUNTERPARTY_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      querySpec: catalogQuerySpec,
    }).querySpec).toEqual(catalogQuerySpec)
  })

  it('only accepts the operands of the queried resource', () => {
    const contractSearch = edcQuerySpec({ search: 'a' }, 0, 25)
    const assetSearch = edcQuerySpec({ search: 'a', idOperand: EDC_ASSET_ID_OPERAND }, 0, 25)

    expect(() => buildQuerySpecRequestBody('assets', { querySpec: contractSearch })).toThrow('Unsupported criterion: id ilike')
    expect(() => buildQuerySpecRequestBody('policydefinitions', { querySpec: assetSearch })).toThrow('Unsupported criterion')
    expect(() => buildQuerySpecRequestBody('contractdefinitions', { querySpec: edcQuerySpec({ filter: assetTypeFilter }, 0, 25) }))
      .toThrow('Unsupported criterion')
  })
})
