// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXEdcAsset } from '@/composables/Client/CatenaXEdcClient'
import { EDC_NAMESPACE } from '@/pages/modules/EclipseDataspaceConnector/data/namespaces'

/** Name of an asset for the UI: its display name, else its name, else its description, else an empty string */
export function edcAssetName (asset: Partial<CatenaXEdcAsset> | null | undefined): string {
  return nameOf(asset?.properties ?? {})
}

/** Name of a catalog dataset for the UI, which carries the properties of its asset itself, in the same order as `edcAssetName` */
export function edcCatalogDatasetName (dataset: Record<string, any> | null | undefined): string {
  return nameOf(dataset ?? {})
}

/**
 * Text of an EDC property, e.g. `displayName`, else an empty string. It is looked up with the `edc` vocabulary as `@vocab`
 * (`displayName`), with the `edc` prefix (`edc:displayName`) and expanded (`https://w3id.org/edc/v0.0.1/ns/displayName`),
 * as the JSON-LD context of the provider decides which one a catalog dataset uses.
 */
export function edcPropertyText (properties: Record<string, any> | null | undefined, term: string): string {
  for (const key of [term, `edc:${term}`, `${EDC_NAMESPACE}${term}`]) {
    const text = textOf(properties?.[key])
    if (text) {
      return text
    }
  }
  return ''
}

/**
 * Shortens a name for an item of a list: `Asset Administration Shell` becomes `AAS` and `Submodel` becomes `SM`,
 * as whole words in any case, with their plural (`AASs`, `SMs`).
 */
export function abbreviateAasTerms (name: string): string {
  return name
    .replaceAll(/\bAsset Administration Shell(s?)\b/gi, 'AAS$1')
    .replaceAll(/\bSubmodel(s?)\b/gi, 'SM$1')
}

function nameOf (properties: Record<string, any>): string {
  return edcPropertyText(properties, 'displayName') || edcPropertyText(properties, 'name') || edcPropertyText(properties, 'description')
}

/** Text of a JSON-LD value: a string, a value object (`@value`) or the first of an array of them */
function textOf (value: unknown): string {
  if (Array.isArray(value)) {
    return textOf(value[0])
  }
  if (value && typeof value === 'object') {
    return textOf((value as Record<string, unknown>)['@value'])
  }
  return typeof value === 'string' ? value : ''
}
