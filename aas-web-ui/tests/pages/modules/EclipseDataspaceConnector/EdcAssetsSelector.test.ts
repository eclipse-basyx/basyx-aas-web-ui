// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import {
  namesAnyAsset,
  otherNamedAssetIds,
  selectsAnyAsset,
  withoutAsset,
} from '@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetsSelector'

describe('EdcAssetsSelector', () => {
  const contractOf = (assetsSelector: unknown) => ({ accessPolicyId: 'a', contractPolicyId: 'u', assetsSelector }) as any
  const assetIds = new Set<string | undefined>(['asset-1'])

  it('finds an asset in "=" and "in" criteria, also among several criteria', () => {
    expect(namesAnyAsset(contractOf({ operandLeft: 'https://w3id.org/edc/v0.0.1/ns/id', operator: '=', operandRight: 'asset-1' }), assetIds)).toBe(true)
    expect(namesAnyAsset(contractOf({ operandLeft: 'id', operator: 'in', operandRight: ['asset-0', 'asset-1'] }), assetIds)).toBe(true)
    expect(namesAnyAsset(contractOf([
      { operandLeft: 'type', operator: '=', operandRight: 'asset-1' },
      { operandLeft: 'edc:id', operator: '=', operandRight: 'asset-1' },
    ]), assetIds)).toBe(true)
    expect(namesAnyAsset(contractOf({ operandLeft: 'type', operator: '=', operandRight: 'asset-1' }), assetIds)).toBe(false)
  })

  it('treats an empty selector as selecting all assets, but naming none', () => {
    expect(selectsAnyAsset(contractOf([]), assetIds)).toBe(true)
    expect(namesAnyAsset(contractOf([]), assetIds)).toBe(false)
  })

  it('names the other assets of "in" criteria, but none if the contract has to be deleted', () => {
    const idIn = (ids: Array<string>) => ({ operandLeft: 'edc:id', operator: 'in', operandRight: ids })
    const type = { operandLeft: 'type', operator: '=', operandRight: 'data' }

    expect(otherNamedAssetIds(contractOf(idIn(['asset-0', 'asset-1', 'asset-0'])), 'asset-1')).toEqual(['asset-0'])
    expect(otherNamedAssetIds(contractOf([idIn(['asset-0', 'asset-1']), type]), 'asset-1')).toEqual(['asset-0'])
    // Several "in" criteria select the assets named in all of them
    expect(otherNamedAssetIds(contractOf([idIn(['asset-0', 'asset-1', 'asset-2']), idIn(['asset-1', 'asset-2'])]), 'asset-1')).toEqual(['asset-2'])
    expect(otherNamedAssetIds(contractOf([idIn(['asset-0', 'asset-1']), idIn(['asset-1', 'asset-2'])]), 'asset-1')).toEqual([])
    expect(otherNamedAssetIds(contractOf(idIn(['asset-1'])), 'asset-1')).toEqual([])
    expect(otherNamedAssetIds(contractOf([idIn(['asset-0', 'asset-1']), { operandLeft: 'id', operator: '=', operandRight: 'asset-1' }]), 'asset-1')).toEqual([])
    expect(otherNamedAssetIds(contractOf(idIn(['asset-0'])), 'asset-1')).toEqual([])
  })

  it('removes the asset from the "in" criteria only, keeping the shape of the selector', () => {
    const type = { operandLeft: 'type', operator: 'in', operandRight: ['asset-1'] }

    expect(withoutAsset(contractOf({ operandLeft: 'id', operator: 'in', operandRight: ['asset-0', 'asset-1'] }), 'asset-1'))
      .toEqual(contractOf({ operandLeft: 'id', operator: 'in', operandRight: ['asset-0'] }))
    expect(withoutAsset(contractOf([{ operandLeft: 'id', operator: 'in', operandRight: ['asset-0', 'asset-1'] }, type]), 'asset-1'))
      .toEqual(contractOf([{ operandLeft: 'id', operator: 'in', operandRight: ['asset-0'] }, type]))

    const prefixed = { '@id': 'c', 'edc:assetsSelector': { operandLeft: 'edc:id', operator: 'in', operandRight: ['asset-0', 'asset-1'] } } as any
    expect(withoutAsset(prefixed, 'asset-1')).toEqual({ '@id': 'c', 'edc:assetsSelector': { operandLeft: 'edc:id', operator: 'in', operandRight: ['asset-0'] } })
  })

  it('reads criteria with edc: prefixed or expanded keys and JSON-LD value objects', () => {
    const prefixed = {
      'edc:operandLeft': 'https://w3id.org/edc/v0.0.1/ns/id',
      'edc:operator': 'in',
      'edc:operandRight': [{ '@value': 'asset-0' }, { '@value': 'asset-1' }],
    }
    const expanded = {
      'https://w3id.org/edc/v0.0.1/ns/operandLeft': { '@value': 'id' },
      'https://w3id.org/edc/v0.0.1/ns/operator': { '@value': '=' },
      'https://w3id.org/edc/v0.0.1/ns/operandRight': { '@value': 'asset-1' },
    }

    expect(namesAnyAsset(contractOf(prefixed), assetIds)).toBe(true)
    expect(namesAnyAsset({ 'edc:assetsSelector': expanded } as any, assetIds)).toBe(true)
    expect(otherNamedAssetIds(contractOf(prefixed), 'asset-1')).toEqual(['asset-0'])
    expect(otherNamedAssetIds(contractOf(expanded), 'asset-1')).toEqual([])
    // The asset is removed in the key and the form of the criterion
    expect(withoutAsset(contractOf(prefixed), 'asset-1')).toEqual(contractOf({ ...prefixed, 'edc:operandRight': [{ '@value': 'asset-0' }] }))
  })
})
