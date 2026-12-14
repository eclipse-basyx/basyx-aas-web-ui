// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXEdcContractDefinition } from '@/composables/Client/CatenaXEdcClient'
import { EDC_NAMESPACE } from '@/pages/modules/EclipseDataspaceConnector/data/namespaces'

type Criterion = Record<string, unknown>
type CriterionField = 'operandLeft' | 'operator' | 'operandRight'

const idOperands = new Set([`${EDC_NAMESPACE}id`, 'edc:id', 'id'])
const namingOperators = new Set(['=', 'in'])

/**
 * Returns whether the assets selector of the contract names one of the given assets by ID.
 * Resolves `=` and `in` criteria, also among several criteria; an empty selector names no asset.
 */
export function namesAnyAsset (contract: CatenaXEdcContractDefinition, assetIds: Set<string | undefined>): boolean {
  return selectorCriteria(contract)
    .filter(criterion => namingOperators.has(fieldValue(criterion, 'operator')))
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
    .filter(criterion => namingOperators.has(fieldValue(criterion, 'operator')))
    .filter(criterion => namedAssetIds(criterion).includes(assetId))
  if (namingCriteria.length === 0 || namingCriteria.some(criterion => fieldValue(criterion, 'operator') !== 'in')) {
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
  const key = selectorKey(contract)
  const withoutAssetId = (criterion: Criterion): Criterion => {
    if (fieldValue(criterion, 'operator') !== 'in' || !idOperands.has(fieldValue(criterion, 'operandLeft'))) {
      return criterion
    }
    // In the key and the form the criterion has, e.g. `edc:operandRight` with `@value` objects
    const operandRightKey = fieldKey(criterion, 'operandRight')
    return { ...criterion, [operandRightKey]: fieldValues(criterion, 'operandRight').filter(id => plainValue(id) !== assetId) }
  }
  const selector = contract[key] as Criterion | Array<Criterion>
  return {
    ...contract,
    [key]: Array.isArray(selector) ? selector.map(criterion => withoutAssetId(criterion)) : withoutAssetId(selector),
  }
}

// The asset IDs an ID criterion compares with, none for other criteria
function namedAssetIds (criterion: Criterion): Array<string> {
  return idOperands.has(fieldValue(criterion, 'operandLeft')) ? fieldValues(criterion, 'operandRight').map(value => plainValue(value)) : []
}

// The EDC returns a single criterion as object, several as array
function selectorCriteria (contract: CatenaXEdcContractDefinition): Array<Criterion> {
  return [contract[selectorKey(contract)] ?? []].flat() as Array<Criterion>
}

// The EDC returns JSON-LD: a key may be plain, `edc:`-prefixed or expanded, depending on the context
function selectorKey (contract: CatenaXEdcContractDefinition): string {
  return ['assetsSelector', 'edc:assetsSelector', `${EDC_NAMESPACE}assetsSelector`].find(key => key in contract) ?? 'assetsSelector'
}

function fieldKey (criterion: Criterion, field: CriterionField): string {
  return [field, `edc:${field}`, `${EDC_NAMESPACE}${field}`].find(key => key in criterion) ?? field
}

function fieldValues (criterion: Criterion, field: CriterionField): Array<unknown> {
  return [criterion[fieldKey(criterion, field)]].flat().filter(value => value !== undefined && value !== null)
}

function fieldValue (criterion: Criterion, field: CriterionField): string {
  return plainValue(criterion[fieldKey(criterion, field)])
}

// A value as string, also from a JSON-LD value object such as `{ "@value": "asset-1" }`
function plainValue (value: unknown): string {
  return String(value !== null && typeof value === 'object' && '@value' in value ? value['@value'] : value)
}
