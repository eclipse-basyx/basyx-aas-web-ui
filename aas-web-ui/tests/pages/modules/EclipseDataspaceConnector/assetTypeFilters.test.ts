// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest'
import { useEdcAssetFromAas } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetFromAas'
import {
  assetTypeFilterItems,
  assetTypeFilterPreset,
  type AssetTypeFilterValue,
  isFetchAsset,
  isPushAsset,
} from '@/pages/modules/EclipseDataspaceConnector/data/assetTypeFilters'
import DigitalTwinRegistryTemplate from '@/pages/modules/EclipseDataspaceConnector/data/templates/template_asset_digitaltwin_registry.json'
import PushAssetTemplate from '@/pages/modules/EclipseDataspaceConnector/data/templates/template_asset_push.json'
import SubmodelServiceTemplate from '@/pages/modules/EclipseDataspaceConnector/data/templates/template_asset_submodel_service.json'

vi.mock('@/composables/AAS/ReferableUtils', () => ({
  useReferableUtils: () => ({
    nameToDisplay: (referable: any) => referable?.displayName?.[0]?.text ?? referable?.idShort ?? '',
    descriptionToDisplay: (referable: any) => referable?.description?.[0]?.text ?? '',
  }),
}))

function preset (value: AssetTypeFilterValue) {
  const assetTypeFilter = assetTypeFilterPreset(value)
  if (!assetTypeFilter) {
    throw new Error(`Missing asset type filter preset ${value}`)
  }
  return assetTypeFilter
}

describe('assetTypeFilters', () => {
  it('requests the full catalog by default', () => {
    expect(assetTypeFilterItems[0]).toEqual({ title: 'All', value: 'all' })
  })

  it('separates the preset groups by dividers', () => {
    const titles = assetTypeFilterItems.map(item => 'title' in item ? item.title : '---')

    expect(titles.slice(0, 2)).toEqual(['All', '---'])
    expect(titles.slice(titles.indexOf('Push Asset'), titles.indexOf('Push Asset') + 2)).toEqual(['Push Asset', '---'])
    expect(titles.filter(title => title === '---')).toHaveLength(2)
  })

  it('skips dividers when looking up a preset', () => {
    // A divider has no value, so no value of a filter item can find it
    expect(assetTypeFilterPreset('divider' as AssetTypeFilterValue)).toBeUndefined()
  })

  it('filters the catalog by Catena-X taxonomy type', () => {
    expect(preset('digitalTwinRegistry').querySpec?.filterExpression).toEqual([
      {
        '@type': 'Criterion',
        // eslint-disable-next-line unicorn/prefer-https -- The Dublin Core namespace is an exact identifier required by CX-0002.
        'operandLeft': '\'http://purl.org/dc/terms/type\'.\'@id\'',
        'operator': '=',
        'operandRight': 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry',
      },
    ])
    expect(preset('submodelService').querySpec?.filterExpression).toEqual([
      expect.objectContaining({ operandRight: 'https://w3id.org/catenax/taxonomy#SubmodelBundle' }),
    ])
  })

  it.each([
    ['Digital Twin Registry', DigitalTwinRegistryTemplate, 'digitalTwinRegistry'],
    ['Submodel Service', SubmodelServiceTemplate, 'submodelService'],
  ] as const)('finds assets created from the %s template by their taxonomy type', (_name, template, presetValue) => {
    // Expands a compact IRI like `cx-taxo:Submodel` by the `@context` of the template, as the EDC does
    const context: Record<string, string> = template['@context']
    const expand = (compactIri: string) => compactIri.replace(/^([^:]+):/, (prefix, name: string) => context[name] ?? prefix)
    const [criterion] = preset(presetValue).querySpec!.filterExpression as Array<{ operandLeft: string, operandRight: string }>
    const typeProperty = Object.entries(template.properties).find(([key]) => `'${expand(key)}'.'@id'` === criterion!.operandLeft)

    expect(typeProperty).toBeDefined()
    expect(expand((typeProperty![1] as { '@id': string })['@id'])).toBe(criterion!.operandRight)
  })

  it('matches push assets by ID, display name or description', () => {
    const { matches, querySpec } = preset('pushAsset')

    expect(querySpec).toBeUndefined()
    expect(matches?.({ '@id': 'asset-PUSH-1' })).toBe(true)
    expect(matches?.({ id: 'asset-PUSH-1' })).toBe(true) // Compacted catalog dataset
    expect(matches?.({ '@id': 'asset-1', 'displayName': 'Push data' })).toBe(true)
    expect(matches?.({ '@id': 'asset-1', 'edc:description': 'Data to push' })).toBe(true)
    expect(matches?.({
      '@id': 'asset-1',
      'aas-referables:displayName': [{ 'aas-langstrings:language': 'en', 'aas-langstrings:text': 'Push' }],
    })).toBe(true)
    expect(matches?.({ '@id': 'asset-1', 'name': 'Push', 'displayName': 'Pull' })).toBe(false)
  })

  it('matches the ID the catalog shows: @id, else id', () => {
    expect(isPushAsset({ '@id': 'asset-1', 'id': 'push-asset' })).toBe(false)
    expect(isPushAsset({ '@id': ' ', 'id': 'push-asset' })).toBe(true)
  })

  it('finds assets created from the Push Asset template', () => {
    expect(isPushAsset({ '@id': 'asset-1', 'properties': PushAssetTemplate.properties })).toBe(true)
  })

  it('matches push only as a whole word', () => {
    expect(isPushAsset({ '@id': 'asset-1', 'displayName': 'Pushbutton assembly' })).toBe(false)
    expect(isPushAsset({ '@id': 'asset-1', 'description': 'Data pushed weekly' })).toBe(false)
    expect(isFetchAsset({ '@id': 'asset-1', 'displayName': 'Pushbutton assembly' })).toBe(true)
  })

  it('finds no push asset in a Digital Twin Registry whose text mentions push', () => {
    expect(isPushAsset({
      '@id': 'dtr-1',
      'dct:type': { '@id': 'cx-taxo:DigitalTwinRegistry' },
      'description': 'Registry for push notifications',
    })).toBe(false)
  })

  it('matches assets of the management API by the texts in their properties', () => {
    const { matches } = preset('digitalProductPassport')

    expect(matches?.({ '@id': 'asset-1', 'properties': { displayName: 'HARTING DPP TIAP5N' } })).toBe(true)
    expect(matches?.({ '@id': 'asset-1', 'properties': { description: 'Digital Product Passport' } })).toBe(true)
    expect(matches?.({ '@id': 'asset-1', 'properties': { name: 'DPP', description: 'Nameplate' } })).toBe(false)
  })

  it('matches Asset Administration Shell assets by AAS or its full name', () => {
    const { matches } = preset('assetAdministrationShell')

    expect(matches?.({ '@id': 'aas-asset-1' })).toBe(true)
    expect(matches?.({ '@id': 'asset-1', 'description': 'An Asset Administration Shell' })).toBe(true)
    expect(matches?.({
      '@id': 'asset-1',
      'aas-referables:displayName': [{
        '@type': 'https://admin-shell.io/aas/3/0/LangStringNameType',
        'aas-langstrings:language': 'en',
        'aas-langstrings:text': 'Motor',
      }],
    })).toBe(false)
  })

  it('excludes Submodel assets from Asset Administration Shell assets', () => {
    const { matches } = preset('assetAdministrationShell')

    expect(matches?.({ '@id': 'aas-sm-1' })).toBe(false)
    expect(matches?.({ '@id': 'aas-asset-1', 'description': 'Submodel of an AAS' })).toBe(false)
  })

  it('matches Digital Product Passport assets by DPP or its full name', () => {
    const { matches } = preset('digitalProductPassport')

    expect(matches?.({ '@id': 'dpp-battery-1' })).toBe(true)
    expect(matches?.({ '@id': 'asset-1', 'displayName': 'Digital Product Passport of a battery' })).toBe(true)
    expect(matches?.({ '@id': 'asset-1', 'description': 'Product carbon footprint' })).toBe(false)
  })

  it('excludes service assets from Asset Administration Shell and Submodel assets', () => {
    expect(preset('assetAdministrationShell').matches?.({ '@id': 'asset-1', 'displayName': 'AAS Service' })).toBe(false)
    expect(preset('submodel').matches?.({
      '@id': 'asset-2',
      'name': 'Submodel Service',
      'description': 'The Submodel service allows to retrieve Submodels of Digital Twins',
    })).toBe(false)
  })

  it('matches Submodel assets by their taxonomy type, whatever their name', () => {
    expect(preset('submodel').matches?.({ '@id': 'asset-1', 'dct:type': { '@id': 'cx-taxo:Submodel' } })).toBe(true)
    expect(preset('assetAdministrationShell').matches?.({
      '@id': 'asset-1',
      'properties': { 'displayName': 'Pump AAS nameplate', 'dct:type': { '@id': 'https://w3id.org/catenax/taxonomy#Submodel' } },
    })).toBe(false)
  })

  it('matches Submodel assets by SM as a whole word or Submodel', () => {
    const { matches } = preset('submodel')

    expect(matches?.({ '@id': 'sm-1' })).toBe(true)
    expect(matches?.({ '@id': 'aas_SM' })).toBe(true)
    expect(matches?.({ '@id': 'asset-1', 'displayName': 'Nameplate submodel' })).toBe(true)
    expect(matches?.({ '@id': 'small-asset', 'description': 'Smart transmission data' })).toBe(false)
  })

  it('fetches the data of all assets except push assets, services and Digital Twin Registries', () => {
    expect(isFetchAsset({ '@id': 'aas-sm-1', 'dct:type': { '@id': 'https://w3id.org/catenax/taxonomy#Submodel' } })).toBe(true)
    expect(isFetchAsset({ '@id': 'dpp-battery-1' })).toBe(true)
    expect(isFetchAsset({ '@id': 'asset-PUSH-1' })).toBe(false)
    expect(isFetchAsset({ '@id': 'asset-1', 'description': 'The Submodel service allows to retrieve Submodels' })).toBe(false)
    expect(isFetchAsset({ '@id': 'asset-1', 'displayName': 'AAS Service' })).toBe(false)
    expect(isFetchAsset({ '@id': 'asset-1', 'dct:type': { '@id': 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry' } })).toBe(false)
    expect(isFetchAsset({ '@id': 'asset-1', 'properties': { 'dct:type': { '@id': 'cx-taxo:DigitalTwinRegistry' } } })).toBe(false)
    expect(isFetchAsset({ '@id': 'my-dt-registry' })).toBe(false)
    expect(isFetchAsset({ '@id': 'asset-1', 'description': 'Digital Twin Registry of the supplier' })).toBe(false)
  })

  it.each([
    'Submodel Service',
    'AAS Service',
    'Submodel Repository',
    'Submodel Repo',
    'SM Repo',
    'AAS Repo',
    'AAS Repository',
    'aas-repo',
    'sm-repo',
    'aas-env',
    'AAS Environment',
    'aas-environment',
  ])('treats an asset named %s as a service', name => {
    expect(isFetchAsset({ '@id': 'asset-1', 'displayName': name })).toBe(false)
    expect(isFetchAsset({ '@id': `my-${name.toLowerCase().replaceAll(' ', '-')}-1` })).toBe(false)
  })

  it.each([
    'aas-repo-2',
    'AAS Repository 01',
    'sm-repo-v2',
    'AAS Environment 3.0',
    'My AAS Repository.',
  ])('treats an asset named %s with an identifier after the service name as a service', name => {
    expect(isFetchAsset({ '@id': 'asset-1', 'displayName': name })).toBe(false)
  })

  it.each([
    'Pump - SM Service Information',
    'My AAS environment twin',
    'AAS Repo cleanup report',
    'aas-repo-cleanup-report',
  ])('fetches the data of an untyped asset named %s, which only starts with a service name', name => {
    expect(isFetchAsset({ '@id': 'asset-1', 'displayName': name })).toBe(true)
  })

  it('treats a Submodel Service created before the template set its type as a service by the template description', () => {
    expect(isFetchAsset({
      '@id': 'asset-1',
      'properties': { name: 'Submodel Service', description: SubmodelServiceTemplate.properties.description },
    })).toBe(false)
  })

  it('treats an asset of the type SubmodelBundle as a service, whatever its name', () => {
    expect(isFetchAsset({ '@id': 'asset-1', 'properties': { 'dct:type': { '@id': 'cx-taxo:SubmodelBundle' } } })).toBe(false)
    expect(isFetchAsset({ '@id': 'asset-1', 'dct:type': { '@id': 'https://w3id.org/catenax/taxonomy#SubmodelBundle' } })).toBe(false)
  })

  it('decides by the taxonomy type of a typed asset, not by its name', () => {
    const typedSubmodel = (name: string) => ({ '@id': 'asset-1', 'displayName': name, 'dct:type': { '@id': 'cx-taxo:Submodel' } })

    expect(isFetchAsset(typedSubmodel('AAS Repository'))).toBe(true)
    expect(preset('submodel').matches?.(typedSubmodel('SM Service'))).toBe(true)
    expect(isFetchAsset({ '@id': 'asset-1', 'displayName': 'Nameplate', 'dct:type': { '@id': 'cx-taxo:SubmodelBundle' } })).toBe(false)
  })

  it('matches untyped assets by name if their type is outside the Catena-X taxonomy', () => {
    expect(isFetchAsset({ '@id': 'asset-1', 'displayName': 'AAS Repository', 'dct:type': { '@id': 'https://example.com/types#Submodel' } })).toBe(false)
    expect(preset('submodel').matches?.({ '@id': 'asset-1', 'dct:type': { '@id': 'https://example.com/types#Submodel' } })).toBe(false)
  })

  it('keeps the Submodel assets created from an AAS infrastructure in the Submodel filter and lets them fetch data', () => {
    const { createSmEdcAsset } = useEdcAssetFromAas()
    const sm = {
      id: 'urn:sm',
      idShort: 'ServiceInformation',
      displayName: [{ language: 'en', text: 'Service Information' }],
      endpoints: [{ protocolInformation: { href: 'https://repo.test/submodels/dXJuOnNt' }, interface: 'SUBMODEL-3.0' }],
    }

    const asset = createSmEdcAsset({ id: 'urn:aas', idShort: 'Pump' }, sm)

    expect(asset.properties.displayName).toBe('Pump - SM Service Information')
    expect(isFetchAsset(asset)).toBe(true)
    expect(preset('submodel').matches?.(asset)).toBe(true)
    expect(preset('assetAdministrationShell').matches?.(asset)).toBe(false)
  })

  it('fetches the data of an asset that only mentions a service', () => {
    expect(isFetchAsset({ '@id': 'asset-1', 'description': 'battery service data' })).toBe(true)
    expect(isFetchAsset({ '@id': 'customer-service-report' })).toBe(true)
    expect(isFetchAsset({ '@id': 'asset-1', 'displayName': 'Serviceable parts' })).toBe(true)
    expect(isFetchAsset({ '@id': 'asset-1', 'displayName': 'Repository of the SM templates' })).toBe(true)
    expect(preset('submodel').matches?.({ '@id': 'asset-1', 'description': 'Submodel of the battery service data' })).toBe(true)
  })
})
