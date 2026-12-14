// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXEdcAsset } from '@/composables/Client/CatenaXEdcClient'
import { useCatenaXEdcClient } from '@/composables/Client/CatenaXEdcClient'
import {
  EDC_ASSET_ID_OPERAND,
  type EdcListPage,
  type EdcPageResult,
  type EdcQuery,
  queryAllEdcPages,
  queryEdcPage,
  queryFilteredEdcPage,
} from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPaging'
import { assetTypeFilterPreset, type AssetTypeFilterValue } from '@/pages/modules/EclipseDataspaceConnector/data/assetTypeFilters'

export function useEdcAssetTypeQuery () {
  // Composables
  const { queryAssets } = useCatenaXEdcClient()

  /**
   * Queries a page of the assets of the given asset type filter preset, e.g. `digitalTwinRegistry`, or of all assets for `all`.
   * A preset evaluated in the browser (`matches`) filters the assets of each requested page.
   */
  async function queryAssetsOfTypePage (proxyId: string, assetTypeFilterValue: AssetTypeFilterValue, page: EdcListPage): Promise<EdcPageResult<CatenaXEdcAsset>> {
    const assetTypeFilter = assetTypeFilterPreset(assetTypeFilterValue)
    const query: EdcQuery<CatenaXEdcAsset> = querySpec => queryAssets(proxyId, { querySpec })
    const options = { filter: assetTypeFilter?.querySpec, idOperand: EDC_ASSET_ID_OPERAND }

    return assetTypeFilter?.matches
      ? queryFilteredEdcPage(query, page, assetTypeFilter.matches, options)
      : queryEdcPage(query, page, options)
  }

  /**
   * Queries all assets of the given asset type filter preset, e.g. to find the contracts offering them.
   */
  async function queryAssetsOfType (proxyId: string, assetTypeFilterValue: AssetTypeFilterValue): Promise<EdcPageResult<CatenaXEdcAsset>> {
    const assetTypeFilter = assetTypeFilterPreset(assetTypeFilterValue)
    const result = await queryAllEdcPages(
      querySpec => queryAssets(proxyId, { querySpec }),
      { filter: assetTypeFilter?.querySpec, idOperand: EDC_ASSET_ID_OPERAND },
    )

    return result.success
      ? { success: true, data: result.data.filter(asset => assetTypeFilter?.matches?.(asset) ?? true), hasMore: false }
      : result
  }

  return { queryAssetsOfType, queryAssetsOfTypePage }
}
