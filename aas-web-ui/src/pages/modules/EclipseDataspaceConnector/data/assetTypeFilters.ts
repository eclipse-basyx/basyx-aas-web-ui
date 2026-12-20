// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXEdcQuerySpec } from '@/composables/Client/CatenaXEdcClient'
import { edcResourceId } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcResourceId'
import { CX_TAXO_NAMESPACE, DCT_NAMESPACE } from '@/pages/modules/EclipseDataspaceConnector/data/namespaces'

// Values of the filter presets, `all` filters nothing
export type AssetTypeFilterValue
  = 'all'
    | 'digitalTwinRegistry'
    | 'submodelService'
    | 'pushAsset'
    | 'digitalProductPassport'
    | 'assetAdministrationShell'
    | 'submodel'

export interface AssetTypeFilterPreset {
  title: string
  value: AssetTypeFilterValue
  querySpec?: CatenaXEdcQuerySpec
  matches?: (asset: any) => boolean // Catalog dataset or asset of the management API
}

// Items of the filter select, dividers are rendered by v-select between the groups of presets
export type AssetTypeFilterItem = AssetTypeFilterPreset | { type: 'divider' }

/**
 * Returns a query spec that only matches catalog datasets or assets of the given Catena-X taxonomy type (`dct:type`).
 */
function assetTypeQuerySpec (taxonomyType: string): CatenaXEdcQuerySpec {
  return {
    filterExpression: [
      {
        '@type': 'Criterion', // An EDC term by the `@vocab` of the query
        'operandLeft': `'${DCT_NAMESPACE}type'.'@id'`,
        'operator': '=',
        'operandRight': `${CX_TAXO_NAMESPACE}${taxonomyType}`,
      },
    ],
  }
}

/**
 * Returns the string values of a JSON-LD value, e.g. the texts of LangStrings, without their `@type`.
 */
function textValues (value: unknown): string[] {
  if (typeof value === 'string') {
    return [value]
  }
  if (Array.isArray(value)) {
    return value.flatMap(item => textValues(item))
  }
  if (value && typeof value === 'object') {
    return Object.entries(value)
      .filter(([key]) => key !== '@type')
      .flatMap(([, item]) => textValues(item))
  }
  return []
}

/**
 * Returns a case-insensitive pattern that matches the given word only as a whole word, e.g. `SM` in `sm-1` but not in `small`.
 */
function wordPattern (word: string): RegExp {
  return new RegExp(`(^|[^a-z0-9])${word}([^a-z0-9]|$)`, 'i')
}

/**
 * Returns a matcher for catalog datasets or assets whose ID, display name or description contains one of the given texts
 * (case-insensitive) or matches one of the given patterns.
 * It is applied client-side, since the criteria of a query spec are AND-combined and can't express this OR.
 */
function textMatcher (...searchTerms: Array<string | RegExp>): (asset: any) => boolean {
  const patterns = searchTerms.map(searchTerm => typeof searchTerm === 'string'
    ? new RegExp(searchTerm.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`), 'i')
    : searchTerm)
  // Catalog datasets have their texts on top level, assets of the management API in `properties`.
  // The ID is the one the catalog shows, so a second ID, e.g. `id` next to `@id`, can't change the asset type
  return asset => [edcResourceId(asset), ...Object.entries({ ...asset, ...asset?.properties })
    .filter(([key]) => ['description', 'displayName'].includes(key.split(/[#/:]/).pop() ?? ''))
    .flatMap(([, value]) => textValues(value))]
    .some(text => patterns.some(pattern => pattern.test(text)))
}

/**
 * Returns the Catena-X taxonomy types (`dct:type`) of a catalog dataset or asset, e.g. `DigitalTwinRegistry` for an
 * expanded (`https://w3id.org/catenax/taxonomy#DigitalTwinRegistry`) or compacted (`cx-taxo:DigitalTwinRegistry`) `@id`.
 * Types outside the Catena-X taxonomy are left out.
 */
function taxonomyTypes (asset: any): string[] {
  return Object.entries<any>({ ...asset, ...asset?.properties })
    .filter(([key]) => key !== '@type' && key.split(/[#/:]/).pop() === 'type')
    .map(([, value]) => value?.['@id'] ?? value)
    .filter((id): id is string => typeof id === 'string')
    .flatMap(id => [CX_TAXO_NAMESPACE, 'cx-taxo:']
      .filter(prefix => id.startsWith(prefix))
      .map(prefix => id.slice(prefix.length)))
}

/**
 * Returns a matcher for catalog datasets or assets of the given Catena-X taxonomy type (`dct:type`).
 */
function taxonomyTypeMatcher (taxonomyType: string): (asset: any) => boolean {
  return asset => taxonomyTypes(asset).includes(taxonomyType)
}

// Service assets (e.g. AAS Service, Submodel Repository) give access to many AAS or Submodels, not to a single one.
// An asset with a Catena-X taxonomy type is a service only as `SubmodelBundle`, e.g. an asset typed `Submodel` named
// "Pump - SM Service Information" is none. Only untyped assets, e.g. AAS services, are matched by name: the full name of
// a service ends the text, followed at most by identifier parts with digits, e.g. `sm-repo`, `AAS Repository` or
// `aas-env-2`, so "AAS Repo cleanup report" or a data asset described as "battery service data" is no service.
// Submodel Services created before the template set `SubmodelBundle` are matched by the description of the template.
const hasSubmodelBundleType = taxonomyTypeMatcher('SubmodelBundle')
const hasServiceName = textMatcher(
  /(^|[^a-z0-9])((submodel|sm|aas)[ -]?(service|repo|repository)|aas[ -]?env(ironment)?)([^a-z0-9]+[a-z]*\d[a-z0-9]*)*[^a-z0-9]*$/i,
  /^the submodel service allows to retrieve submodels([^a-z0-9]|$)/i,
)
function isService (asset: any): boolean {
  return taxonomyTypes(asset).length > 0 ? hasSubmodelBundleType(asset) : hasServiceName(asset)
}
const hasSubmodelType = taxonomyTypeMatcher('Submodel')
const hasSubmodelName = textMatcher(wordPattern('SM'), 'Submodel')
function isSubmodel (asset: any): boolean {
  return hasSubmodelType(asset) || hasSubmodelName(asset)
}
const isAssetAdministrationShell = textMatcher('AAS', 'Asset Administration Shell')
export const hasDigitalTwinRegistryType = taxonomyTypeMatcher('DigitalTwinRegistry')
const hasDigitalTwinRegistryName = textMatcher('dt-registry', /digital[ -]?twin[ -]?registry/i)
function isDigitalTwinRegistry (asset: any): boolean {
  return hasDigitalTwinRegistryType(asset) || hasDigitalTwinRegistryName(asset)
}
// Push assets receive data, e.g. an AAS or Submodel posted to their data plane. Push is matched as a whole word only,
// so a "Pushbutton assembly" is no push asset. An asset typed as Digital Twin Registry is none, even if its text
// mentions push, e.g. "Registry for push notifications".
const hasPushText = textMatcher(wordPattern('push'))
export function isPushAsset (asset: any): boolean {
  return !hasDigitalTwinRegistryType(asset) && hasPushText(asset)
}
// Data of all other assets can be fetched from their data plane, services and registries are queried by their own API
export function isFetchAsset (asset: any): boolean {
  return !isPushAsset(asset) && !isService(asset) && !isDigitalTwinRegistry(asset)
}

export const assetTypeFilterItems: AssetTypeFilterItem[] = [
  { title: 'All', value: 'all' },
  { type: 'divider' },
  { title: 'Digital Twin Registry', value: 'digitalTwinRegistry', querySpec: assetTypeQuerySpec('DigitalTwinRegistry') },
  { title: 'Submodel Service', value: 'submodelService', querySpec: assetTypeQuerySpec('SubmodelBundle') },
  { title: 'Push Asset', value: 'pushAsset', matches: isPushAsset },
  { type: 'divider' },
  { title: 'Digital Product Passport', value: 'digitalProductPassport', matches: textMatcher('DPP', 'Digital Product Passport') },
  {
    title: 'Asset Administration Shell',
    value: 'assetAdministrationShell',
    matches: asset => isAssetAdministrationShell(asset) && !isSubmodel(asset) && !isService(asset),
  },
  { title: 'Submodel', value: 'submodel', matches: asset => isSubmodel(asset) && !isService(asset) },
]

/**
 * Returns the filter preset with the given value, skipping the dividers of the filter items.
 */
export function assetTypeFilterPreset (value: AssetTypeFilterValue): AssetTypeFilterPreset | undefined {
  return assetTypeFilterItems.find((item): item is AssetTypeFilterPreset => 'value' in item && item.value === value)
}
