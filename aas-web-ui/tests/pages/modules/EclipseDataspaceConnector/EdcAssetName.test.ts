import { describe, expect, it } from 'vitest'
import { abbreviateAasTerms, edcAssetName, edcCatalogDatasetName, edcPropertyText } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetName'

describe('edcAssetName', () => {
  it.each([
    ['the display name first', { displayName: 'Display', name: 'Name', description: 'Description' }, 'Display'],
    ['the name without a display name', { name: 'Name', description: 'Description' }, 'Name'],
    ['the description without a name', { description: 'Description' }, 'Description'],
    ['an empty string without any of them', {}, ''],
  ])('returns %s', (_case, properties, name) => {
    expect(edcAssetName({ '@id': 'asset-1', properties })).toBe(name)
  })

  it('returns an empty string without an asset', () => {
    expect(edcAssetName(null)).toBe('')
    expect(edcAssetName(undefined)).toBe('')
  })
})

describe('edcCatalogDatasetName', () => {
  it.each([
    ['the display name first', { displayName: 'Display', name: 'Name', description: 'Description' }, 'Display'],
    ['the description without a display name, not the name', { name: 'Name', description: 'Description' }, 'Description'],
    ['the prefixed display name', { 'edc:displayName': 'Display', 'description': 'Description' }, 'Display'],
    ['the expanded display name', { 'https://w3id.org/edc/v0.0.1/ns/displayName': 'Display' }, 'Display'],
    ['an empty string with only a name', { name: 'Name' }, ''],
  ])('returns %s', (_case, properties, name) => {
    expect(edcCatalogDatasetName({ '@id': 'asset-1', ...properties })).toBe(name)
  })

  it('returns an empty string without a dataset', () => {
    expect(edcCatalogDatasetName(null)).toBe('')
    expect(edcCatalogDatasetName(undefined)).toBe('')
  })
})

describe('edcPropertyText', () => {
  it.each([
    ['a value object', { 'edc:displayName': { '@value': 'Display' } }, 'Display'],
    ['the first of an array', { displayName: [{ '@value': 'Display' }, 'Other'] }, 'Display'],
    ['an empty string for a property of another namespace', { 'aas-referables:displayName': 'Display' }, ''],
  ])('returns the text of %s', (_case, properties, text) => {
    expect(edcPropertyText(properties, 'displayName')).toBe(text)
  })
})

describe('abbreviateAasTerms', () => {
  it.each([
    ['Asset Administration Shell of the pump', 'AAS of the pump'],
    ['Pump - Submodel Nameplate', 'Pump - SM Nameplate'],
    ['Asset Administration Shells and their Submodels', 'AASs and their SMs'],
    ['Contains the nameplate information of the asset administration shell', 'Contains the nameplate information of the AAS'],
    ['SubmodelElement and SubmodelBundle stay', 'SubmodelElement and SubmodelBundle stay'],
    ['', ''],
  ])('shortens "%s" to "%s"', (name, abbreviated) => {
    expect(abbreviateAasTerms(name)).toBe(abbreviated)
  })
})
