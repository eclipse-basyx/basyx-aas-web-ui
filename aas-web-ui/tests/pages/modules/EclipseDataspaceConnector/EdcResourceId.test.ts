// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { edcResourceId, isSameEdcResource } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcResourceId'

describe('edcResourceId', () => {
  it('returns the @id unchanged', () => {
    expect(edcResourceId({ '@id': ' asset-1 ', 'id': 'asset-2' })).toBe(' asset-1 ')
  })

  it('skips a blank @id', () => {
    expect(edcResourceId({ '@id': ' ', 'id': 'asset-1' })).toBe('asset-1')
  })

  it('falls back to id of a compacted catalog dataset', () => {
    expect(edcResourceId({ id: 'asset-1', type: 'cx-taxo:DigitalTwinRegistry' })).toBe('asset-1')
  })

  it.each([
    ['no resource', null],
    ['no ID', {}],
    ['blank IDs', { '@id': ' ', 'id': '' }],
    ['a non-string ID', { '@id': 1 }],
  ])('returns an empty string for %s', (_case, resource) => {
    expect(edcResourceId(resource)).toBe('')
  })
})

describe('isSameEdcResource', () => {
  it('returns true for resources with the same @id', () => {
    expect(isSameEdcResource({ '@id': 'asset-1' }, { '@id': 'asset-1', 'properties': {} })).toBe(true)
  })

  it('returns true for compacted datasets with the same id', () => {
    expect(isSameEdcResource({ id: 'asset-1' }, { '@id': 'asset-1' })).toBe(true)
  })

  it('returns false for resources with different @ids', () => {
    expect(isSameEdcResource({ '@id': 'asset-1' }, { '@id': 'asset-2' })).toBe(false)
  })

  it.each([
    ['an empty resource', {}, { '@id': 'asset-1' }],
    ['an empty other resource', { '@id': 'asset-1' }, {}],
    ['two empty resources', {}, {}],
    ['an empty @id on both', { '@id': '' }, { '@id': '' }],
    ['no resource', null, { '@id': 'asset-1' }],
    ['no other resource', { '@id': 'asset-1' }, undefined],
  ])('returns false for %s', (_case, resource, other) => {
    expect(isSameEdcResource(resource, other)).toBe(false)
  })
})
