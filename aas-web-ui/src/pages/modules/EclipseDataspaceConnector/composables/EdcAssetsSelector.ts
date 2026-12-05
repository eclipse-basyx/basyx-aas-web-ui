import type { CatenaXEdcContractDefinition } from '@/composables/Client/CatenaXEdcClient'
import { EDC_NAMESPACE } from '@/pages/modules/EclipseDataspaceConnector/data/namespaces'

const idOperands = new Set([`${EDC_NAMESPACE}id`, 'edc:id', 'id'])
const namingOperators = new Set(['=', 'in'])

/**
 * Returns whether the assets selector of the contract names one of the given assets by ID.
 * Resolves `=` and `in` criteria, also among several criteria; an empty selector names no asset.
 */
export function namesAnyAsset (contract: CatenaXEdcContractDefinition, assetIds: Set<string | undefined>): boolean {
  return selectorCriteria(contract)
    .filter(criterion => namingOperators.has(String(criterion.operator)))
    .some(criterion => namedAssetIds(criterion).some(assetId => assetIds.has(assetId)))
}

/**
 * Returns whether the assets selector of the contract selects one of the given assets.
 * Like `namesAnyAsset`, but an empty selector selects all assets.
 */
export function selectsAnyAsset (contract: CatenaXEdcContractDefinition, assetIds: Set<string | undefined>): boolean {
  return selectorCriteria(contract).length === 0 ? assetIds.size > 0 : namesAnyAsset(contract, assetIds)
}

/**
 * Returns the other assets the contract names next to the given one, e.g. `B` for `id in [A, B]`, so that
 * `withoutAsset` can remove the asset and the contract keeps offering them. Empty if the contract has to be
 * deleted along with the asset: dropping an `=` criterion would widen the selector, e.g. to all assets of a type.
 */
export function otherNamedAssetIds (contract: CatenaXEdcContractDefinition, assetId: string): Array<string> {
  const namingCriteria = selectorCriteria(contract)
    .filter(criterion => namingOperators.has(String(criterion.operator)))
    .filter(criterion => namedAssetIds(criterion).includes(assetId))
  if (namingCriteria.length === 0 || namingCriteria.some(criterion => criterion.operator !== 'in')) {
    return []
  }

  // Several criteria select the assets named in all of them
  const [first, ...others] = namingCriteria.map(criterion => namedAssetIds(criterion).filter(id => id !== assetId))
  return [...new Set(first)].filter(id => others.every(ids => ids.includes(id)))
}

/**
 * Returns a copy of the contract with the asset removed from the `in` criteria of its assets selector.
 * Other criteria are kept as they are, see `otherNamedAssetIds`.
 */
export function withoutAsset (contract: CatenaXEdcContractDefinition, assetId: string): CatenaXEdcContractDefinition {
  const selectorKey = 'assetsSelector' in contract ? 'assetsSelector' : 'edc:assetsSelector'
  const withoutAssetId = (criterion: Record<string, unknown>): Record<string, unknown> =>
    criterion.operator === 'in' && idOperands.has(String(criterion.operandLeft))
      ? { ...criterion, operandRight: [criterion.operandRight].flat().filter(id => String(id) !== assetId) }
      : criterion
  const selector = contract[selectorKey] as Record<string, unknown> | Array<Record<string, unknown>>
  return {
    ...contract,
    [selectorKey]: Array.isArray(selector) ? selector.map(criterion => withoutAssetId(criterion)) : withoutAssetId(selector),
  }
}

// The asset IDs an ID criterion compares with, none for other criteria
function namedAssetIds (criterion: Record<string, unknown>): Array<string> {
  return idOperands.has(String(criterion.operandLeft)) ? [criterion.operandRight].flat().map(String) : []
}

// The EDC returns a single criterion as object, several as array
function selectorCriteria (contract: CatenaXEdcContractDefinition): Array<Record<string, unknown>> {
  return [contract.assetsSelector ?? contract['edc:assetsSelector'] ?? []].flat() as Array<Record<string, unknown>>
}
